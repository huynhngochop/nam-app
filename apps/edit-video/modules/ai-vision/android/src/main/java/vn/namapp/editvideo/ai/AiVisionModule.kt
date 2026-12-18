package vn.namapp.editvideo.ai

import android.content.Context
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * Cửa ngõ JS ↔ Kotlin của công cụ AI. Mọi việc nặng chạy trên một luồng nền riêng (lần lượt từng việc, để hai ảnh
 * 2048 px không cùng chiếm bộ nhớ). JS bọc ở src/ai/index.ts.
 */
class AiVisionModule : Module() {
  private val worker: ExecutorService = Executors.newSingleThreadExecutor { r ->
    Thread(r, "ai-vision").apply { priority = Thread.NORM_PRIORITY - 1 }
  }
  private var faces: Faces? = null
  private var segment: Segment? = null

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

  /** Chạy [block] trên luồng nền, trả kết quả hoặc lỗi có mã cho JS. */
  private fun background(promise: Promise, block: () -> Any?) {
    try {
      worker.execute {
        try {
          promise.resolve(block())
        } catch (t: AiFailure) {
          promise.reject(t.code, t.message, t)
        } catch (t: OutOfMemoryError) {
          promise.reject("OUT_OF_MEMORY", "Ảnh quá lớn so với bộ nhớ máy", t)
        } catch (t: Throwable) {
          promise.reject("UNKNOWN", t.message ?: t.javaClass.simpleName, t)
        }
      }
    } catch (t: Throwable) {
      promise.reject("UNKNOWN", "Công cụ AI đang tắt", t)
    }
  }

  override fun definition() = ModuleDefinition {
    Name("AiVision")
    Events("onModelProgress")

    OnDestroy {
      try {
        worker.execute {
          faces?.close()
          segment?.close()
          faces = null
          segment = null
        }
        worker.shutdown()
      } catch (_: Throwable) {
        // đã tắt
      }
    }

    AsyncFunction("modelStatus") { models: List<String>, promise: Promise ->
      background(promise) { Models.status(context, clients(models)) }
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
