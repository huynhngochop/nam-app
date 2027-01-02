package vn.namapp.editvideo.ai

import android.content.Context
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Cửa ngõ JS ↔ Kotlin của công cụ AI. Mọi việc nặng chạy trên một luồng nền riêng (lần lượt từng việc, để hai ảnh
 * 2048 px không cùng chiếm bộ nhớ). JS bọc ở src/ai/index.ts.
 */
class AiVisionModule : Module() {
  private val worker: ExecutorService = Executors.newSingleThreadExecutor { r ->
    Thread(r, "ai-vision").apply { priority = Thread.NORM_PRIORITY - 1 }
  }
  /** Phân tích video chạy lâu (cả phút): luồng riêng để công cụ ảnh không phải chờ. */
  private val videoWorker: ExecutorService = Executors.newSingleThreadExecutor { r ->
    Thread(r, "ai-video").apply { priority = Thread.NORM_PRIORITY - 1 }
  }
  private var faces: Faces? = null
  private var segment: Segment? = null
  @Volatile private var analyzer: VideoAnalyzer? = null
  /** Cờ huỷ đặt lại về false ngay lúc JS gọi (không phải lúc việc bắt đầu chạy), để lệnh huỷ sớm không bị mất. */
  private val videoCancel = AtomicBoolean(false)
  private val enhanceCancel = AtomicBoolean(false)

  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context chưa sẵn sàng" }.applicationContext

  private fun faces(): Faces = faces ?: Faces().also { faces = it }

  private fun segment(): Segment = segment ?: Segment().also { segment = it }

  private fun clients(names: List<String>): Map<String, Any> {
    val out = LinkedHashMap<String, Any>()
    for (n in names) {
      when (n) {
        "face" -> out[n] = faces().boxDetector
        "segment" -> out[n] = segment().client
      }
    }
    return out
  }

  private fun progress(percent: Int) {
    try {
      sendEvent("onModelProgress", mapOf("percent" to percent))
    } catch (_: Throwable) {
      // JS đã tắt: bỏ qua.
    }
  }

  private fun emit(event: String, percent: Int) {
    try {
      sendEvent(event, mapOf("percent" to percent))
    } catch (_: Throwable) {
      // JS đã tắt: bỏ qua.
    }
  }

  /** Chạy [block] trên luồng nền, trả kết quả hoặc lỗi có mã cho JS. */
  private fun background(promise: Promise, pool: ExecutorService = worker, block: () -> Any?) {
    try {
      pool.execute {
        try {
          promise.resolve(block())
        } catch (t: AiFailure) {
          if (t.code != "CANCELLED") android.util.Log.w("AiVision", "việc AI lỗi " + t.code, t)
          promise.reject(t.code, t.message, t)
        } catch (t: OutOfMemoryError) {
          android.util.Log.w("AiVision", "việc AI hết bộ nhớ", t)
          promise.reject("OUT_OF_MEMORY", "Ảnh quá lớn so với bộ nhớ máy", t)
        } catch (t: Throwable) {
          android.util.Log.w("AiVision", "việc AI lỗi", t)
          promise.reject("UNKNOWN", t.message ?: t.javaClass.simpleName, t)
        }
      }
    } catch (t: Throwable) {
      promise.reject("UNKNOWN", "Công cụ AI đang tắt", t)
    }
  }

  override fun definition() = ModuleDefinition {
    Name("AiVision")
    Events("onModelProgress", "onVideoProgress", "onEnhanceProgress")

    OnDestroy {
      try {
        worker.execute {
          faces?.close()
          segment?.close()
          faces = null
          segment = null
        }
        worker.shutdown()
        videoCancel.set(true)
        enhanceCancel.set(true)
        videoWorker.execute {
          analyzer?.close()
          analyzer = null
        }
        videoWorker.shutdown()
      } catch (_: Throwable) {
        // đã tắt
      }
    }

    AsyncFunction("modelStatus") { models: List<String>, promise: Promise ->
      background(promise) {
        // Tách chủ thể có mô hình dự phòng trong APK: không bắt người dùng tải mô-đun ML Kit mới dùng được.
        Models.status(context, clients(models)).mapValues { (k, v) -> if (k == "segment" && v == "missing") "ready" else v }
      }
    }

    AsyncFunction("ensureModels") { models: List<String>, promise: Promise ->
      background(promise) { Models.ensure(context, clients(models).values.toList()) { p -> progress(p) } }
    }

    AsyncFunction("detectFaces") { uri: String, promise: Promise ->
      background(promise) {
        Images.prune(context)
        val bmp = Images.load(context, uri)
        try {
          val list = faces().detect(bmp)
          mapOf("width" to bmp.width, "height" to bmp.height, "faces" to list.map { it.toMap() })
        } finally {
          bmp.recycle()
        }
      }
    }

    AsyncFunction("swapFace") { sourceUri: String, targetUri: String, meshJson: String, promise: Promise ->
      background(promise) { FaceSwap.run(context, sourceUri, targetUri, meshJson) }
    }

    AsyncFunction("cutFace") { uri: String, faceIndex: Int, promise: Promise ->
      background(promise) { FaceCut.run(context, faces(), uri, faceIndex) }
    }

    AsyncFunction("removeBackground") { uri: String, optionsJson: String, promise: Promise ->
      background(promise) {
        Images.prune(context)
        segment().run(context, uri, optionsJson)
      }
    }

    AsyncFunction("renderCostume") { sceneJson: String, faceUri: String, matrix: List<Double>, promise: Promise ->
      background(promise) { Costume.render(context, sceneJson, faceUri, matrix) }
    }

    AsyncFunction("cartoonize") { uri: String, style: String, promise: Promise ->
      background(promise) {
        Images.prune(context)
        Cartoon.run(context, uri, style)
      }
    }

    // ----------------------------------------------------------------------------- Đợt 3

    AsyncFunction("analyzeVideo") { uri: String, optionsJson: String, promise: Promise ->
      videoCancel.set(false)
      background(promise, videoWorker) {
        val o = JSONObject(optionsJson)
        val a = analyzer ?: VideoAnalyzer(context, videoCancel).also { analyzer = it }
        a.run(
          uri,
          o.optBoolean("mask", false),
          o.optBoolean("face", false),
          if (o.has("trimInMs")) o.optLong("trimInMs") else null,
          if (o.has("trimOutMs")) o.optLong("trimOutMs") else null,
        ) { p -> emit("onVideoProgress", p) }
      }
    }

    Function("cancelAnalyzeVideo") {
      videoCancel.set(true)
      Unit
    }

    AsyncFunction("styleImage") { uri: String, styleId: String, strength: Double, promise: Promise ->
      background(promise) { StyleTransfer.run(context, uri, styleId, strength.toFloat()) }
    }

    AsyncFunction("enhanceImage") { uri: String, promise: Promise ->
      enhanceCancel.set(false)
      background(promise) { Enhance.run(context, uri, enhanceCancel) { p -> emit("onEnhanceProgress", p) } }
    }

    Function("cancelEnhance") {
      enhanceCancel.set(true)
      Unit
    }

    AsyncFunction("saveImage") { uri: String, name: String, promise: Promise ->
      background(promise) { Gallery.save(context, uri, name) }
    }

    AsyncFunction("clearCache") { promise: Promise ->
      background(promise) {
        Images.clear(context)
        null
      }
    }
  }
}
