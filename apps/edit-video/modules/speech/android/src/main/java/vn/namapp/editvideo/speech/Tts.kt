package vn.namapp.editvideo.speech

import android.content.Context
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMuxer
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Đọc chữ thành giọng bằng TextToSpeech có sẵn của Android (không thêm thư viện, không gửi chữ đi đâu khi giọng là
 * giọng trên máy). Chữ dài được chia câu, mỗi phần ra một WAV, ghép lại rồi nén AAC thành `.m4a` (docs/lean-app.md:
 * âm thanh dùng .m4a). Nén lỗi thì trả WAV.
 */
class Tts(private val context: Context) {
  private var engine: TextToSpeech? = null
  private val waiting = ConcurrentHashMap<String, CountDownLatch>()
  private val errors = ConcurrentHashMap<String, Int>()

  private val listener = object : UtteranceProgressListener() {
    override fun onStart(utteranceId: String?) = Unit

    override fun onDone(utteranceId: String?) {
      utteranceId?.let { waiting.remove(it)?.countDown() }
    }

    @Deprecated("Deprecated in Java")
    override fun onError(utteranceId: String?) {
      onError(utteranceId, TextToSpeech.ERROR)
    }

    override fun onError(utteranceId: String?, errorCode: Int) {
      utteranceId?.let {
        errors[it] = errorCode
        waiting.remove(it)?.countDown()
      }
    }
  }

  @Synchronized
  private fun engine(): TextToSpeech {
    engine?.let { return it }
    val latch = CountDownLatch(1)
    var status = TextToSpeech.ERROR
    var created: TextToSpeech? = null
    // TextToSpeech gọi lại trên luồng chính: tạo ở đó, luồng nền chờ tối đa 10 giây.
    Handler(Looper.getMainLooper()).post {
      try {
        created = TextToSpeech(context.applicationContext) { s ->
          status = s
          latch.countDown()
        }
      } catch (_: Throwable) {
        latch.countDown()
      }
    }
    latch.await(10, TimeUnit.SECONDS)
    val tts = created
    if (tts == null || status != TextToSpeech.SUCCESS) {
      try {
        tts?.shutdown()
      } catch (_: Throwable) {
      }
      throw SpeechFailure("TTS_UNAVAILABLE", "Máy chưa có bộ đọc chữ thành giọng")
    }
    tts.setOnUtteranceProgressListener(listener)
    engine = tts
    return tts
  }

