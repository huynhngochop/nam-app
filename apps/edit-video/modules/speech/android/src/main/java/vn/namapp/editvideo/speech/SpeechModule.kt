package vn.namapp.editvideo.speech

import android.content.Context
import android.content.res.AssetFileDescriptor
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject
import java.io.File
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong

/**
 * Cửa ngõ JS ↔ Kotlin của giọng nói. JS bọc ở src/speech/index.ts.
 *
 * - Mô hình phụ đề gộp sẵn trong APK (assets, không nén, đọc thẳng bằng fd); bản dựng không có thì tải về files/speech.
 * - Tải mô hình phụ đề và nhận giọng chạy lần lượt trên luồng nền "speech" (một việc mỗi lúc, mô hình chiếm khoảng
 *   150–200 MB RAM khi chạy nên nạp lúc bắt đầu và giải phóng ngay khi xong).
 * - Đọc chữ chạy trên luồng "speech-tts" riêng.
 * - Tiến độ gửi qua sự kiện onSpeechProgress { task, percent, received?, total? }.
 */
class SpeechModule : Module() {
  private val worker: ExecutorService = Executors.newSingleThreadExecutor { r ->
    Thread(r, "speech").apply { priority = Thread.NORM_PRIORITY - 1 }
  }
  private val ttsWorker: ExecutorService = Executors.newSingleThreadExecutor { r -> Thread(r, "speech-tts") }

  private val busy = AtomicBoolean(false)
  private val cancelFlag = AtomicBoolean(false)
  private val ttsCancel = AtomicBoolean(false)
  private val runningHandle = AtomicLong(0L)
  /** Giữ khi huỷ hay giải phóng mô hình: không gọi nativeCancel lên một Handle đã bị giải phóng. */
  private val handleLock = Any()
  @Volatile
  private var tts: Tts? = null

  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context chưa sẵn sàng" }.applicationContext

  private fun downloader() = ModelDownloader(File(context.filesDir, "speech"))

  /**
   * Mô hình gộp sẵn trong APK (assets/<assetPath>, không nén), null nếu bản dựng không có hoặc bị nén (openFd chỉ mở
   * được file không nén). Người gọi phải đóng.
   */
  private fun openBundled(sp: ModelDownloader.Spec): AssetFileDescriptor? {
    val path = sp.assetPath ?: return null
    val afd = try {
      context.assets.openFd(path)
    } catch (_: Exception) {
      return null
    }
    if (afd.length !in sp.minBytes..sp.maxBytes) {
      afd.close()
      return null
    }
    return afd
  }

  private fun bundledBytes(sp: ModelDownloader.Spec): Long =
    openBundled(sp)?.use { it.length } ?: -1L

  private fun status(sp: ModelDownloader.Spec): Map<String, Any> {
    val n = bundledBytes(sp)
    if (n > 0) return mapOf("ready" to true, "sizeBytes" to n.toDouble(), "partialBytes" to 0.0, "bundled" to true)
    return downloader().status(sp)
  }

  /** Nạp mô hình: bản trong APK nếu có, không thì bản đã tải về máy. */
  private fun initModel(sp: ModelDownloader.Spec, dl: ModelDownloader): Long {
    val afd = openBundled(sp)
    return try {
      if (afd != null) {
        WhisperBridge.nativeInitFd(afd.parcelFileDescriptor.fd, afd.startOffset, afd.length)
      } else {
        WhisperBridge.nativeInit(dl.modelFile(sp).absolutePath)
      }
    } catch (e: IllegalStateException) {
      throw SpeechFailure("BAD_MODEL", e.message ?: "Không nạp được mô hình", e)
    } finally {
      afd?.close()
    }
  }

  private fun spec(json: String): ModelDownloader.Spec {
    val o = JSONObject(json)
    return ModelDownloader.Spec(
      assetPath = if (o.isNull("assetPath")) null else o.optString("assetPath").ifEmpty { null },
      url = o.getString("url"),
      fileName = o.getString("fileName"),
      minBytes = o.getLong("minBytes"),
      maxBytes = o.getLong("maxBytes"),
      sha256 = if (o.isNull("sha256")) null else o.optString("sha256").ifEmpty { null },
    )
  }

  private fun progress(task: String, percent: Int, received: Long = -1L, total: Long = -1L) {
    try {
      val body = HashMap<String, Any>()
      body["task"] = task
      body["percent"] = percent
      if (received >= 0) body["received"] = received.toDouble()
      if (total >= 0) body["total"] = total.toDouble()
      sendEvent("onSpeechProgress", body)
    } catch (_: Throwable) {
      // JS đã tắt: bỏ qua.
    }
  }

  private fun reject(promise: Promise, t: Throwable) {
    when (t) {
      is SpeechFailure -> promise.reject(t.code, t.message, t)
      is OutOfMemoryError -> promise.reject("OUT_OF_MEMORY", "Máy không đủ bộ nhớ", t)
      is IllegalStateException -> promise.reject("TRANSCRIBE_FAILED", t.message ?: "Nhận giọng thất bại", t)
      else -> promise.reject("UNKNOWN", t.message ?: t.javaClass.simpleName, t)
    }
  }

  /** Việc nặng: một việc mỗi lúc. */
  private fun heavy(promise: Promise, block: () -> Any?) {
    if (!busy.compareAndSet(false, true)) {
      promise.reject("BUSY", "Đang có việc giọng nói khác chạy", null)
      return
    }
    cancelFlag.set(false)
    try {
      worker.execute {
        try {
          promise.resolve(block())
        } catch (t: Throwable) {
          reject(promise, t)
        } finally {
          busy.set(false)
        }
      }
    } catch (t: Throwable) {
      busy.set(false)
      promise.reject("UNKNOWN", "Bộ giọng nói đang tắt", t)
    }
  }

