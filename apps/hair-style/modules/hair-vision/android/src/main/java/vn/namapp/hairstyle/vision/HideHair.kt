package vn.namapp.hairstyle.vision

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect

/**
 * Xoá tóc gốc trước khi đặt tóc mới: lấp vùng tóc bằng nội suy kim tự tháp ("push-pull") từ phần ảnh xung quanh, làm ở
 * ảnh nhỏ (≤ 480 px) cho nhanh rồi phóng lên, mép mềm, rắc hạt cho giống ảnh chụp.
 *
 * Biết viền mặt thì lấp hai nguồn riêng: trong đầu (trán, đỉnh đầu) chỉ lấy màu da mặt, để chỗ tóc cũ thành da trán
 * liền màu; ngoài đầu chỉ lấy màu nền, để màu da không loang ra nền thành vệt.
 */
object HideHair {
  private const val WORK = 480

  /**
   * Vẽ đè lên [canvas] (cỡ [w]×[h], đang chứa ảnh [src]) phần đã lấp. [oval]: viền mặt x0, y0, x1, y1… theo cỡ ảnh
   * (null: lấp một nguồn như trước). [grain]: độ hạt ảnh. [maskAt] trả mặt nạ tóc ở cỡ ảnh nhỏ.
   */
  fun apply(
    canvas: Canvas,
    src: Bitmap,
    w: Int,
    h: Int,
    oval: FloatArray?,
    grain: Float,
    maskAt: (Int, Int) -> FloatArray,
  ) {
    val s = minOf(1f, WORK.toFloat() / maxOf(w, h))
    val sw = maxOf(1, (w * s).toInt())
    val sh = maxOf(1, (h * s).toInt())
    val small = Bitmap.createScaledBitmap(src, sw, sh, true)
    val px = IntArray(sw * sh)
    small.getPixels(px, 0, sw, 0, 0, sw, sh)
    if (small !== src) small.recycle()
    val mask = maskAt(sw, sh)
    val n = sw * sh

    // Nới vùng tóc 2 điểm để không còn viền tóc sót.
    val hard = FloatArray(n) { if (mask[it] > 0.25f) 1f else 0f }
    val grow = dilate(hard, sw, sh, 2)
    val known = FloatArray(n) { 1f - grow[it] }
    val col = FloatArray(n * 3)
    for (i in 0 until n) {
      val c = px[i]
      col[i * 3] = ((c shr 16) and 0xff).toFloat()
      col[i * 3 + 1] = ((c shr 8) and 0xff).toFloat()
      col[i * 3 + 2] = (c and 0xff).toFloat()
    }
    val small0 = if (oval != null && oval.size >= 16) FloatArray(oval.size) { oval[it] * s } else null
    val filled = if (small0 == null) {
      pushPull(col, known, sw, sh)
    } else {
      val face = raster(small0, sw, sh)
      val faceGrow = dilate(face, sw, sh, 3)
      val head = blur(blur(blur(raster(headPolygon(small0), sw, sh), sw, sh, 1), sw, sh, 1), sw, sh, 1)
      val inside = pushPull(col, FloatArray(n) { known[it] * face[it] }, sw, sh)
      val outside = pushPull(col, FloatArray(n) { known[it] * (1f - faceGrow[it]) }, sw, sh)
      FloatArray(n * 3) { val q = head[it / 3]; inside[it] * q + outside[it] * (1f - q) }
    }

    // Độ phủ: mặt nạ tóc (mềm) gộp vùng đã nới, làm mờ, đẩy lên cho phủ kín lõi.
    val cover = FloatArray(n) { maxOf(mask[it], grow[it] * 0.999f) }
    val k = blur(blur(blur(cover, sw, sh, 2), sw, sh, 2), sw, sh, 2)
    val out = IntArray(n)
    for (i in 0 until n) {
      val a = (k[i] * 1.4f).coerceIn(0f, 1f)
      if (a <= 0.003f) continue
      out[i] = Color.argb(
        (a * 255f + 0.5f).toInt(),
        filled[i * 3].toInt().coerceIn(0, 255),
        filled[i * 3 + 1].toInt().coerceIn(0, 255),
        filled[i * 3 + 2].toInt().coerceIn(0, 255),
      )
    }
    val patch = Bitmap.createBitmap(out, sw, sh, Bitmap.Config.ARGB_8888)
    if (grain < 0.5f) {
      canvas.drawBitmap(patch, Rect(0, 0, sw, sh), Rect(0, 0, w, h), Paint(Paint.FILTER_BITMAP_FLAG))
      patch.recycle()
      return
    }
    // Phóng lên cỡ ảnh rồi rắc hạt (hạt phải theo điểm ảnh thật, không phóng theo ảnh nhỏ).
    val big = Bitmap.createScaledBitmap(patch, w, h, true)
    if (big !== patch) patch.recycle()
    val row = IntArray(w)
    for (y in 0 until h) {
      big.getPixels(row, 0, w, 0, y, w, 1)
      for (x in 0 until w) {
        val c = row[x]
        if ((c ushr 24) == 0) continue
        val g = Grain.at(x, y) * grain
        row[x] = (c and 0xff000000.toInt()) or
          (clamp(((c shr 16) and 0xff) + g) shl 16) or
          (clamp(((c shr 8) and 0xff) + g) shl 8) or
          clamp((c and 0xff) + g)
      }
      big.setPixels(row, 0, w, 0, y, w, 1)
    }
    canvas.drawBitmap(big, 0f, 0f, Paint(Paint.FILTER_BITMAP_FLAG))
    big.recycle()
  }

