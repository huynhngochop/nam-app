package vn.namapp.editvideo.ai

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Tìm mặt không cần mạng: BlazeFace tầm xa (MediaPipe `face_detection_full_range.tflite`, Apache 2.0, 1,08 MB) chạy
 * qua LiteRT gộp trong APK. Dùng khi mô-đun tìm mặt ML Kit của Google Play services chưa tải được (máy mới, không mạng).
 * Ra khung mặt và 6 điểm mốc (mắt phải, mắt trái, chóp mũi, giữa miệng, hai tai) theo toạ độ điểm ảnh, không có
 * đường viền: bên gọi tự dựng viền elip từ khung như khi ML Kit không trả viền.
 *
 * Đầu vào 192×192 RGB [-1, 1], ảnh giữ tỉ lệ và đệm đen ở phải/dưới. Đầu ra 2304 ô neo (lưới 48×48, bước 4):
 * 16 số hồi quy (dx, dy, w, h, rồi 6 cặp x, y lệch so với tâm ô neo, đơn vị điểm ảnh đầu vào) và 1 điểm tin cậy.
 */
class BlazeFace(context: Context) : AutoCloseable {
  /** Một mặt: [box] và [points] (12 số: x, y của 6 điểm mốc) theo điểm ảnh của ảnh vào. */
  class Det(val score: Float, val box: RectF, val points: FloatArray)

  private val runner = Tflite.open(context, MODEL, false, 2)
  private val input = Tflite.floats(SIZE * SIZE * 3)
  private val regressors = Tflite.floats(ANCHORS * 16)
  private val scores = Tflite.floats(ANCHORS)
  private val canvasBmp = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888)
  private val canvas = Canvas(canvasBmp)
  private val paint = Paint(Paint.FILTER_BITMAP_FLAG)
  private val px = IntArray(SIZE * SIZE)
  private val regIndex: Int
  private val scoreIndex: Int

  init {
    // Thứ tự đầu ra theo mô hình: đầu ra có 16 số mỗi ô là hồi quy.
    val first = runner.api.getOutputTensor(0).shape()
    regIndex = if (first.last() == 16) 0 else 1
    scoreIndex = 1 - regIndex
  }

  override fun close() {
    runner.close()
    canvasBmp.recycle()
  }

  /** Tối đa [maxFaces] mặt có điểm tin ≥ [minScore], xếp theo điểm tin giảm dần. */
  fun detect(bmp: Bitmap, maxFaces: Int = 6, minScore: Float = 0.6f): List<Det> {
    val side = max(bmp.width, bmp.height).toFloat()
    val k = SIZE / side
    // Thu nhỏ qua một bậc trung gian (gấp đôi cỡ đích) để đỡ răng cưa khi ảnh lớn gấp nhiều lần 192.
    val mid = if (side > SIZE * 3) {
      Bitmap.createScaledBitmap(
        bmp,
        max(1, (bmp.width * k * 2).roundToInt()),
        max(1, (bmp.height * k * 2).roundToInt()),
        true,
      )
    } else {
      bmp
    }
    canvas.drawColor(Color.BLACK)
    canvas.drawBitmap(mid, null, RectF(0f, 0f, bmp.width * k, bmp.height * k), paint)
    if (mid !== bmp) mid.recycle()
    canvasBmp.getPixels(px, 0, SIZE, 0, 0, SIZE, SIZE)
    input.rewind()
    for (c in px) {
      input.putFloat(((c shr 16) and 0xff) / 127.5f - 1f)
      input.putFloat(((c shr 8) and 0xff) / 127.5f - 1f)
      input.putFloat((c and 0xff) / 127.5f - 1f)
    }
    input.rewind()
    regressors.rewind()
    scores.rewind()
    runner.api.runForMultipleInputsOutputs(arrayOf<Any>(input), mapOf<Int, Any>(regIndex to regressors, scoreIndex to scores))
    regressors.rewind()
    scores.rewind()
    val reg = FloatArray(ANCHORS * 16)
    val cls = FloatArray(ANCHORS)
    regressors.asFloatBuffer().get(reg)
    scores.asFloatBuffer().get(cls)

    val found = ArrayList<Det>()
    for (i in 0 until ANCHORS) {
      val s = sigmoid(cls[i])
      if (s < minScore) continue
      val ax = ((i % GRID) + 0.5f) * STRIDE
      val ay = ((i / GRID) + 0.5f) * STRIDE
      val o = i * 16
      val cx = ax + reg[o]
      val cy = ay + reg[o + 1]
      val w = reg[o + 2]
      val h = reg[o + 3]
      if (w <= 0f || h <= 0f) continue
      val box = RectF((cx - w / 2) / k, (cy - h / 2) / k, (cx + w / 2) / k, (cy + h / 2) / k)
      val pts = FloatArray(12)
      for (p in 0 until 6) {
        pts[p * 2] = (ax + reg[o + 4 + p * 2]) / k
        pts[p * 2 + 1] = (ay + reg[o + 5 + p * 2]) / k
      }
      found.add(Det(s, box, pts))
    }
    found.sortByDescending { it.score }
    val keep = ArrayList<Det>()
    for (d in found) {
      if (keep.size >= maxFaces) break
      if (keep.none { iou(it.box, d.box) > 0.3f }) keep.add(d)
    }
    return keep
  }

  companion object {
    const val MODEL = "face_detection_full_range.tflite"
    private const val SIZE = 192
    private const val STRIDE = 4
    private const val GRID = SIZE / STRIDE
    private const val ANCHORS = GRID * GRID

    /** Chỉ số điểm mốc trong [Det.points] (mắt "phải" là mắt phải của người, nằm bên trái ảnh). */
    const val RIGHT_EYE = 0
    const val LEFT_EYE = 1
    const val NOSE = 2
    const val MOUTH = 3

    private fun sigmoid(x: Float): Float = 1f / (1f + exp(-x.coerceIn(-100f, 100f)))

    private fun iou(a: RectF, b: RectF): Float {
      val iw = max(0f, min(a.right, b.right) - max(a.left, b.left))
      val ih = max(0f, min(a.bottom, b.bottom) - max(a.top, b.top))
      val inter = iw * ih
      val union = a.width() * a.height() + b.width() * b.height() - inter
      return if (union > 0f) inter / union else 0f
    }
  }
}
