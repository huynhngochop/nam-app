package vn.namapp.editvideo.engine

import android.content.Context
import android.media.Image
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import kotlin.math.max
import kotlin.math.min

/**
 * Đảo ngược một đoạn video (hình và tiếng) thành file mới, dùng chung cho xem trước và xuất.
 *
 * Media3 không phát ngược được, nên đoạn được "nướng" ra file một lần rồi coi như clip thường:
 *  - Hình: chia đoạn theo khung chính (GOP). Đi từ GOP cuối về đầu: giải mã cả GOP (thứ tự hiển thị), giữ khung
 *    YUV420 trong bộ nhớ (hoặc file tạm nếu quá lớn), rồi đưa vào bộ mã hoá H.264 theo thứ tự ngược.
 *  - Tiếng: giải mã PCM, đảo theo mẫu, mã hoá lại AAC.
 * Kết quả lưu ở cache/reverse theo (nguồn, điểm vào, điểm ra), lần sau dùng lại ngay.
 */
object Reverser {
  /** Đoạn dài hơn thì từ chối: đảo cần giải mã và mã hoá lại cả đoạn. */
  const val MAX_MS = 180_000L

  /** Đổi khi thuật toán đổi, để bỏ bản cache cũ. */
  private const val VERSION = 1
  private const val TIMEOUT_US = 10_000L
  private const val MAX_IDLE = 500
  private const val GOP_MEMORY_BYTES = 96L * 1024 * 1024
  private const val LOOKAHEAD_US = 250_000L

  fun cacheFile(context: Context, uri: String, inMs: Long, outMs: Long): File {
    val dir = UriIO.cacheDir(context, "reverse")
    return File(dir, "${UriIO.sha1("$uri|$inMs|$outMs|$VERSION")}.mp4")
  }

  fun isReady(context: Context, uri: String, inMs: Long, outMs: Long): Boolean =
    cacheFile(context, uri, inMs, outMs).let { it.exists() && it.length() > 0 }

  /** Trả file đã đảo; tạo mới nếu chưa có. Chặn luồng gọi, nên gọi ở luồng nền. */
  @Synchronized
  fun ensure(context: Context, uri: String, inMs: Long, outMs: Long, progress: ((Float) -> Unit)? = null): File {
    val out = cacheFile(context, uri, inMs, outMs)
    if (out.exists() && out.length() > 0) return out
    if (outMs <= inMs) throw IllegalArgumentException("Đoạn cần đảo trống")
    if (outMs - inMs > MAX_MS) throw IllegalArgumentException("Đoạn dài quá ${MAX_MS / 1000} giây, hãy cắt ngắn rồi đảo")
    val tmp = File(out.parentFile, out.name + ".tmp")
    tmp.delete()
    try {
      run(context, uri, inMs * 1000, outMs * 1000, tmp, progress)
      if (!tmp.renameTo(out)) throw IllegalStateException("Không ghi được file đảo")
    } finally {
      tmp.delete()
    }
    return out
  }

  private class AudioSample(val data: ByteArray, val ptsUs: Long, val flags: Int)

  private class AudioResult(val format: MediaFormat, val samples: List<AudioSample>)

  private fun run(context: Context, uri: String, inUs: Long, outUs: Long, dest: File, progress: ((Float) -> Unit)?) {
    progress?.invoke(0f)
    val audio = try {
      reverseAudio(context, uri, inUs, outUs)
    } catch (_: Throwable) {
      null // Hỏng tiếng thì vẫn đảo hình, không bỏ cả clip.
    }
    progress?.invoke(0.08f)
    reverseVideo(context, uri, inUs, outUs, dest, audio) { progress?.invoke(0.08f + 0.92f * it) }
    progress?.invoke(1f)
  }

  // -------------------------------------------------------------------------------------------
  // Hình

