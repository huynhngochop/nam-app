package vn.namapp.editvideo.engine

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.FileNotFoundException

/**
 * Cửa ngõ JS ↔ Kotlin. Hàm nặng (đọc file, dựng composition) chạy trên luồng nền của module;
 * mọi thứ chạm vào trình phát hay Transformer chạy trên luồng chính.
 */
@OptIn(UnstableApi::class)
class VideoEngineModule : Module() {
  private val main = Handler(Looper.getMainLooper())
  private var exporter: Exporter? = null

  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context chưa sẵn sàng" }.applicationContext

  private fun send(name: String, body: Map<String, Any?>) {
    try {
      sendEvent(name, body)
    } catch (_: Throwable) {
      // JS đã tắt: bỏ qua.
    }
  }

  override fun definition() = ModuleDefinition {
    Name("VideoEngine")
    Events("onPlaybackStatus", "onPreviewError", "onExportProgress", "onReverseProgress")

    OnCreate {
      UriIO.app = context
      preview = PreviewController(context, ::send)
      exporter = Exporter(context, ::send)
    }

    OnDestroy {
      main.post {
        preview?.release()
        preview = null
      }
    }

    AsyncFunction("capabilities") {
      val lowEnd = DeviceInfo.isLowEnd(context)
      mapOf(
        "platform" to "android",
        "engineVersion" to ENGINE_VERSION,
        "schemaVersion" to ProjectParser.SCHEMA_VERSION,
        "maxExportResolution" to if (lowEnd) "1080p" else Exporter.maxResolution(),
        "hevc" to Exporter.hasHevcEncoder(),
        "reverse" to true,
        "stabilize" to (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P),
        "smoothSlow" to true,
        "overlappingTransitions" to true,
        "transitions" to SUPPORTED_TRANSITIONS,
        "textAnimations" to TEXT_ANIMATIONS,
        "lowEndDevice" to lowEnd,
        // Đợt 2: hiệu ứng hình, hoạt ảnh vào/ra của clip (kèm lật), chuyển động lớp chữ/sticker.
        "effects" to SUPPORTED_EFFECTS,
        "clipAnimations" to SUPPORTED_CLIP_ANIMATIONS,
        "overlayMotion" to true,
        // Đợt 3: lớp video chồng, hoà trộn, mặt nạ, phông xanh, tách nền (.evmask), làm đẹp (.evface), phụ đề từng chữ,
        // chuyển động lặp. Làm nét/giảm nhiễu nằm trong bộ lọc, không cần cờ.
        "videoOverlays" to true,
        "blendModes" to SUPPORTED_BLENDS,
        "maskShapes" to SUPPORTED_MASKS,
        "chromaKey" to true,
        "cutout" to true,
        "beauty" to true,
        "captionWords" to true,
        "overlayLoops" to SUPPORTED_LOOPS,
      )
    }

    // Nướng sẵn bản đảo ngược của đoạn [inMs, outMs] (lần sau xem trước/xuất dùng lại ngay). Tiến độ qua onReverseProgress.
    AsyncFunction("reversePrepare") { uri: String, inMs: Double, outMs: Double ->
      guard {
        val f = Reverser.ensure(context, uri, inMs.toLong(), outMs.toLong()) { p ->
          send("onReverseProgress", mapOf("uri" to uri, "progress" to p.toDouble()))
        }
        mapOf("uri" to Uri.fromFile(f).toString(), "sizeBytes" to f.length().toDouble())
      }
    }

    AsyncFunction("probe") { uri: String -> guard { Probe.run(context, uri) } }

    // B4: rung nhẹ khi mục trên timeline dính vào một điểm. performHapticFeedback không cần quyền VIBRATE và tự
    // theo cài đặt "rung khi chạm" của máy.
    Function("tick") {
      val view = appContext.currentActivity?.window?.decorView ?: return@Function false
      view.post { view.performHapticFeedback(android.view.HapticFeedbackConstants.CLOCK_TICK) }
      true
    }

    AsyncFunction("thumbnails") { uri: String, timesMs: List<Double>, height: Int ->
      guard { Thumbnails.run(context, uri, timesMs.map { it.toLong() }, height.coerceIn(32, 720)) }
    }

    AsyncFunction("waveform") { uri: String, trimInMs: Double, trimOutMs: Double, buckets: Int ->
      guard { Waveforms.run(context, uri, trimInMs.toLong(), trimOutMs.toLong(), buckets.coerceIn(1, 4000)) }
    }

    // Dựng composition ở luồng nền (giải mã, thu nhỏ ảnh), giao cho trình phát ở luồng chính.
    AsyncFunction("previewLoad") { json: String, startMs: Double, promise: Promise ->
      val gen = synchronized(this@VideoEngineModule) {
        loadGen++
        lastJson = json
        loadGen
      }
      val built = try {
        buildPreview(json)
      } catch (t: Throwable) {
        promise.reject(toCoded(t))
        return@AsyncFunction
      }
      main.post {
        try {
          requireNotNull(preview).load(built, startMs.toLong())
          promise.resolve(null)
        } catch (t: Throwable) {
          promise.reject(toCoded(t))
        }
      }
    }

    // App ra nền (mở thư viện ảnh, bấm Home, có cuộc gọi): trả bộ giải mã cho hệ thống. Trình phát đang tạm dừng vẫn
    // giữ bộ giải mã video; app khác (trình chọn ảnh giải mã ảnh thu nhỏ của video) cần chúng, máy yếu và máy ảo có ít.
    // Về lại app thì dựng lại xem trước đúng chỗ đang đứng, ở trạng thái tạm dừng.
    OnActivityEntersBackground {
      main.post { preview?.suspend() }
    }

    OnActivityEntersForeground {
      main.post {
        val pv = preview ?: return@post
        val at = pv.takeSuspendedPosition() ?: return@post
        val (json, gen) = synchronized(this@VideoEngineModule) { lastJson to loadGen }
        if (json == null) return@post
        Thread {
          val built = try {
            buildPreview(json)
          } catch (t: Throwable) {
            android.util.Log.w("VideoEngine", "preview resume failed", t)
            return@Thread
          }
          main.post {
            // JS đã nạp dự án mới trong lúc dựng lại (vd. vừa thêm đoạn từ thư viện ảnh): bản đó mới hơn, bỏ bản này.
            val stale = synchronized(this@VideoEngineModule) { gen != loadGen }
            if (stale || preview !== pv) return@post
            runCatching { pv.load(built, at) }.onFailure { android.util.Log.w("VideoEngine", "preview resume failed", it) }
          }
        }.start()
      }
    }

    AsyncFunction("previewPlay") { preview?.play(); Unit }.runOnQueue(Queues.MAIN)
    AsyncFunction("previewPause") { preview?.pause(); Unit }.runOnQueue(Queues.MAIN)
    AsyncFunction("previewSeek") { ms: Double -> preview?.seek(ms.toLong()); Unit }.runOnQueue(Queues.MAIN)
    AsyncFunction("previewSetScrubbing") { on: Boolean -> preview?.setScrubbing(on); Unit }.runOnQueue(Queues.MAIN)
    AsyncFunction("previewStatus") { preview?.status() ?: emptyMap<String, Any?>() }.runOnQueue(Queues.MAIN)
    AsyncFunction("previewRelease") {
      synchronized(this@VideoEngineModule) {
        loadGen++
        lastJson = null
      }
      preview?.release()
      Unit
    }.runOnQueue(Queues.MAIN)
    // G4: ảnh JPEG của khung đang hiện trên khung xem trước.
    AsyncFunction("previewSnapshot") { promise: Promise ->
      val p = preview
      if (p == null) {
        promise.reject(CodedException("ERR_NOT_READY", "Khung xem trước chưa sẵn sàng", null))
        return@AsyncFunction
      }
      p.snapshot { r -> r.onSuccess { promise.resolve(it) }.onFailure { promise.reject(toCoded(it)) } }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("exportStart") { jobId: String, json: String, optionsJson: String, promise: Promise ->
      val ex = exporter
      if (ex == null || ex.busy) {
        promise.reject("ERR_BUSY", "Đang xuất một video khác", null)
        return@AsyncFunction
      }
      val prepared = try {
        val p = ProjectParser.parse(json)
        val opts = Exporter.parseOptions(optionsJson, p.fps)
        val fps = opts.fps ?: p.fps
        val (w, h) = canvasSize(p.aspect, opts.shortSide)
        Triple(CompositionFactory.build(context, p.withFps(fps), w, h, preview = false), opts, fps)
      } catch (t: Throwable) {
        promise.reject(toCoded(t))
        return@AsyncFunction
      }
      main.post {
        try {
          // Máy yếu không chạy nổi vừa xem trước vừa xuất: dừng xem trước.
          preview?.pause()
          ex.start(jobId, prepared.first, prepared.second, prepared.third) { r ->
            r.onSuccess { promise.resolve(it) }.onFailure { promise.reject(toCoded(it)) }
          }
        } catch (t: Throwable) {
          promise.reject(toCoded(t))
        }
      }
    }

    // Chép video đã xuất vào thư viện ảnh qua MediaStore (không cần quyền đọc thư viện). Chạy ở luồng nền.
    AsyncFunction("saveToGallery") { uri: String, name: String -> guard { GallerySaver.save(context, uri, name) } }

    AsyncFunction("exportCancel") { jobId: String -> exporter?.cancel(jobId); Unit }.runOnQueue(Queues.MAIN)

    AsyncFunction("clearCache") {
      if (exporter?.busy == true) throw CodedException("ERR_BUSY", "Đang xuất video, chưa xoá được bộ nhớ đệm", null)
      UriIO.cacheDir(context, "").deleteRecursively()
      Unit
    }

    View(VideoEngineView::class) {
      OnViewDestroys { v -> preview?.detach(v) }
    }
  }

  // Dự án xem trước gần nhất (để dựng lại khi app về từ nền) và số lần nạp (để bỏ bản dựng lại đã cũ).
  private var lastJson: String? = null
  private var loadGen = 0L

  private fun buildPreview(json: String): BuiltComposition {
    val p = ProjectParser.parse(json)
    val cap = CompositionFactory.previewShortSide(DeviceInfo.isLowEnd(context))
    val (bw, bh) = preview?.viewBox() ?: (0 to 0)
    val (w, h) = canvasSize(p.aspect, CompositionFactory.previewShortFor(p.aspect, bw, bh, cap))
    return CompositionFactory.build(context, p, w, h, preview = true)
  }

  private inline fun <T> guard(block: () -> T): T = try {
    block()
  } catch (t: Throwable) {
    throw toCoded(t)
  }

  companion object {
    const val ENGINE_VERSION = "0.3.0"

    /** Một trình phát cho cả app; khung xem trước tự gắn vào khi hiện lên màn hình. */
    @Volatile
    var preview: PreviewController? = null
      private set

    val TEXT_ANIMATIONS = listOf(
      "none", "fade", "slide-up", "slide-down", "slide-left", "slide-right",
      "zoom", "pop", "bounce", "blink", "spin", "typewriter",
    )

    fun toCoded(t: Throwable): CodedException {
      android.util.Log.w("VideoEngine", "engine call failed", t)
      return toCodedInner(t)
    }

    private fun toCodedInner(t: Throwable): CodedException = when (t) {
      is CodedException -> t
      is EngineFailure -> CodedException("ERR_" + t.code, t.message, t)
      is InvalidProjectException -> CodedException("ERR_INVALID_PROJECT", t.message, t)
      is FileNotFoundException -> CodedException("ERR_FILE_NOT_FOUND", t.message, t)
      is SecurityException -> CodedException("ERR_FILE_NOT_FOUND", t.message, t)
      is UnsupportedFormatException -> CodedException("ERR_UNSUPPORTED_FORMAT", t.message, t)
      is OutOfMemoryError -> CodedException("ERR_OUT_OF_MEMORY", "Máy hết bộ nhớ, thử độ phân giải thấp hơn", null)
      else -> CodedException("ERR_UNKNOWN", t.message ?: t.javaClass.simpleName, t)
    }
  }
}
