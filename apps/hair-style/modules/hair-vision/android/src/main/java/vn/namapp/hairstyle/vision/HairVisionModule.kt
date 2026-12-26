package vn.namapp.hairstyle.vision

import android.content.Context
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Cửa ngõ JS ↔ Kotlin. Mọi hàm nặng chạy trên luồng nền của module (AsyncFunction).
 * JS bọc ở src/vision.ts; thiếu module (web, Expo Go) thì app vẫn chạy, chỉ không phân tích ảnh được.
 */
class HairVisionModule : Module() {
  private var analyzer: Analyzer? = null

  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context chưa sẵn sàng" }.applicationContext

  private fun analyzer(): Analyzer = analyzer ?: Analyzer(context).also { analyzer = it }

  override fun definition() = ModuleDefinition {
    Name("HairVision")

    OnDestroy {
      analyzer?.close()
      analyzer = null
    }

    AsyncFunction("analyzePhoto") { uri: String, maxSide: Int ->
      guard { analyzer().analyze(uri, maxSide.coerceIn(480, 2048)) }
    }

    AsyncFunction("renderLook") { opts: Map<String, Any?> ->
      guard { Render.run(context, opts) }
    }

    AsyncFunction("templateFace") {
      guard { analyzer().templateFace() }
    }

    AsyncFunction("cropForAi") { uri: String, box: List<Double>?, tall: Boolean ->
      guard { analyzer().cropForAi(uri, box, tall) }
    }

    View(HairCameraView::class) {
      Events("onReady", "onCameraError")
      Prop("color") { view: HairCameraView, hex: String? -> view.color = Recolor.parseColor(hex) }
      Prop("strength") { view: HairCameraView, s: Double -> view.strength = s.toFloat().coerceIn(0f, 1f) }
      Prop("facing") { view: HairCameraView, f: String -> view.setFacing(f) }
      Prop("active") { view: HairCameraView, a: Boolean -> view.setActive(a) }
      AsyncFunction("takePhoto") { view: HairCameraView, promise: Promise -> view.takePhoto(promise) }
      OnViewDestroys { view: HairCameraView -> view.stop() }
    }
  }

  private inline fun <T> guard(block: () -> T): T = try {
    block()
  } catch (t: Throwable) {
    throw if (t is CodedException) t else VisionException(t)
  }
}

class VisionException(t: Throwable) : CodedException(
  when (t.message) {
    "FACE_MODEL_DOWNLOADING" -> "FACE_MODEL_DOWNLOADING"
    else -> "VISION_FAILED"
  },
  t.message ?: t.javaClass.simpleName,
  t,
)