  private fun reverseVideo(
    context: Context,
    uri: String,
    inUs: Long,
    outUs: Long,
    dest: File,
    audio: AudioResult?,
    progress: (Float) -> Unit,
  ) {
    val ex = MediaExtractor()
    var decoder: MediaCodec? = null
    var encoder: MediaCodec? = null
    var muxer: MediaMuxer? = null
    var store: FrameStore? = null
    try {
      Probe.setSource(context, ex, uri)
      val track = (0 until ex.trackCount).firstOrNull {
        ex.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true
      } ?: throw IllegalStateException("File không có hình")
      ex.selectTrack(track)
      val fmt = ex.getTrackFormat(track)
      val mime = fmt.getString(MediaFormat.KEY_MIME)!!
      val w = fmt.getInteger(MediaFormat.KEY_WIDTH) and 1.inv()
      val h = fmt.getInteger(MediaFormat.KEY_HEIGHT) and 1.inv()
      val rotation = if (fmt.containsKey(MediaFormat.KEY_ROTATION)) fmt.getInteger(MediaFormat.KEY_ROTATION) else 0
      val fps = (if (fmt.containsKey(MediaFormat.KEY_FRAME_RATE)) fmt.getInteger(MediaFormat.KEY_FRAME_RATE) else 30)
        .coerceIn(10, 60)
      val frameBytes = w * h * 3 / 2

      // Danh sách khung chính trong đoạn (khung chính đầu tiên có thể nằm trước điểm vào).
      val syncs = ArrayList<Long>()
      ex.seekTo(inUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
      while (true) {
        val t = ex.sampleTime
        if (t < 0 || t >= outUs) break
        if (ex.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC != 0) syncs.add(t)
        if (!ex.advance()) break
      }
      if (syncs.isEmpty()) syncs.add(inUs)

      fmt.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible)
      val dec = MediaCodec.createDecoderByType(mime)
      decoder = dec
      dec.configure(fmt, null, null, 0)
      dec.start()

      val bitrate = (w.toLong() * h * fps / 6).coerceIn(1_500_000L, 40_000_000L).toInt()
      val encFmt = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, w, h).apply {
        setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible)
        setInteger(MediaFormat.KEY_BIT_RATE, bitrate)
        setInteger(MediaFormat.KEY_FRAME_RATE, fps)
        setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1)
      }
      val enc = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC)
      encoder = enc
      enc.configure(encFmt, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
      enc.start()

      val mux = MediaMuxer(dest.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
      muxer = mux
      if (rotation != 0) mux.setOrientationHint(rotation)

      var videoTrack = -1
      var audioTrack = -1
      var started = false
      var audioIdx = 0
      val encInfo = MediaCodec.BufferInfo()

      fun flushAudio(upToUs: Long) {
        if (audio == null || !started) return
        while (audioIdx < audio.samples.size && audio.samples[audioIdx].ptsUs <= upToUs) {
          val s = audio.samples[audioIdx++]
          val info = MediaCodec.BufferInfo().apply { set(0, s.data.size, s.ptsUs, s.flags) }
          mux.writeSampleData(audioTrack, ByteBuffer.wrap(s.data), info)
        }
      }

      fun drainEncoder(untilEos: Boolean) {
        // Một số bộ mã hoá không trả khung EOS: chờ tối đa ~5 giây không có gì mới thì coi như xong.
        var idle = 0
        while (true) {
          val idx = enc.dequeueOutputBuffer(encInfo, if (untilEos) TIMEOUT_US else 0)
          if (idx == MediaCodec.INFO_TRY_AGAIN_LATER) idle++ else idle = 0
          when {
            idx == MediaCodec.INFO_TRY_AGAIN_LATER -> if (!untilEos || idle > MAX_IDLE) return
            idx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
              videoTrack = mux.addTrack(enc.outputFormat)
              if (audio != null) audioTrack = mux.addTrack(audio.format)
              mux.start()
              started = true
            }
            idx >= 0 -> {
              val buf = enc.getOutputBuffer(idx)
              val isConfig = encInfo.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0
              if (buf != null && encInfo.size > 0 && !isConfig && started) {
                buf.position(encInfo.offset)
                buf.limit(encInfo.offset + encInfo.size)
                flushAudio(encInfo.presentationTimeUs)
                mux.writeSampleData(videoTrack, buf, encInfo)
              }
              enc.releaseOutputBuffer(idx, false)
              if (encInfo.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return
            }
          }
        }
      }

      var outIndex = 0L
      fun encodeFrame(yuv: ByteArray) {
        var waits = 0
        while (true) {
          if (++waits > MAX_IDLE) throw IllegalStateException("Bộ mã hoá không nhận khung")
          val ii = enc.dequeueInputBuffer(TIMEOUT_US)
          if (ii >= 0) {
            val img = enc.getInputImage(ii) ?: throw IllegalStateException("Bộ mã hoá không nhận khung YUV")
            writeImage(img, yuv, w, h)
            enc.queueInputBuffer(ii, 0, frameBytes, outIndex * 1_000_000L / fps, 0)
            outIndex++
            drainEncoder(false)
            return
          }
          drainEncoder(false)
        }
      }

      // Giữ trong RAM tối đa 1/4 bộ nhớ Java của app (và không quá 96 MB), còn lại tràn ra file tạm.
      val frames = FrameStore(context, frameBytes, min(GOP_MEMORY_BYTES, Runtime.getRuntime().maxMemory() / 4))
      store = frames
      val info = MediaCodec.BufferInfo()
      for (g in syncs.indices.reversed()) {
        val gopStart = if (g == 0) max(syncs[0], inUs) else syncs[g]
        val gopEnd = if (g == syncs.size - 1) outUs else syncs[g + 1]
        frames.reset()
        decodeGop(ex, dec, info, syncs[g], gopStart, gopEnd, outUs, w, h, frames)
        for (i in frames.count - 1 downTo 0) encodeFrame(frames.get(i))
        progress((syncs.size - g).toFloat() / syncs.size)
      }
      if (outIndex == 0L) throw IllegalStateException("Không giải mã được khung nào")

      var eos = -1
      for (k in 0..MAX_IDLE) {
        eos = enc.dequeueInputBuffer(TIMEOUT_US)
        if (eos >= 0) break
        drainEncoder(false)
      }
      if (eos < 0) throw IllegalStateException("Bộ mã hoá không nhận khung kết thúc")
      enc.queueInputBuffer(eos, 0, 0, outIndex * 1_000_000L / fps, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
      drainEncoder(true)
      flushAudio(Long.MAX_VALUE)
    } finally {
      runCatching { store?.close() }
      runCatching { decoder?.stop() }
      runCatching { decoder?.release() }
      runCatching { encoder?.stop() }
      runCatching { encoder?.release() }
      runCatching { muxer?.stop() }
      runCatching { muxer?.release() }
      runCatching { ex.release() }
    }
  }

  /** Giải mã mọi khung có thời điểm trong [from, to) của GOP bắt đầu ở [syncUs]; lưu theo thứ tự hiển thị. */
  private fun decodeGop(
    ex: MediaExtractor,
    dec: MediaCodec,
    info: MediaCodec.BufferInfo,
    syncUs: Long,
    from: Long,
    to: Long,
    outUs: Long,
    w: Int,
    h: Int,
    frames: FrameStore,
  ) {
    ex.seekTo(syncUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
    dec.flush()
    val limit = min(to, outUs)
    var inputDone = false
    var outputDone = false
    // Khung ra của bộ giải mã theo thứ tự hiển thị: ghi thẳng vào kho (kho tự tràn ra file khi đầy). Trước đây gom cả
    // GOP vào một danh sách rồi mới ghi, nên GOP dài (150 khung 720p ≈ 200 MB) làm hết bộ nhớ (e2e 20/12/2026).
    var lastPts = Long.MIN_VALUE
    var idle = 0
    while (!outputDone) {
      if (!inputDone) {
        val ii = dec.dequeueInputBuffer(TIMEOUT_US)
        if (ii >= 0) {
          val buf = dec.getInputBuffer(ii)!!
          val t = ex.sampleTime
          val n = if (t < 0 || t >= limit + LOOKAHEAD_US) -1 else ex.readSampleData(buf, 0)
          if (n < 0) {
            dec.queueInputBuffer(ii, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
            inputDone = true
          } else {
            dec.queueInputBuffer(ii, 0, n, t, 0)
            ex.advance()
          }
        }
      }
      val oi = dec.dequeueOutputBuffer(info, TIMEOUT_US)
      // Bộ giải mã không trả EOS sau khi đã nạp hết: chờ ~5 giây không có khung mới thì dừng GOP này.
      if (oi == MediaCodec.INFO_TRY_AGAIN_LATER && inputDone && ++idle > MAX_IDLE) break
      if (oi >= 0) {
        idle = 0
        if (info.size > 0 && info.presentationTimeUs >= from && info.presentationTimeUs < limit) {
          val img = dec.getOutputImage(oi)
          if (img != null) {
            // Khung lệch thứ tự (hiếm) thì bỏ, để video đảo không bị giật lùi.
            if (info.presentationTimeUs > lastPts) {
              frames.add(readImage(img, w, h))
              lastPts = info.presentationTimeUs
            }
            img.close()
          }
        }
        dec.releaseOutputBuffer(oi, false)
        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) outputDone = true
      }
    }
  }

  /** Khung YUV420 phẳng (I420) từ Image của bộ giải mã. */
  private fun readImage(img: Image, w: Int, h: Int): ByteArray {
    val out = ByteArray(w * h * 3 / 2)
    readPlane(img.planes[0], out, 0, w, h, w)
    readPlane(img.planes[1], out, w * h, w / 2, h / 2, w / 2)
    readPlane(img.planes[2], out, w * h + (w / 2) * (h / 2), w / 2, h / 2, w / 2)
    return out
  }

  private fun readPlane(p: Image.Plane, dst: ByteArray, off: Int, pw: Int, ph: Int, dstStride: Int) {
    val buf = p.buffer
    val rs = p.rowStride
    val ps = p.pixelStride
    for (r in 0 until ph) {
      val base = r * rs
      if (ps == 1) {
        buf.position(base)
        buf.get(dst, off + r * dstStride, pw)
      } else {
        for (c in 0 until pw) dst[off + r * dstStride + c] = buf.get(base + c * ps)
      }
    }
  }

  private fun writeImage(img: Image, src: ByteArray, w: Int, h: Int) {
    writePlane(img.planes[0], src, 0, w, h, w)
    writePlane(img.planes[1], src, w * h, w / 2, h / 2, w / 2)
    writePlane(img.planes[2], src, w * h + (w / 2) * (h / 2), w / 2, h / 2, w / 2)
  }

  private fun writePlane(p: Image.Plane, src: ByteArray, off: Int, pw: Int, ph: Int, srcStride: Int) {
    val buf = p.buffer
    val rs = p.rowStride
    val ps = p.pixelStride
    for (r in 0 until ph) {
      val base = r * rs
      if (ps == 1) {
        buf.position(base)
        buf.put(src, off + r * srcStride, pw)
      } else {
        for (c in 0 until pw) buf.put(base + c * ps, src[off + r * srcStride + c])
      }
    }
  }

  /** Khung của một GOP: giữ trong bộ nhớ, quá ngưỡng thì ghi file tạm. */
  private class FrameStore(private val context: Context, private val frameBytes: Int, private val memLimit: Long) {
    private val mem = ArrayList<ByteArray>()
    private var file: RandomAccessFile? = null
    private var fileCount = 0
    private var tmp: File? = null

    val count: Int
      get() = if (file != null) fileCount else mem.size

    fun reset() {
      mem.clear()
      fileCount = 0
      file?.setLength(0)
    }

    fun add(frame: ByteArray) {
      if (file == null && (mem.size + 1L) * frameBytes <= memLimit) {
        mem.add(frame)
        return
      }
      val f = file ?: spill()
      f.seek(fileCount.toLong() * frameBytes)
      f.write(frame)
      fileCount++
    }

    private fun spill(): RandomAccessFile {
      val t = File(UriIO.cacheDir(context, "reverse"), "gop-${System.nanoTime()}.tmp")
      tmp = t
      val f = RandomAccessFile(t, "rw")
      for (m in mem) f.write(m)
      fileCount = mem.size
      mem.clear()
      file = f
      return f
    }

    fun get(i: Int): ByteArray {
      val f = file ?: return mem[i]
      val b = ByteArray(frameBytes)
      f.seek(i.toLong() * frameBytes)
      f.readFully(b)
      return b
    }

    fun close() {
      runCatching { file?.close() }
      tmp?.delete()
    }
  }

  // -------------------------------------------------------------------------------------------
  // Tiếng

  private fun reverseAudio(context: Context, uri: String, inUs: Long, outUs: Long): AudioResult? {
    val ex = MediaExtractor()
    var dec: MediaCodec? = null
    var enc: MediaCodec? = null
    try {
      Probe.setSource(context, ex, uri)
      val track = (0 until ex.trackCount).firstOrNull {
        ex.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
      } ?: return null
      ex.selectTrack(track)
      val fmt = ex.getTrackFormat(track)
      val d = MediaCodec.createDecoderByType(fmt.getString(MediaFormat.KEY_MIME)!!)
      dec = d
      d.configure(fmt, null, null, 0)
      d.start()
      ex.seekTo(inUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)

      val pcm = ByteArrayOutputStream()
      var rate = fmt.getInteger(MediaFormat.KEY_SAMPLE_RATE)
      var ch = fmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
      val info = MediaCodec.BufferInfo()
      var inputDone = false
      var outputDone = false
      // Bộ giải mã không trả EOS: ~5 giây không có gì mới thì bỏ tiếng (vẫn đảo hình), không treo (e2e 20/12/2026).
      var idle = 0
      while (!outputDone) {
        if (idle > MAX_IDLE) return null
        if (!inputDone) {
          val ii = d.dequeueInputBuffer(TIMEOUT_US)
          if (ii >= 0) {
            val t = ex.sampleTime
            val n = if (t < 0 || t >= outUs) -1 else ex.readSampleData(d.getInputBuffer(ii)!!, 0)
            if (n < 0) {
              d.queueInputBuffer(ii, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              inputDone = true
            } else {
              d.queueInputBuffer(ii, 0, n, t, 0)
              ex.advance()
            }
          }
        }
        val oi = d.dequeueOutputBuffer(info, TIMEOUT_US)
        if (oi == MediaCodec.INFO_TRY_AGAIN_LATER) idle++ else idle = 0
        if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
          val of = d.outputFormat
          rate = of.getInteger(MediaFormat.KEY_SAMPLE_RATE)
          ch = of.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
          if (of.containsKey(MediaFormat.KEY_PCM_ENCODING) &&
            of.getInteger(MediaFormat.KEY_PCM_ENCODING) != android.media.AudioFormat.ENCODING_PCM_16BIT
          ) {
            return null
          }
        } else if (oi >= 0) {
          if (info.size > 0) {
            val bpf = ch * 2
            val frames = info.size / bpf
            val startUs = info.presentationTimeUs
            val durUs = frames * 1_000_000L / rate
            if (startUs + durUs > inUs && startUs < outUs) {
              val skip = if (startUs < inUs) ((inUs - startUs) * rate / 1_000_000L).toInt().coerceIn(0, frames) else 0
              var keep = frames - skip
              if (startUs + durUs > outUs) keep = min(keep, ((outUs - startUs) * rate / 1_000_000L).toInt() - skip)
              if (keep > 0) {
                val bytes = ByteArray(keep * bpf)
                val b = d.getOutputBuffer(oi)!!
                b.position(info.offset + skip * bpf)
                b.get(bytes)
                pcm.write(bytes)
              }
            }
          }
          d.releaseOutputBuffer(oi, false)
          if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) outputDone = true
        }
      }

      val a = pcm.toByteArray()
      val bpf = ch * 2
      val total = a.size / bpf
      if (total <= 0) return null
      val r = ByteArray(total * bpf)
      for (i in 0 until total) System.arraycopy(a, i * bpf, r, (total - 1 - i) * bpf, bpf)

      val encFmt = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, rate, ch).apply {
        setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
        setInteger(MediaFormat.KEY_BIT_RATE, if (ch > 1) 128_000 else 96_000)
        setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 65536)
      }
      val e = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC)
      enc = e
      e.configure(encFmt, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
      e.start()

      val samples = ArrayList<AudioSample>()
      var outFormat: MediaFormat? = null
      val ei = MediaCodec.BufferInfo()
      fun drain(wait: Boolean): Boolean {
        while (true) {
          val idx = e.dequeueOutputBuffer(ei, if (wait) TIMEOUT_US else 0)
          when {
            idx == MediaCodec.INFO_TRY_AGAIN_LATER -> return false
            idx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> outFormat = e.outputFormat
            idx >= 0 -> {
              val buf = e.getOutputBuffer(idx)
              if (buf != null && ei.size > 0 && ei.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG == 0) {
                val bytes = ByteArray(ei.size)
                buf.position(ei.offset)
                buf.get(bytes)
                samples.add(AudioSample(bytes, ei.presentationTimeUs, ei.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM.inv()))
              }
              e.releaseOutputBuffer(idx, false)
              if (ei.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return true
            }
          }
        }
      }

      var pos = 0
      var fed = 0L
      var waits = 0
      while (pos < r.size) {
        val ii = e.dequeueInputBuffer(TIMEOUT_US)
        if (ii < 0) {
          drain(false)
          if (++waits > MAX_IDLE) return null
          continue
        }
        waits = 0
        val ib = e.getInputBuffer(ii)!!
        val n = min(ib.capacity() / bpf * bpf, r.size - pos)
        ib.clear()
        ib.put(r, pos, n)
        e.queueInputBuffer(ii, 0, n, fed * 1_000_000L / rate, 0)
        pos += n
        fed += n / bpf
        drain(false)
      }
      var eos = -1
      for (k in 0..MAX_IDLE) {
        eos = e.dequeueInputBuffer(TIMEOUT_US)
        if (eos >= 0) break
        drain(false)
      }
      if (eos < 0) return null
      e.queueInputBuffer(eos, 0, 0, fed * 1_000_000L / rate, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
      var tries = 0
      while (!drain(true)) {
        if (++tries > MAX_IDLE) break
      }
      val f = outFormat ?: return null
      return AudioResult(f, samples)
    } finally {
      runCatching { dec?.stop() }
      runCatching { dec?.release() }
      runCatching { enc?.stop() }
      runCatching { enc?.release() }
      runCatching { ex.release() }
    }
  }
}
