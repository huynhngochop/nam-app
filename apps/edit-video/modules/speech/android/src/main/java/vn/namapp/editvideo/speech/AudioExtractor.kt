package vn.namapp.editvideo.speech

import android.content.Context
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.OutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Tách tiếng của các clip ra một file PCM s16le 16 kHz mono (đầu vào của Whisper) bằng MediaExtractor + MediaCodec,
 * không cần FFmpeg.
 *
 * Mỗi đoạn [fromMs, toMs) của file gốc ghi ra ĐÚNG (toMs − fromMs) × 16 mẫu: thiếu thì đệm im lặng, thừa thì cắt. Nhờ
 * vậy phía JS biết chính xác đoạn nào nằm ở đâu trong file PCM để đổi thời gian về timeline dự án (src/speech/timing.ts).
 * Đổi tần số lấy mẫu bằng trung bình theo ô (đủ chống răng cưa cho giọng nói), gộp kênh bằng trung bình.
 */
object AudioExtractor {
  const val RATE = 16_000

  data class Segment(val uri: String, val fromMs: Long, val toMs: Long)

  private const val TIMEOUT_US = 10_000L

  fun extract(
    context: Context,
    segments: List<Segment>,
    out: File,
    cancel: AtomicBoolean,
    onProgress: (Float) -> Unit,
  ) {
    val totalSamples = segments.sumOf { expected(it) }.coerceAtLeast(1L)
    var done = 0L
    out.parentFile?.mkdirs()
    BufferedOutputStream(FileOutputStream(out), 64 * 1024).use { os ->
      val writer = PcmWriter(os)
      for (seg in segments) {
        if (cancel.get()) throw SpeechFailure("CANCELLED", "Đã dừng")
        val want = expected(seg)
        val base = done
        writer.reset()
        try {
          decodeSegment(context, seg, want, writer, cancel) { written ->
            onProgress(((base + written).toFloat() / totalSamples).coerceIn(0f, 1f))
          }
        } catch (e: SpeechFailure) {
          throw e
        } catch (_: Throwable) {
          // File hỏng, không có tiếng hay codec lạ: coi như im lặng, vẫn giữ đúng độ dài.
        }
        writer.padTo(want)
        done += want
        onProgress((done.toFloat() / totalSamples).coerceIn(0f, 1f))
      }
      writer.flush()
    }
  }

  fun expected(seg: Segment): Long = ((seg.toMs - seg.fromMs).coerceAtLeast(0L) * RATE) / 1000L

  private fun toUri(s: String): Uri = if (s.startsWith("/")) Uri.fromFile(File(s)) else Uri.parse(s)