  /** Giọng dùng được không cần mạng. */
  private fun offlineVoices(tts: TextToSpeech): List<Voice> =
    (tts.voices ?: emptySet()).filter { v ->
      !v.isNetworkConnectionRequired && !v.features.orEmpty().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)
    }

  fun voices(): List<Map<String, Any>> {
    val tts = engine()
    return offlineVoices(tts).map { v ->
      mapOf(
        "id" to v.name,
        "name" to v.name,
        "language" to v.locale.toLanguageTag(),
        "quality" to v.quality,
      )
    }
  }

  fun synthesize(text: String, voiceId: String?, rate: Float, pitch: Float, cancel: AtomicBoolean): Map<String, Any> {
    val clean = text.trim()
    if (clean.isEmpty()) throw SpeechFailure("TTS_FAILED", "Chưa có chữ để đọc")
    val tts = engine()
    val voices = offlineVoices(tts)
    val voice = voiceId?.let { id -> voices.firstOrNull { it.name == id } }
    if (voice != null) {
      tts.setVoice(voice)
    } else {
      // Không chọn giọng: ưu tiên tiếng Việt nếu máy có.
      val vi = Locale("vi", "VN")
      val ok = tts.isLanguageAvailable(vi)
      if (ok >= TextToSpeech.LANG_AVAILABLE) tts.setLanguage(vi)
    }
    tts.setSpeechRate(rate.coerceIn(0.25f, 4f))
    tts.setPitch(pitch.coerceIn(0.25f, 4f))

    val dir = File(context.cacheDir, "speech").apply { mkdirs() }
    val stamp = System.currentTimeMillis()
    val max = (TextToSpeech.getMaxSpeechInputLength() - 100).coerceAtLeast(200)
    val parts = splitText(clean, max)
    val wavs = ArrayList<File>()
    try {
      for ((i, part) in parts.withIndex()) {
        if (cancel.get()) throw SpeechFailure("CANCELLED", "Đã dừng")
        val wav = File(dir, "tts-$stamp-$i.wav")
        val id = "ev-$stamp-$i"
        val latch = CountDownLatch(1)
        waiting[id] = latch
        val r = tts.synthesizeToFile(part, Bundle(), wav, id)
        if (r != TextToSpeech.SUCCESS) {
          waiting.remove(id)
          throw SpeechFailure("TTS_FAILED", "Bộ đọc chữ từ chối đoạn chữ")
        }
        if (!latch.await(120, TimeUnit.SECONDS)) throw SpeechFailure("TTS_FAILED", "Bộ đọc chữ không trả lời")
        errors.remove(id)?.let { throw SpeechFailure("TTS_FAILED", "Bộ đọc chữ báo lỗi $it") }
        wavs.add(wav)
      }
      val pcm = Wav.readAll(wavs)
      val durationMs = pcm.samples.size.toLong() * 1000L / (pcm.rate.toLong() * pcm.channels).coerceAtLeast(1L)
      val m4a = File(dir, "tts-$stamp.m4a")
      val out = try {
        Wav.encodeM4a(pcm, m4a)
        m4a
      } catch (_: Throwable) {
        m4a.delete()
        val wav = File(dir, "tts-$stamp.wav")
        Wav.write(pcm, wav)
        wav
      }
      return mapOf("uri" to "file://" + out.absolutePath, "durationMs" to durationMs.toDouble())
    } finally {
      for (w in wavs) w.delete()
      for (i in parts.indices) File(dir, "tts-$stamp-$i.wav").delete()
    }
  }

  fun stop() {
    try {
      engine?.stop()
    } catch (_: Throwable) {
    }
  }

  fun shutdown() {
    try {
      engine?.shutdown()
    } catch (_: Throwable) {
    }
    engine = null
  }

  companion object {
    /** Chia chữ thành phần ≤ [max] ký tự, ưu tiên ngắt ở cuối câu rồi tới dấu phẩy, dấu cách. */
    fun splitText(text: String, max: Int): List<String> {
      val out = ArrayList<String>()
      var rest = text
      while (rest.length > max) {
        val window = rest.substring(0, max)
        var cut = maxOf(window.lastIndexOf(". "), window.lastIndexOf("! "), window.lastIndexOf("? "), window.lastIndexOf('\n'))
        if (cut < max / 3) cut = maxOf(window.lastIndexOf(", "), window.lastIndexOf("; "))
        if (cut < max / 3) cut = window.lastIndexOf(' ')
        if (cut <= 0) cut = max - 1
        out.add(rest.substring(0, cut + 1).trim())
        rest = rest.substring(cut + 1)
      }
      if (rest.isNotBlank()) out.add(rest.trim())
      return out.filter { it.isNotEmpty() }
    }
  }
}

/** Đọc/ghi WAV PCM 16-bit và nén AAC-LC vào .m4a bằng MediaCodec + MediaMuxer. */
object Wav {
  class Pcm(val samples: ShortArray, val rate: Int, val channels: Int)

  fun readAll(files: List<File>): Pcm {
    var rate = 0
    var channels = 0
    val chunks = ArrayList<ShortArray>()
    for (f in files) {
      val p = read(f)
      if (rate == 0) {
        rate = p.rate
        channels = p.channels
      }
      // Các phần cùng một giọng nên cùng định dạng; khác thì bỏ phần lạ.
      if (p.rate == rate && p.channels == channels) chunks.add(p.samples)
    }
    if (rate == 0) throw SpeechFailure("TTS_FAILED", "Bộ đọc chữ không tạo được âm thanh")
    val total = chunks.sumOf { it.size }
    val all = ShortArray(total)
    var pos = 0
    for (c in chunks) {
      System.arraycopy(c, 0, all, pos, c.size)
      pos += c.size
    }
    return Pcm(all, rate, channels)
  }