  private fun light(promise: Promise, block: () -> Any?) {
    try {
      ttsWorker.execute {
        try {
          promise.resolve(block())
        } catch (t: Throwable) {
          reject(promise, t)
        }
      }
    } catch (t: Throwable) {
      promise.reject("UNKNOWN", "Bộ giọng nói đang tắt", t)
    }
  }

  private fun threads(): Int {
    val n = Runtime.getRuntime().availableProcessors()
    // Máy 8 nhân thường có 4 nhân lớn: dùng 4 luồng. Máy ít nhân dùng hết.
    return if (n >= 8) 4 else n.coerceIn(1, 4)
  }

  private fun transcribe(specJson: String, planJson: String, language: String): String {
    val sp = spec(specJson)
    val dl = downloader()
    if (bundledBytes(sp) <= 0 && !dl.isReady(sp)) throw SpeechFailure("MODEL_NOT_READY", "Chưa tải mô hình phụ đề")
    val plan = JSONObject(planJson).getJSONArray("segments")
    val segments = ArrayList<AudioExtractor.Segment>()
    for (i in 0 until plan.length()) {
      val s = plan.getJSONObject(i)
      segments.add(AudioExtractor.Segment(s.getString("uri"), s.getLong("fromMs"), s.getLong("toMs")))
    }
    if (segments.isEmpty()) throw SpeechFailure("NO_AUDIO", "Video không có tiếng để nhận")

    WhisperBridge.load()
    val dir = File(context.cacheDir, "speech").apply { mkdirs() }
    val pcm = File(dir, "pcm-${System.currentTimeMillis()}.raw")
    try {
      // 0–20%: tách tiếng; 20–100%: nhận giọng.
      AudioExtractor.extract(context, segments, pcm, cancelFlag) { f -> progress("transcribe", (f * 20).toInt()) }
      if (cancelFlag.get()) throw SpeechFailure("CANCELLED", "Đã dừng")
      val handle = initModel(sp, dl)
      runningHandle.set(handle)
      try {
        if (cancelFlag.get()) throw SpeechFailure("CANCELLED", "Đã dừng")
        val listener = object : WhisperBridge.ProgressListener {
          override fun onProgress(percent: Int) {
            progress("transcribe", 20 + percent * 80 / 100)
          }
        }
        val bytes = WhisperBridge.nativeTranscribe(handle, pcm.absolutePath, language, threads(), 300, listener)
          ?: throw SpeechFailure("CANCELLED", "Đã dừng")
        progress("transcribe", 100)
        return String(bytes, Charsets.UTF_8)
      } finally {
        synchronized(handleLock) {
          runningHandle.set(0L)
          WhisperBridge.nativeRelease(handle)
        }
      }
    } finally {
      pcm.delete()
    }
  }

  private fun cancelNative() {
    synchronized(handleLock) {
      val h = runningHandle.get()
      if (h != 0L) WhisperBridge.nativeCancel(h)
    }
  }

  private fun ttsEngine(): Tts = tts ?: Tts(context).also { tts = it }

  override fun definition() = ModuleDefinition {
    Name("Speech")
    Events("onSpeechProgress")

    OnDestroy {
      cancelFlag.set(true)
      ttsCancel.set(true)
      cancelNative()
      try {
        ttsWorker.execute {
          tts?.shutdown()
          tts = null
        }
        ttsWorker.shutdown()
        worker.shutdown()
      } catch (_: Throwable) {
        // đã tắt
      }
    }

    AsyncFunction("modelStatus") { specJson: String, promise: Promise ->
      light(promise) { status(spec(specJson)) }
    }

    AsyncFunction("downloadModel") { specJson: String, promise: Promise ->
      heavy(promise) {
        val sp = spec(specJson)
        // Đã có sẵn trong APK: không tải.
        if (bundledBytes(sp) > 0) return@heavy status(sp)
        val dl = downloader()
        dl.download(sp, cancelFlag) { received, total ->
          val pct = if (total > 0) (received * 100 / total).toInt().coerceIn(0, 100) else -1
          progress("download", pct, received, total)
        }
        status(sp)
      }
    }

    AsyncFunction("deleteModel") { specJson: String, promise: Promise ->
      heavy(promise) {
        downloader().delete(spec(specJson))
        null
      }
    }

    AsyncFunction("transcribe") { specJson: String, planJson: String, language: String, promise: Promise ->
      heavy(promise) { transcribe(specJson, planJson, language) }
    }

    /** Dừng việc đang chạy (tải mô hình, nhận giọng, đọc chữ). Phần đã tải giữ lại để tải tiếp. */
    Function("cancel") {
      cancelFlag.set(true)
      ttsCancel.set(true)
      cancelNative()
      tts?.stop()
      Unit
    }

    AsyncFunction("ttsVoices") { promise: Promise ->
      light(promise) { ttsEngine().voices() }
    }

    AsyncFunction("synthesize") { text: String, optionsJson: String, promise: Promise ->
      ttsCancel.set(false)
      light(promise) {
        val o = JSONObject(optionsJson)
        val voice = if (o.isNull("voice")) null else o.optString("voice").ifEmpty { null }
        val rate = o.optDouble("rate", 1.0).toFloat()
        val pitch = o.optDouble("pitch", 1.0).toFloat()
        ttsEngine().synthesize(text, voice, rate, pitch, ttsCancel)
      }
    }
  }
}