  private fun decodeSegment(
    context: Context,
    seg: Segment,
    want: Long,
    writer: PcmWriter,
    cancel: AtomicBoolean,
    onWritten: (Long) -> Unit,
  ) {
    if (want <= 0) return
    val extractor = MediaExtractor()
    var codec: MediaCodec? = null
    try {
      extractor.setDataSource(context, toUri(seg.uri), null)
      var track = -1
      for (i in 0 until extractor.trackCount) {
        val mime = extractor.getTrackFormat(i).getString(MediaFormat.KEY_MIME) ?: continue
        if (mime.startsWith("audio/")) {
          track = i
          break
        }
      }
      if (track < 0) return // video không có tiếng
      val format = extractor.getTrackFormat(track)
      val mime = format.getString(MediaFormat.KEY_MIME)!!
      extractor.selectTrack(track)
      val fromUs = seg.fromMs * 1000L
      val toUs = seg.toMs * 1000L
      extractor.seekTo(fromUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)

      val dec = MediaCodec.createDecoderByType(mime)
      codec = dec
      dec.configure(format, null, null, 0)
      dec.start()

      var rate = if (format.containsKey(MediaFormat.KEY_SAMPLE_RATE)) format.getInteger(MediaFormat.KEY_SAMPLE_RATE) else 44100
      var channels = if (format.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) format.getInteger(MediaFormat.KEY_CHANNEL_COUNT) else 2
      var encoding = AudioFormat.ENCODING_PCM_16BIT
      val resampler = BoxResampler(writer)
      val info = MediaCodec.BufferInfo()
      var inputDone = false
      var outputDone = false
      var lastReport = 0L
      var idle = 0

      while (!outputDone) {
        if (cancel.get()) throw SpeechFailure("CANCELLED", "Đã dừng")
        if (!inputDone) {
          val inIdx = dec.dequeueInputBuffer(TIMEOUT_US)
          if (inIdx >= 0) {
            val buf = dec.getInputBuffer(inIdx)!!
            val size = extractor.readSampleData(buf, 0)
            val t = extractor.sampleTime
            if (size < 0 || t > toUs + 200_000L) {
              dec.queueInputBuffer(inIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              inputDone = true
            } else {
              dec.queueInputBuffer(inIdx, 0, size, t, 0)
              extractor.advance()
            }
          }
        }
        val outIdx = dec.dequeueOutputBuffer(info, TIMEOUT_US)
        // Bộ giải mã không trả EOS sau khi đã hết đầu vào (máy lỗi): thôi sau khoảng 5 giây.
        if (outIdx == MediaCodec.INFO_TRY_AGAIN_LATER && inputDone && ++idle > 500) break
        if (outIdx >= 0) idle = 0
        when {
          outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
            val f = dec.outputFormat
            if (f.containsKey(MediaFormat.KEY_SAMPLE_RATE)) rate = f.getInteger(MediaFormat.KEY_SAMPLE_RATE)
            if (f.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) channels = f.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
            if (f.containsKey(MediaFormat.KEY_PCM_ENCODING)) encoding = f.getInteger(MediaFormat.KEY_PCM_ENCODING)
          }
          outIdx >= 0 -> {
            if (info.size > 0) {
              val buf = dec.getOutputBuffer(outIdx)!!
              buf.position(info.offset)
              buf.limit(info.offset + info.size)
              val full = resampler.push(buf.order(ByteOrder.nativeOrder()), info.presentationTimeUs, fromUs, rate, channels, encoding, want)
              if (full) outputDone = true
            }
            dec.releaseOutputBuffer(outIdx, false)
            if ((info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outputDone = true
            val now = System.currentTimeMillis()
            if (now - lastReport > 200) {
              lastReport = now
              onWritten(writer.written)
            }
          }
        }
      }
      resampler.finish(want)
    } finally {
      try {
        codec?.stop()
      } catch (_: Throwable) {
      }
      codec?.release()
      extractor.release()
    }
  }

  /** Ghi mẫu s16le, đếm số mẫu đã ghi trong đoạn hiện tại. */
  private class PcmWriter(private val os: OutputStream) {
    private val buf = ByteBuffer.allocate(16 * 1024).order(ByteOrder.LITTLE_ENDIAN)
    var written = 0L
      private set

    fun reset() {
      written = 0L
    }

    fun write(v: Float) {
      val s = (v * 32767f).toInt().coerceIn(-32768, 32767)
      buf.putShort(s.toShort())
      written++
      if (!buf.hasRemaining()) drain()
    }

    fun padTo(want: Long) {
      while (written < want) write(0f)
    }

    private fun drain() {
      os.write(buf.array(), 0, buf.position())
      buf.clear()
    }

    fun flush() {
      drain()
      os.flush()
    }
  }

  /**
   * Đổi về 16 kHz mono theo mốc thời gian của từng khung: khung ở thời điểm t (tính từ đầu đoạn) rơi vào ô
   * ⌊t × 16000⌋, mỗi ô lấy trung bình các khung rơi vào. Bỏ khung trước đầu đoạn, dừng khi đủ mẫu.
   */
  private class BoxResampler(private val writer: PcmWriter) {
    private var cell = -1L
    private var sum = 0.0
    private var count = 0
    private var last = 0f

    /** Trả true khi đã đủ [want] mẫu. */
    fun push(
      buf: ByteBuffer,
      ptsUs: Long,
      fromUs: Long,
      rate: Int,
      channels: Int,
      encoding: Int,
      want: Long,
    ): Boolean {
      val ch = channels.coerceAtLeast(1)
      val isFloat = encoding == AudioFormat.ENCODING_PCM_FLOAT
      val bytesPerFrame = ch * (if (isFloat) 4 else 2)
      val frames = buf.remaining() / bytesPerFrame
      val start = buf.position()
      for (i in 0 until frames) {
        val tUs = ptsUs + (i.toLong() * 1_000_000L) / rate - fromUs
        var v = 0f
        val p = start + i * bytesPerFrame
        for (c in 0 until ch) {
          v += if (isFloat) buf.getFloat(p + c * 4) else buf.getShort(p + c * 2) / 32768f
        }
        v /= ch
        if (tUs < 0) continue
        val idx = tUs * RATE / 1_000_000L
        if (idx >= want) {
          emitUntil(want)
          return true
        }
        if (idx != cell) {
          emitUntil(idx)
          cell = idx
        }
        sum += v
        count++
      }
      return false
    }

    /** Ghi các ô trước [idx]: ô đang gom thì lấy trung bình, khe hở nhỏ lặp mẫu trước, khe lớn đệm im lặng. */
    private fun emitUntil(idx: Long) {
      if (cell >= 0 && count > 0 && writer.written <= cell) {
        while (writer.written < cell) writer.write(0f)
        last = (sum / count).toFloat()
        writer.write(last)
      }
      sum = 0.0
      count = 0
      val gap = idx - writer.written
      if (gap in 1..2) {
        repeat(gap.toInt()) { writer.write(last) }
      } else {
        while (writer.written < idx) writer.write(0f)
      }
    }

    fun finish(want: Long) {
      if (writer.written < want) emitUntil(minOf(want, cell + 1).coerceAtLeast(writer.written))
    }
  }
}
