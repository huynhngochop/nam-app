package vn.namapp.hairstyle.vision

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.PointF
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.common.MlKitException
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.face.Face
import com.google.mlkit.vision.face.FaceContour
import com.google.mlkit.vision.face.FaceDetection
import com.google.mlkit.vision.face.FaceDetector
import com.google.mlkit.vision.face.FaceDetectorOptions
import com.google.mlkit.vision.face.FaceLandmark
import java.io.File
import java.util.concurrent.TimeUnit
import kotlin.math.hypot
import kotlin.math.roundToInt

/**
 * Phân tích một ảnh chân dung: tìm mặt (ML Kit), tách tóc (MediaPipe), đo màu tóc, lấy mẫu da ở hai má.
 * Trả về số liệu thô; phân loại dáng mặt và màu da làm ở TS (src/lib/face.ts, skin.ts) để kiểm thử được.
 */
class Analyzer(private val context: Context) {
  private val segmenter = Segmenter(context, com.google.mediapipe.tasks.vision.core.RunningMode.IMAGE)
  private var detector: FaceDetector? = null

  private fun faces(): FaceDetector = detector ?: FaceDetection.getClient(
    FaceDetectorOptions.Builder()
      .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_ACCURATE)
      .setContourMode(FaceDetectorOptions.CONTOUR_MODE_ALL)
      .setLandmarkMode(FaceDetectorOptions.LANDMARK_MODE_ALL)
      .setMinFaceSize(0.2f)
      .build(),
  ).also { detector = it }

  fun close() {
    detector?.close()
    detector = null
    segmenter.close()
  }

  fun analyze(uri: String, maxSide: Int): Map<String, Any?> {
    val dir = Images.dir(context, "hair")
    Images.prune(dir, 3L * 24 * 3600 * 1000)
    val bmp = Images.load(context, uri, maxSide)
    val w = bmp.width
    val h = bmp.height
    val stamp = System.currentTimeMillis()
    val photo = Images.saveJpeg(bmp, File(dir, "photo-$stamp.jpg"), 92)

    val detected = try {
      Tasks.await(faces().process(InputImage.fromBitmap(bmp, 0)), 20, TimeUnit.SECONDS)
    } catch (t: Throwable) {
      val cause = t.cause ?: t
      if (cause is MlKitException && cause.errorCode == MlKitException.UNAVAILABLE) {
        bmp.recycle()
        throw IllegalStateException("FACE_MODEL_DOWNLOADING")
      }
      throw t
    }
    val face = detected.maxByOrNull { it.boundingBox.width() * it.boundingBox.height() }

    val mask = segmenter.segment(bmp)
    val maskData = if (mask.width == w && mask.height == h) mask.data else scale(mask, w, h)
    val maskUri = Images.saveMask(maskData, w, h, File(dir, "mask-$stamp.png"))

    val px = IntArray(w * h)
    bmp.getPixels(px, 0, w, 0, 0, w, h)
    bmp.recycle()

    val hair = hairStats(px, maskData)
    val out = mutableMapOf<String, Any?>(
      "photo" to photo,
      "mask" to maskUri,
      "width" to w,
      "height" to h,
      "faces" to detected.size,
      "hair" to hair,
      "imageMean" to imageMean(px),
      "face" to null,
      "skin" to emptyList<Int>(),
      "hairlineY" to null,
    )
    if (face != null) {
      out["face"] = faceMap(face)
      out["skin"] = skinSamples(px, maskData, w, h, face)
      out["hairlineY"] = hairline(maskData, w, h, face)
    }
    return out
  }

  private fun scale(m: HairMask, w: Int, h: Int): FloatArray {
    val out = FloatArray(w * h)
    for (y in 0 until h) {
      val sy = minOf(m.height - 1, y * m.height / h)
      for (x in 0 until w) {
        val sx = minOf(m.width - 1, x * m.width / w)
        out[y * w + x] = m.data[sy * m.width + sx]
      }
    }
    return out
  }

  private fun faceMap(f: Face): Map<String, Any?> {
    val box = f.boundingBox
    val contour = f.getContour(FaceContour.FACE)?.points.orEmpty().flatMap { listOf(it.x.toDouble(), it.y.toDouble()) }
    fun lm(type: Int): List<Double>? = f.getLandmark(type)?.position?.let { listOf(it.x.toDouble(), it.y.toDouble()) }
    return mapOf(
      "box" to listOf(box.left, box.top, box.width(), box.height()),
      "yaw" to f.headEulerAngleY.toDouble(),
      "roll" to f.headEulerAngleZ.toDouble(),
      "pitch" to f.headEulerAngleX.toDouble(),
      "contour" to contour,
      "leftEye" to lm(FaceLandmark.LEFT_EYE),
      "rightEye" to lm(FaceLandmark.RIGHT_EYE),
      "nose" to lm(FaceLandmark.NOSE_BASE),
      "leftCheek" to lm(FaceLandmark.LEFT_CHEEK),
      "rightCheek" to lm(FaceLandmark.RIGHT_CHEEK),
    )
  }

  /** Màu và độ sáng trung bình của tóc (điểm có mặt nạ > 0,6), và tỉ lệ diện tích tóc. */
  private fun hairStats(px: IntArray, mask: FloatArray): Map<String, Any?> {
    var n = 0
    var r = 0L
    var g = 0L
    var b = 0L
    var lum = 0.0
    for (i in px.indices step 2) {
      if (mask[i] < 0.6f) continue
      val c = px[i]
      val cr = (c shr 16) and 0xff
      val cg = (c shr 8) and 0xff
      val cb = c and 0xff
      r += cr; g += cg; b += cb
      lum += (0.299 * cr + 0.587 * cg + 0.114 * cb) / 255.0
      n++
    }
    if (n == 0) return mapOf("lum" to null, "rgb" to null, "area" to 0.0)
    return mapOf(
      "lum" to lum / n,
      "rgb" to listOf(r / n, g / n, b / n).map { it.toInt() },
      "area" to n * 2.0 / px.size,
    )
  }

  private fun imageMean(px: IntArray): List<Int> {
    var r = 0L
    var g = 0L
    var b = 0L
    var n = 0
    for (i in px.indices step 7) {
      val c = px[i]
      r += (c shr 16) and 0xff; g += (c shr 8) and 0xff; b += c and 0xff; n++
    }
    return listOf((r / n).toInt(), (g / n).toInt(), (b / n).toInt())
  }

  /** Mẫu da: hai mảng tròn ở má (dưới mắt, cạnh mũi), bỏ điểm có tóc. Mảng phẳng r,g,b,... */
  private fun skinSamples(px: IntArray, mask: FloatArray, w: Int, h: Int, f: Face): List<Int> {
    val le = f.getLandmark(FaceLandmark.LEFT_EYE)?.position
    val re = f.getLandmark(FaceLandmark.RIGHT_EYE)?.position
    val nose = f.getLandmark(FaceLandmark.NOSE_BASE)?.position
    val box = f.boundingBox
    val eyeDist = if (le != null && re != null) hypot(le.x - re.x, le.y - re.y) else box.width() * 0.4f
    val centers = mutableListOf<PointF>()
    f.getLandmark(FaceLandmark.LEFT_CHEEK)?.position?.let(centers::add)
    f.getLandmark(FaceLandmark.RIGHT_CHEEK)?.position?.let(centers::add)
    if (centers.isEmpty() && le != null && re != null && nose != null) {
      centers += PointF((le.x + nose.x) / 2, (le.y + nose.y) / 2 + eyeDist * 0.1f)
      centers += PointF((re.x + nose.x) / 2, (re.y + nose.y) / 2 + eyeDist * 0.1f)
    }
    val radius = maxOf(3f, eyeDist * 0.16f)
    val step = maxOf(1, (radius / 8).roundToInt())
    val out = ArrayList<Int>(1200)
    for (c in centers) {
      val r = radius.roundToInt()
      var dy = -r
      while (dy <= r) {
        var dx = -r
        while (dx <= r) {
          if (dx * dx + dy * dy <= r * r) {
            val x = (c.x + dx).roundToInt()
            val y = (c.y + dy).roundToInt()
            if (x in 0 until w && y in 0 until h && mask[y * w + x] < 0.2f) {
              val p = px[y * w + x]
              out += (p shr 16) and 0xff
              out += (p shr 8) and 0xff
              out += p and 0xff
            }
          }
          dx += step
        }
        dy += step
      }
    }
    return out
  }

  /** Chân tóc: đi từ giữa hai mắt lên trên tới điểm đầu tiên là tóc. Không thấy (trán trống, đầu trọc) thì null. */
  private fun hairline(mask: FloatArray, w: Int, h: Int, f: Face): Double? {
    val le = f.getLandmark(FaceLandmark.LEFT_EYE)?.position ?: return null
    val re = f.getLandmark(FaceLandmark.RIGHT_EYE)?.position ?: return null
    val box = f.boundingBox
    val x0 = ((le.x + re.x) / 2).roundToInt().coerceIn(0, w - 1)
    val yStart = ((le.y + re.y) / 2).roundToInt().coerceIn(0, h - 1)
    val yStop = maxOf(0, (box.top - box.height() * 0.6f).roundToInt())
    val half = maxOf(1, (hypot(le.x - re.x, le.y - re.y) * 0.15f).roundToInt())
    var y = yStart
    while (y >= yStop) {
      var hits = 0
      var total = 0
      for (x in maxOf(0, x0 - half)..minOf(w - 1, x0 + half)) {
        total++
        if (mask[y * w + x] > 0.5f) hits++
      }
      if (hits * 2 > total) return y.toDouble()
      y--
    }
    return null
  }

  private var template: Map<String, Any?>? = null

  /**
   * Viền mặt và hai mắt của đầu mẫu (assets/template_head.jpg, cùng khung với mọi ảnh tóc mặt trước), đo bằng chính
   * ML Kit như ảnh người dùng, để hai bên theo cùng một quy ước. Đo một lần rồi nhớ. Không thấy mặt thì trả null (TS
   * dùng số đo sẵn trong FRONT_META).
   */
  @Synchronized
  fun templateFace(): Map<String, Any?>? {
    template?.let { return it }
    val bmp = context.assets.open("template_head.jpg").use { BitmapFactory.decodeStream(it) } ?: return null
    val found = try {
      Tasks.await(faces().process(InputImage.fromBitmap(bmp, 0)), 20, TimeUnit.SECONDS)
    } catch (_: Throwable) {
      null
    }
    val w = bmp.width
    val h = bmp.height
    bmp.recycle()
    val face = found?.maxByOrNull { it.boundingBox.width() * it.boundingBox.height() } ?: return null
    val out = faceMap(face) + mapOf("width" to w, "height" to h)
    template = out
    return out
  }

  /**
   * Cắt vùng đầu cho chế độ AI (không gửi cả ảnh, không EXIF). tall = false: vuông 1:1, cạnh dài tối đa 1024.
   * tall = true (kiểu tóc vừa và dài): khung dọc 3:4 (768×1024), giữ đầu ở cùng chỗ và kéo dài xuống vai,
   * để AI có chỗ vẽ tóc dài thay vì bị cắt cụt ở mép dưới.
   */
  fun cropForAi(uri: String, box: List<Double>?, tall: Boolean): Map<String, Any?> {
    val bmp = Images.load(context, uri, 2048)
    val w = bmp.width
    val h = bmp.height
    val (cx, cy, side) = if (box != null && box.size == 4) {
      val bw = box[2]
      val bh = box[3]
      Triple(box[0] + bw / 2, box[1] + bh * 0.35, maxOf(bw, bh) * 2.4)
    } else {
      Triple(w / 2.0, h / 2.0, minOf(w, h).toDouble())
    }
    val ratio = if (tall) 4.0 / 3.0 else 1.0 // cao / rộng
    // Thu cả khung (giữ tỉ lệ) cho vừa ảnh.
    val k = minOf(1.0, w / side, h / (side * ratio))
    val cw = (side * k).roundToInt().coerceIn(1, w)
    val ch = (side * k * ratio).roundToInt().coerceIn(1, h)
    val left = (cx - cw / 2.0).roundToInt().coerceIn(0, w - cw)
    // Mép trên đặt như khung vuông (đầu không xê dịch), phần thêm nằm dưới cằm.
    val top = (cy - cw / 2.0).roundToInt().coerceIn(0, h - ch)
    val crop = Bitmap.createBitmap(bmp, left, top, cw, ch)
    val scale = minOf(1.0, 1024.0 / maxOf(cw, ch))
    val outBmp = if (scale < 1.0) {
      Bitmap.createScaledBitmap(crop, (cw * scale).roundToInt().coerceAtLeast(1), (ch * scale).roundToInt().coerceAtLeast(1), true)
    } else {
      crop
    }
    val file = File(Images.dir(context, "hair"), "ai-${System.currentTimeMillis()}.jpg")
    val res = Images.saveJpeg(outBmp, file, 88)
    val outW = outBmp.width
    val outH = outBmp.height
    if (outBmp !== crop) outBmp.recycle()
    if (crop !== bmp) crop.recycle()
    bmp.recycle()
    return mapOf("uri" to res, "left" to left, "top" to top, "size" to cw, "width" to outW, "height" to outH)
  }
}