  private fun clamp(v: Float): Int = (v + 0.5f).toInt().coerceIn(0, 255)

  /** Vùng đầu: viền mặt nới 6% quanh tâm, nửa trên kéo cao thêm 35% chiều cao mặt cho trán và đỉnh đầu. */
  internal fun headPolygon(oval: FloatArray): FloatArray {
    val m = oval.size / 2
    var cx = 0f
    var cy = 0f
    var y0 = Float.MAX_VALUE
    var y1 = -Float.MAX_VALUE
    for (i in 0 until m) {
      cx += oval[i * 2] / m
      cy += oval[i * 2 + 1] / m
      y0 = minOf(y0, oval[i * 2 + 1])
      y1 = maxOf(y1, oval[i * 2 + 1])
    }
    val out = FloatArray(oval.size)
    var dMax = 0f
    for (i in 0 until m) {
      out[i * 2] = cx + (oval[i * 2] - cx) * 1.06f
      out[i * 2 + 1] = cy + (oval[i * 2 + 1] - cy) * 1.06f
      if (out[i * 2 + 1] < cy) dMax = maxOf(dMax, cy - out[i * 2 + 1])
    }
    if (dMax > 0f) {
      for (i in 0 until m) {
        val d = cy - out[i * 2 + 1]
        if (d > 0f) out[i * 2 + 1] -= (y1 - y0) * 0.35f * d / dMax
      }
    }
    return out
  }

  /** Tô đa giác [poly] (x, y…) lên lưới [w]×[h]: 1 trong, 0 ngoài. */
  internal fun raster(poly: FloatArray, w: Int, h: Int): FloatArray {
    val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    val path = Path()
    path.moveTo(poly[0], poly[1])
    var i = 2
    while (i + 1 < poly.size) {
      path.lineTo(poly[i], poly[i + 1])
      i += 2
    }
    path.close()
    Canvas(bmp).drawPath(path, Paint().apply { color = Color.WHITE; style = Paint.Style.FILL })
    val px = IntArray(w * h)
    bmp.getPixels(px, 0, w, 0, 0, w, h)
    bmp.recycle()
    return FloatArray(w * h) { if ((px[it] ushr 24) > 127) 1f else 0f }
  }

  private class Level(val c: FloatArray, val wt: FloatArray, val w: Int, val h: Int)