  fun read(file: File): Pcm {
    val bytes = file.readBytes()
    val b = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
    if (bytes.size < 12 || String(bytes, 0, 4) != "RIFF" || String(bytes, 8, 4) != "WAVE") {
      throw SpeechFailure("TTS_FAILED", "File giọng đọc không phải WAV")
    }
    var p = 12
    var rate = 0
    var channels = 1
    var bits = 16
    var dataStart = -1
    var dataLen = 0
    while (p + 8 <= bytes.size) {
      val id = String(bytes, p, 4)
      val size = b.getInt(p + 4)
      val body = p + 8
      if (id == "fmt ") {
        channels = b.getShort(body + 2).toInt().coerceAtLeast(1)
        rate = b.getInt(body + 4)
        bits = b.getShort(body + 14).toInt()
      } else if (id == "data") {
        dataStart = body
        // Một số bộ đọc ghi kích thước 0 hoặc sai khi ghi kiểu luồng: lấy tới hết file.
        dataLen = if (size <= 0 || body + size > bytes.size) bytes.size - body else size
        break
      }
      if (size < 0) break
      p = body + size + (size and 1)
    }
    if (rate <= 0 || dataStart < 0) throw SpeechFailure("TTS_FAILED", "File giọng đọc hỏng")
    val samples = when (bits) {
      16 -> ShortArray(dataLen / 2) { i -> b.getShort(dataStart + i * 2) }
      8 -> ShortArray(dataLen) { i -> (((bytes[dataStart + i].toInt() and 0xFF) - 128) shl 8).toShort() }
      else -> throw SpeechFailure("TTS_FAILED", "Định dạng giọng đọc chưa hỗ trợ")
    }
    return Pcm(samples, rate, channels)
  }

  fun write(pcm: Pcm, file: File) {
    val dataLen = pcm.samples.size * 2
    val b = ByteBuffer.allocate(44 + dataLen).order(ByteOrder.LITTLE_ENDIAN)
    b.put("RIFF".toByteArray()).putInt(36 + dataLen).put("WAVE".toByteArray())
    b.put("fmt ".toByteArray()).putInt(16).putShort(1).putShort(pcm.channels.toShort()).putInt(pcm.rate)
      .putInt(pcm.rate * pcm.channels * 2).putShort((pcm.channels * 2).toShort()).putShort(16)
    b.put("data".toByteArray()).putInt(dataLen)
    for (s in pcm.samples) b.putShort(s)
    file.writeBytes(b.array())
  }

  fun encodeM4a(pcm: Pcm, out: File) {
    val mime = MediaFormat.MIMETYPE_AUDIO_AAC
    val format = MediaFormat.createAudioFormat(mime, pcm.rate, pcm.channels)
    format.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
    format.setInteger(MediaFormat.KEY_BIT_RATE, 64_000 * pcm.channels)
    format.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16 * 1024)
    val enc = MediaCodec.createEncoderByType(mime)
    var muxer: MediaMuxer? = null
    var muxerStarted = false
    try {
      enc.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
      enc.start()
      val m = MediaMuxer(out.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
      muxer = m
      var track = -1
      val info = MediaCodec.BufferInfo()
      var fed = 0 // số mẫu (gộp mọi kênh) đã đưa vào
      var inputDone = false
      var outputDone = false
      var idle = 0
      val frameSamples = pcm.channels
      while (!outputDone) {
        if (!inputDone) {
          val inIdx = enc.dequeueInputBuffer(10_000)
          if (inIdx >= 0) {
            val buf = enc.getInputBuffer(inIdx)!!
            buf.clear()
            val room = buf.remaining() / 2
            val n = minOf(room - room % frameSamples, pcm.samples.size - fed)
            val ptsUs = (fed / frameSamples).toLong() * 1_000_000L / pcm.rate
            if (n <= 0) {
              enc.queueInputBuffer(inIdx, 0, 0, ptsUs, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              inputDone = true
            } else {
              val sb = buf.order(ByteOrder.LITTLE_ENDIAN)
              for (i in 0 until n) sb.putShort(pcm.samples[fed + i])
              enc.queueInputBuffer(inIdx, 0, n * 2, ptsUs, 0)
              fed += n
            }
          }
        }
        val outIdx = enc.dequeueOutputBuffer(info, 10_000)
        when {
          outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
            track = m.addTrack(enc.outputFormat)
            m.start()
            muxerStarted = true
          }
          outIdx >= 0 -> {
            idle = 0
            val data = enc.getOutputBuffer(outIdx)!!
            val config = (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0
            if (!config && info.size > 0 && muxerStarted) {
              data.position(info.offset)
              data.limit(info.offset + info.size)
              m.writeSampleData(track, data, info)
            }
            enc.releaseOutputBuffer(outIdx, false)
            if ((info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outputDone = true
          }
          outIdx == MediaCodec.INFO_TRY_AGAIN_LATER && inputDone -> {
            if (++idle > 500) throw IllegalStateException("Bộ nén AAC không trả kết quả")
          }
        }
      }
    } finally {
      try {
        enc.stop()
      } catch (_: Throwable) {
      }
      enc.release()
      try {
        if (muxerStarted) muxer?.stop()
      } catch (_: Throwable) {
      }
      muxer?.release()
    }
    if (!muxerStarted || out.length() == 0L) throw IllegalStateException("Không nén được AAC")
  }
}
