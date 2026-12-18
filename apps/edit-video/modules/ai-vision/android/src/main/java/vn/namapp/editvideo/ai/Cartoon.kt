package vn.namapp.editvideo.ai

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min

/**
 * Biến ảnh thành tranh, chạy CPU, không cần mô hình:
 * - 'toon': làm mịn giữ cạnh (2 lượt lọc song phương 5×5), giảm số màu, viền tối theo Sobel;
 * - 'comic': như toon nhưng ít màu hơn, tương phản cao, viền dày;
 * - 'sketch': phác chì (độ sáng chia cho bản âm bản đã làm mờ: "color dodge") + nét viền nhẹ, giấy hơi ngà.
 * Video hoạt hình dùng hiệu ứng 'toon' của bộ máy video, không dùng hàm này.
 */
object Cartoon {
  private const val MAX_SIDE = 1280

  fun run(context: Context, uri: String, style: String): Map<String, Any?> {
    val full = Images.load(context, uri, MAX_SIDE)
    val w = full.width
    val h = full.height
    val px = IntArray(w * h)
    full.getPixels(px, 0, w, 0, 0, w, h)
    full.recycle()

    val out = when (style) {
      "sketch" -> sketch(px, w, h)
      "comic" -> toon(px, w, h, levels = 4, contrast = 1.25f, sat = 1.35f, edgeLo = 45f, edgeHi = 120f, thick = true)
      else -> toon(px, w, h, levels = 7, contrast = 1.05f, sat = 1.2f, edgeLo = 70f, edgeHi = 160f, thick = false)
    }
    val bmp = Bitmap.createBitmap(out, w, h, Bitmap.Config.ARGB_8888)
    val res = Images.saveJpeg(bmp, Images.newFile(context, "cartoon", "jpg"), 92)
    bmp.recycle()
    return mapOf("uri" to res, "width" to w, "height" to h)
  }

  private fun toon(
    src: IntArray,
    w: Int,
    h: Int,
    levels: Int,
    contrast: Float,
    sat: Float,
    edgeLo: Float,
    edgeHi: Float,
    thick: Boolean,
  ): IntArray {
    var img = bilateral(src, w, h)
    img = bilateral(img, w, h)
    val edges = sobel(img, w, h)
    val e = if (thick) dilate(edges, w, h) else edges
    val step = 255f / (levels - 1)
    val out = IntArray(img.size)
    for (i in img.indices) {
      val c = img[i]
      var r = ((c shr 16) and 0xff).toFloat()
      var g = ((c shr 8) and 0xff).toFloat()
      var b = (c and 0xff).toFloat()
      // Tăng bão hoà quanh độ sáng, rồi tương phản quanh 128.
      val l = 0.299f * r + 0.587f * g + 0.114f * b
      r = (l + (r - l) * sat - 128f) * contrast + 128f
      g = (l + (g - l) * sat - 128f) * contrast + 128f
      b = (l + (b - l) * sat - 128f) * contrast + 128f
      r = Math.round(r.coerceIn(0f, 255f) / step) * step
      g = Math.round(g.coerceIn(0f, 255f) / step) * step
      b = Math.round(b.coerceIn(0f, 255f) / step) * step
      val t = ((e[i] - edgeLo) / (edgeHi - edgeLo)).coerceIn(0f, 1f)
      val k = 1f - 0.88f * t
      out[i] = Color.rgb(Images.clamp255(r * k), Images.clamp255(g * k), Images.clamp255(b * k))
    }
    return out
  }

  private fun sketch(src: IntArray, w: Int, h: Int): IntArray {
    val smooth = bilateral(src, w, h)
    val gray = FloatArray(smooth.size) { Images.lum(smooth[it]).toFloat() }
    val inv = FloatArray(gray.size) { 255f - gray[it] }
    val blur = Images.blurChannel(inv, w, h, max(2, max(w, h) / 140))
    val edges = sobel(smooth, w, h)
    val out = IntArray(src.size)
    for (i in out.indices) {
      val dodge = min(255f, gray[i] * 255f / max(1f, 255f - blur[i]))
      val t = ((edges[i] - 60f) / 140f).coerceIn(0f, 1f)
      val v = dodge * (1f - 0.55f * t)
      // Giấy ngà nhẹ.
      out[i] = Color.rgb(Images.clamp255(v), Images.clamp255(v * 0.985f), Images.clamp255(v * 0.95f))
    }
    return out
  }

  /** Lọc song phương 5×5: trọng số theo khoảng cách và độ khác màu (bảng tra sẵn). */
  private fun bilateral(src: IntArray, w: Int, h: Int): IntArray {
    val r = 2
    val spatial = FloatArray((2 * r + 1) * (2 * r + 1))
    for (dy in -r..r) for (dx in -r..r) spatial[(dy + r) * (2 * r + 1) + dx + r] = exp(-(dx * dx + dy * dy) / 8f)
    val range = FloatArray(766) { exp(-(it * it) / (2f * 60f * 60f)) }
    val out = IntArray(src.size)
    for (y in 0 until h) {
      for (x in 0 until w) {
        val c = src[y * w + x]
        val cr = (c shr 16) and 0xff
        val cg = (c shr 8) and 0xff
        val cb = c and 0xff
        var sr = 0f
        var sg = 0f
        var sb = 0f
        var sw = 0f
        for (dy in -r..r) {
          val yy = (y + dy).coerceIn(0, h - 1)
          val row = yy * w
          for (dx in -r..r) {
            val xx = (x + dx).coerceIn(0, w - 1)
            val q = src[row + xx]
            val qr = (q shr 16) and 0xff
            val qg = (q shr 8) and 0xff
            val qb = q and 0xff
            val diff = abs(qr - cr) + abs(qg - cg) + abs(qb - cb)
            val wt = spatial[(dy + r) * (2 * r + 1) + dx + r] * range[diff]
            sr += qr * wt
            sg += qg * wt
            sb += qb * wt
            sw += wt
          }
        }
        out[y * w + x] = Color.rgb(Images.clamp255(sr / sw), Images.clamp255(sg / sw), Images.clamp255(sb / sw))
      }
    }
    return out
  }

  /** Độ lớn gradient Sobel trên độ sáng (|gx| + |gy|). */
  private fun sobel(src: IntArray, w: Int, h: Int): FloatArray {
    val l = IntArray(src.size) { Images.lum(src[it]) }
    val out = FloatArray(src.size)
    for (y in 1 until h - 1) {
      for (x in 1 until w - 1) {
        val i = y * w + x
        val gx = -l[i - w - 1] - 2 * l[i - 1] - l[i + w - 1] + l[i - w + 1] + 2 * l[i + 1] + l[i + w + 1]
        val gy = -l[i - w - 1] - 2 * l[i - w] - l[i - w + 1] + l[i + w - 1] + 2 * l[i + w] + l[i + w + 1]
        out[i] = (abs(gx) + abs(gy)).toFloat()
      }
    }
    return out
  }

  /** Nét dày hơn: lấy giá trị lớn nhất trong ô 3×3. */
  private fun dilate(src: FloatArray, w: Int, h: Int): FloatArray {
    val out = src.copyOf()
    for (y in 1 until h - 1) {
      for (x in 1 until w - 1) {
        var m = 0f
        for (dy in -1..1) for (dx in -1..1) m = max(m, src[(y + dy) * w + x + dx])
        out[y * w + x] = m
      }
    }
    return out
  }
}
