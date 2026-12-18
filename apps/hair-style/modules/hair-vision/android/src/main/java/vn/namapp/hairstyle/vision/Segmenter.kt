package vn.namapp.hairstyle.vision

import android.content.Context
import android.graphics.Bitmap
import android.util.Log
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.framework.image.ByteBufferExtractor
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.core.Delegate
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.imagesegmenter.ImageSegmenter
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** Mặt nạ tóc: mỗi điểm ảnh một số 0..1, cùng cỡ ảnh vào. */
class HairMask(val width: Int, val height: Int, val data: FloatArray)

/**
 * Tách tóc bằng MediaPipe (mô hình hair_segmenter trong assets). Tạo lười: chỉ nạp khi cần lần đầu.
 * Thử GPU trước, máy không hỗ trợ thì về CPU.
 */
class Segmenter(private val context: Context, private val mode: RunningMode) {
  private var seg: ImageSegmenter? = null

  @Synchronized
  private fun get(): ImageSegmenter {
    seg?.let { return it }
    val made = try {
      create(Delegate.GPU)
    } catch (t: Throwable) {
      Log.w(TAG, "GPU không dùng được, chuyển CPU", t)
      create(Delegate.CPU)
    }
    seg = made
    return made
  }

  private fun create(delegate: Delegate): ImageSegmenter {
    val base = BaseOptions.builder().setModelAssetBuffer(model(context)).setDelegate(delegate).build()
    val opts = ImageSegmenter.ImageSegmenterOptions.builder()
      .setBaseOptions(base)
      .setRunningMode(mode)
      .setOutputConfidenceMasks(true)
      .setOutputCategoryMask(false)
      .build()
    return ImageSegmenter.createFromOptions(context, opts)
  }

  /** Ảnh tĩnh (chế độ IMAGE). */
  fun segment(bmp: Bitmap): HairMask = read(get().segment(BitmapImageBuilder(bmp).build()))

  /** Khung hình camera (chế độ VIDEO), dấu thời gian tăng dần. */
  fun segmentFrame(bmp: Bitmap, timestampMs: Long): HairMask =
    read(get().segmentForVideo(BitmapImageBuilder(bmp).build(), timestampMs))

  private fun read(result: com.google.mediapipe.tasks.vision.imagesegmenter.ImageSegmenterResult): HairMask {
    val masks = result.confidenceMasks().orElse(null)
    require(!masks.isNullOrEmpty()) { "Không tách được tóc" }
    // Mô hình có 2 lớp: nền, tóc. Lớp tóc là lớp cuối.
    val img = masks.last()
    val buf = ByteBufferExtractor.extract(img).order(ByteOrder.nativeOrder())
    val fb = buf.asFloatBuffer()
    val out = FloatArray(img.width * img.height)
    fb.get(out, 0, minOf(out.size, fb.remaining()))
    return HairMask(img.width, img.height, out)
  }

  @Synchronized
  fun close() {
    seg?.close()
    seg = null
  }

  companion object {
    private const val TAG = "HairVision"
    private var cached: ByteBuffer? = null

    @Synchronized
    fun model(context: Context): ByteBuffer {
      cached?.let { return it.duplicate() }
      val bytes = context.assets.open("hair_segmenter.tflite").use { it.readBytes() }
      val buf = ByteBuffer.allocateDirect(bytes.size).order(ByteOrder.nativeOrder())
      buf.put(bytes)
      buf.rewind()
      cached = buf
      return buf.duplicate()
    }
  }
}