  /** Lấp chỗ [known] = 0 bằng màu lân cận, từ thô tới mịn. Trả màu RGB cho mọi điểm. */
  fun pushPull(col: FloatArray, known: FloatArray, w0: Int, h0: Int): FloatArray {
    val levels = ArrayList<Level>()
    var c = FloatArray(w0 * h0 * 3) { col[it] * known[it / 3] }
    var wt = known.copyOf()
    var w = w0
    var h = h0
    while (true) {
      levels.add(Level(c, wt, w, h))
      if (minOf(w, h) <= 2) break
      val w2 = (w + 1) / 2
      val h2 = (h + 1) / 2
      val nc = FloatArray(w2 * h2 * 3)
      val nw = FloatArray(w2 * h2)
      for (y in 0 until h2) for (x in 0 until w2) {
        var sw = 0f
        var r = 0f
        var g = 0f
        var b = 0f
        for (dy in 0..1) for (dx in 0..1) {
          val xx = minOf(w - 1, x * 2 + dx)
          val yy = minOf(h - 1, y * 2 + dy)
          val i = yy * w + xx
          sw += wt[i]
          r += c[i * 3]
          g += c[i * 3 + 1]
          b += c[i * 3 + 2]
        }
        val j = y * w2 + x
        val ww = minOf(sw, 1f)
        val inv = if (sw > 1e-6f) ww / sw else 0f
        nw[j] = ww
        nc[j * 3] = r * inv
        nc[j * 3 + 1] = g * inv
        nc[j * 3 + 2] = b * inv
      }
      c = nc
      wt = nw
      w = w2
      h = h2
    }
    val top = levels.last()
    var cur = FloatArray(top.w * top.h * 3) { val q = top.wt[it / 3]; if (q > 1e-6f) top.c[it] / q else 0f }
    var cw = top.w
    var ch = top.h
    for (li in levels.size - 2 downTo 0) {
      val L = levels[li]
      val next = FloatArray(L.w * L.h * 3)
      for (y in 0 until L.h) for (x in 0 until L.w) {
        // Phóng ảnh thô lên (song tuyến) rồi trộn với màu đã biết ở tầng này theo độ tin.
        val fx = ((x + 0.5f) * cw / L.w - 0.5f).coerceIn(0f, (cw - 1).toFloat())
        val fy = ((y + 0.5f) * ch / L.h - 0.5f).coerceIn(0f, (ch - 1).toFloat())
        val x0 = fx.toInt()
        val y0 = fy.toInt()
        val x1 = minOf(cw - 1, x0 + 1)
        val y1 = minOf(ch - 1, y0 + 1)
        val tx = fx - x0
        val ty = fy - y0
        val i = y * L.w + x
        val q = L.wt[i].coerceIn(0f, 1f)
        for (k in 0..2) {
          val up = (cur[(y0 * cw + x0) * 3 + k] * (1 - tx) + cur[(y0 * cw + x1) * 3 + k] * tx) * (1 - ty) +
            (cur[(y1 * cw + x0) * 3 + k] * (1 - tx) + cur[(y1 * cw + x1) * 3 + k] * tx) * ty
          val own = if (L.wt[i] > 1e-6f) L.c[i * 3 + k] / L.wt[i] else 0f
          next[i * 3 + k] = own * q + up * (1 - q)
        }
      }
      cur = next
      cw = L.w
      ch = L.h
    }
    return cur
  }

  private fun dilate(a: FloatArray, w: Int, h: Int, r: Int): FloatArray {
    val t = FloatArray(a.size)
    for (y in 0 until h) for (x in 0 until w) {
      var m = 0f
      for (d in -r..r) m = maxOf(m, a[y * w + (x + d).coerceIn(0, w - 1)])
      t[y * w + x] = m
    }
    val o = FloatArray(a.size)
    for (y in 0 until h) for (x in 0 until w) {
      var m = 0f
      for (d in -r..r) m = maxOf(m, t[(y + d).coerceIn(0, h - 1) * w + x])
      o[y * w + x] = m
    }
    return o
  }

  /** Làm mờ hộp bán kính [r] (ba lần ≈ Gauss). */
  private fun blur(a: FloatArray, w: Int, h: Int, r: Int): FloatArray {
    val d = 2f * r + 1f
    val t = FloatArray(a.size)
    for (y in 0 until h) for (x in 0 until w) {
      var s = 0f
      for (k in -r..r) s += a[y * w + (x + k).coerceIn(0, w - 1)]
      t[y * w + x] = s / d
    }
    val o = FloatArray(a.size)
    for (y in 0 until h) for (x in 0 until w) {
      var s = 0f
      for (k in -r..r) s += t[(y + k).coerceIn(0, h - 1) * w + x]
      o[y * w + x] = s / d
    }
    return o
  }
}
