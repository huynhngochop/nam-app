package vn.namapp.editvideo.ai

import android.graphics.Bitmap
import android.graphics.PointF
import android.graphics.RectF
import com.google.android.gms.tasks.Task
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.common.MlKitException
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.face.Face
import com.google.mlkit.vision.face.FaceContour
import com.google.mlkit.vision.face.FaceDetection
import com.google.mlkit.vision.face.FaceDetector
import com.google.mlkit.vision.face.FaceDetectorOptions
import java.util.concurrent.ExecutionException
import java.util.concurrent.TimeUnit
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** Một khuôn mặt: khung, góc đầu, các đường viền (toạ độ điểm ảnh của ảnh đã nạp). */
class FaceData(
  val box: RectF,
  val yaw: Float,
  val roll: Float,
  val pitch: Float,
  val contours: Map<String, FloatArray>,
) {
  fun toMap(): Map<String, Any?> = mapOf(
    "box" to listOf(box.left.toDouble(), box.top.toDouble(), box.width().toDouble(), box.height().toDouble()),
    "yaw" to yaw.toDouble(),
    "roll" to roll.toDouble(),
    "pitch" to pitch.toDouble(),
    "contours" to contours.mapValues { (_, v) -> v.map { it.toDouble() } },
  )
}

/**
 * Tìm mặt bằng ML Kit (bản qua Google Play services). Hai bộ dò dùng chung một mô hình:
 * - bộ dò nhanh tìm mọi khuôn mặt;
 * - bộ dò đường viền (CONTOUR_MODE_ALL, chỉ trả viền cho mặt nổi bật nhất) chạy lại trên vùng cắt quanh từng mặt,
 *   phóng to khi mặt nhỏ, để mặt nào cũng có đủ điểm mốc.
 */
class Faces {
  val boxDetector: FaceDetector = FaceDetection.getClient(
    FaceDetectorOptions.Builder()
      .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_ACCURATE)
      .setMinFaceSize(0.05f)
      .build(),
  )

  private val contourDetector: FaceDetector = FaceDetection.getClient(
    FaceDetectorOptions.Builder()
      .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_ACCURATE)
      .setContourMode(FaceDetectorOptions.CONTOUR_MODE_ALL)
      .setMinFaceSize(0.2f)
      .build(),
  )

  fun close() {
    try {
      boxDetector.close()
      contourDetector.close()
    } catch (_: Throwable) {
      // đóng là việc phụ
    }
  }

  /** Mọi khuôn mặt (tối đa 6), xếp từ trái sang phải. */
  fun detect(bmp: Bitmap): List<FaceData> {
    val found = await(boxDetector.process(InputImage.fromBitmap(bmp, 0)))
      .sortedBy { it.boundingBox.left }
      .take(MAX_FACES)
    return found.map { withContours(bmp, it) }
  }

  private fun withContours(bmp: Bitmap, f: Face): FaceData {
    val b = f.boundingBox
    val mx = b.width() * 0.5f
    val my = b.height() * 0.6f
    val left = max(0, (b.left - mx).roundToInt())
    val top = max(0, (b.top - my).roundToInt())
    val right = min(bmp.width, (b.right + mx).roundToInt())
    val bottom = min(bmp.height, (b.bottom + my * 0.7f).roundToInt())
    val box = RectF(
      max(0f, b.left.toFloat()),
      max(0f, b.top.toFloat()),
      min(bmp.width.toFloat(), b.right.toFloat()),
      min(bmp.height.toFloat(), b.bottom.toFloat()),
    )
    val empty = FaceData(box, f.headEulerAngleY, f.headEulerAngleZ, f.headEulerAngleX, emptyMap())
    if (right - left < 16 || bottom - top < 16) return empty
    // Viền mặt cần mặt khoảng 200 px trở lên: phóng vùng cắt khi mặt nhỏ.
    val scale = (TARGET_FACE_PX / max(1, b.width()).toFloat()).coerceIn(1f, 4f)
    val crop = Bitmap.createBitmap(bmp, left, top, right - left, bottom - top)
    val input = if (scale > 1.05f) {
      Bitmap.createScaledBitmap(crop, ((right - left) * scale).roundToInt(), ((bottom - top) * scale).roundToInt(), true)
    } else {
      crop
    }
    val k = (right - left).toFloat() / input.width
    try {
      val faces = await(contourDetector.process(InputImage.fromBitmap(input, 0)))
      val best = faces.maxByOrNull { it.boundingBox.width() * it.boundingBox.height() } ?: return empty
      val contours = HashMap<String, FloatArray>()
      for ((name, type) in CONTOURS) {
        val pts: List<PointF> = best.getContour(type)?.points ?: continue
        if (pts.isEmpty()) continue
        val arr = FloatArray(pts.size * 2)
        pts.forEachIndexed { i, p ->
          arr[i * 2] = left + p.x * k
          arr[i * 2 + 1] = top + p.y * k
        }
        contours[name] = arr
      }
      return FaceData(box, f.headEulerAngleY, f.headEulerAngleZ, f.headEulerAngleX, contours)
    } finally {
      if (input !== crop) input.recycle()
      if (crop !== bmp) crop.recycle()
    }
  }

  companion object {
    private const val MAX_FACES = 6
    private const val TARGET_FACE_PX = 260f

    val CONTOURS: List<Pair<String, Int>> = listOf(
      "face" to FaceContour.FACE,
      "leftEyebrowTop" to FaceContour.LEFT_EYEBROW_TOP,
      "leftEyebrowBottom" to FaceContour.LEFT_EYEBROW_BOTTOM,
      "rightEyebrowTop" to FaceContour.RIGHT_EYEBROW_TOP,
      "rightEyebrowBottom" to FaceContour.RIGHT_EYEBROW_BOTTOM,
      "leftEye" to FaceContour.LEFT_EYE,
      "rightEye" to FaceContour.RIGHT_EYE,
      "upperLipTop" to FaceContour.UPPER_LIP_TOP,
      "upperLipBottom" to FaceContour.UPPER_LIP_BOTTOM,
      "lowerLipTop" to FaceContour.LOWER_LIP_TOP,
      "lowerLipBottom" to FaceContour.LOWER_LIP_BOTTOM,
      "noseBridge" to FaceContour.NOSE_BRIDGE,
      "noseBottom" to FaceContour.NOSE_BOTTOM,
    )

    /**
     * Chờ một tác vụ ML Kit trên luồng nền. Mô hình chưa tải xong (MlKitException.UNAVAILABLE) thành MODEL_NOT_READY.
     */
    fun <T> await(task: Task<T>, seconds: Long = 40): T = try {
      Tasks.await(task, seconds, TimeUnit.SECONDS)
    } catch (e: ExecutionException) {
      val cause = e.cause ?: e
      if (cause is MlKitException && cause.errorCode == MlKitException.UNAVAILABLE) {
        throw AiFailure("MODEL_NOT_READY", "Bộ nhận diện chưa tải xong", cause)
      }
      throw cause
    }
  }
}
