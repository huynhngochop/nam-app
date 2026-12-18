package vn.namapp.hairstyle.vision

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Matrix
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.util.Size
import android.widget.ImageView
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.ImageProxy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.lifecycle.LifecycleOwner
import com.google.mediapipe.tasks.vision.core.RunningMode
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.Promise
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.io.File
import java.util.concurrent.Executor
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * Camera trực tiếp đổi màu tóc. Không dùng khung xem trước của CameraX: lấy khung phân tích (~640×480), tách tóc,
 * đổi màu rồi hiện lên ImageView, nên hình và mặt nạ luôn khớp nhau. Chưa chọn màu thì chỉ hiện hình, không tách tóc.
 */
@SuppressLint("ViewConstructor")
class HairCameraView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onReady by EventDispatcher()
  private val onCameraError by EventDispatcher()

  private val main = Handler(Looper.getMainLooper())
  private val mainExecutor = Executor { main.post(it) }
  private val image = ImageView(context).apply {
    scaleType = ImageView.ScaleType.CENTER_CROP
    setBackgroundColor(Color.BLACK)
  }
  private var worker: ExecutorService? = null
  private var provider: ProcessCameraProvider? = null
  private var capture: ImageCapture? = null
  private var segmenter: Segmenter? = null
  private var lastTs = 0L
  private var hairLum = 0.15f
  private var shown: Bitmap? = null

  @Volatile var color: Int? = null
  @Volatile var strength = 0.8f
  private var facing = "front"
  private var active = true

  init {
    setBackgroundColor(Color.BLACK)
    addView(image)
  }

  // React Native không tự xếp chỗ cho view con của view native: tự đặt ImageView phủ kín.
  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    val w = r - l
    val h = b - t
    image.measure(MeasureSpec.makeMeasureSpec(w, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(h, MeasureSpec.EXACTLY))
    image.layout(0, 0, w, h)
  }

  fun setFacing(f: String) {
    if (f == facing) return
    facing = f
    if (provider != null) bind()
  }

  fun setActive(a: Boolean) {
    if (a == active) return
    active = a
    if (a) start() else stop()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    if (active) start()
  }

  override fun onDetachedFromWindow() {
    stop()
    super.onDetachedFromWindow()
  }

  private fun start() {
    if (provider != null) return
    if (worker == null) worker = Executors.newSingleThreadExecutor()
    val future = ProcessCameraProvider.getInstance(context)
    future.addListener({
      try {
        provider = future.get()
        bind()
      } catch (t: Throwable) {
        fail("CAMERA_UNAVAILABLE", t)
      }
    }, mainExecutor)
  }

  private fun bind() {
    val p = provider ?: return
    val owner = appContext.currentActivity as? LifecycleOwner
    if (owner == null) {
      fail("NO_ACTIVITY", null)
      return
    }
    val selector = if (facing == "back") CameraSelector.DEFAULT_BACK_CAMERA else CameraSelector.DEFAULT_FRONT_CAMERA
    val res = ResolutionSelector.Builder()
      .setResolutionStrategy(ResolutionStrategy(Size(640, 480), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER))
      .build()
    val analysis = ImageAnalysis.Builder()
      .setResolutionSelector(res)
      .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
      .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
      .build()
    analysis.setAnalyzer(requireNotNull(worker), ::onFrame)
    val cap = ImageCapture.Builder().setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY).build()
    try {
      p.unbindAll()
      p.bindToLifecycle(owner, selector, analysis, cap)
      capture = cap
      onReady(mapOf("facing" to facing))
    } catch (t: Throwable) {
      fail("CAMERA_BIND_FAILED", t)
    }
  }

  fun stop() {
    try {
      provider?.unbindAll()
    } catch (_: Throwable) {
    }
    provider = null
    capture = null
    worker?.execute {
      segmenter?.close()
      segmenter = null
    }
    worker?.shutdown()
    worker = null
  }

  private fun fail(code: String, t: Throwable?) {
    Log.w("HairVision", code, t)
    onCameraError(mapOf("code" to code, "message" to (t?.message ?: code)))
  }

  private fun onFrame(proxy: ImageProxy) {
    try {
      val raw = proxy.toBitmap()
      val m = Matrix()
      m.postRotate(proxy.imageInfo.rotationDegrees.toFloat())
      if (facing != "back") m.postScale(-1f, 1f)
      val frame = Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, m, true)
      if (frame !== raw) raw.recycle()
      val target = color
      val out = if (target == null) frame else recolor(frame, target)
      main.post {
        if (!active) {
          out.recycle()
          return@post
        }
        image.setImageBitmap(out)
        shown?.let { if (it !== out) it.recycle() }
        shown = out
      }
    } catch (t: Throwable) {
      Log.w("HairVision", "frame", t)
    } finally {
      proxy.close()
    }
  }

  private fun recolor(src: Bitmap, target: Int): Bitmap {
    val frame = if (src.isMutable) src else src.copy(Bitmap.Config.ARGB_8888, true).also { src.recycle() }
    val seg = segmenter ?: Segmenter(context, RunningMode.VIDEO).also { segmenter = it }
    var ts = SystemClock.uptimeMillis()
    if (ts <= lastTs) ts = lastTs + 1
    lastTs = ts
    val w = frame.width
    val h = frame.height
    val mask = seg.segmentFrame(frame, ts)
    val data = if (mask.width == w && mask.height == h) mask.data else FloatArray(w * h) { i ->
      val y = i / w
      val x = i % w
      mask.data[minOf(mask.height - 1, y * mask.height / h) * mask.width + minOf(mask.width - 1, x * mask.width / w)]
    }
    val px = IntArray(w * h)
    frame.getPixels(px, 0, w, 0, 0, w, h)
    // Độ sáng tóc gốc đo liên tục, làm mượt để màu không nhấp nháy.
    var sum = 0f
    var n = 0
    for (i in px.indices step 4) {
      if (data[i] < 0.6f) continue
      val c = px[i]
      sum += (0.299f * ((c shr 16) and 0xff) + 0.587f * ((c shr 8) and 0xff) + 0.114f * (c and 0xff)) / 255f
      n++
    }
    if (n > 50) hairLum = hairLum * 0.8f + (sum / n) * 0.2f
    Recolor.apply(px, data, target, strength, hairLum)
    frame.setPixels(px, 0, w, 0, 0, w, h)
    return frame
  }

  fun takePhoto(promise: Promise) {
    main.post {
      val cap = capture
      if (cap == null) {
        promise.reject("CAMERA_NOT_READY", "Camera chưa sẵn sàng", null)
        return@post
      }
      val file = File(Images.dir(context, "hair"), "shot-${System.currentTimeMillis()}.jpg")
      val meta = ImageCapture.Metadata().apply { isReversedHorizontal = facing != "back" }
      val opts = ImageCapture.OutputFileOptions.Builder(file).setMetadata(meta).build()
      cap.takePicture(opts, mainExecutor, object : ImageCapture.OnImageSavedCallback {
        override fun onImageSaved(output: ImageCapture.OutputFileResults) {
          promise.resolve(Uri.fromFile(file).toString())
        }

        override fun onError(exception: ImageCaptureException) {
          promise.reject("CAPTURE_FAILED", exception.message ?: "Không chụp được", exception)
        }
      })
    }
  }
}
