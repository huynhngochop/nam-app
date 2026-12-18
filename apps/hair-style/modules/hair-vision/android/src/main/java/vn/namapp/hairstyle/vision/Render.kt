package vn.namapp.hairstyle.vision

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BlurMaskFilter
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.Shader
import android.graphics.Typeface
import java.io.File

/**
 * Dựng ảnh "đã ướm".
 * - Chỉ đổi màu: đổi màu tóc thật theo mặt nạ tóc.
 * - Có kiểu tóc mới (lớp "mesh"): xoá tóc gốc (HideHair), rồi vẽ ảnh tóc 3D dựng sẵn uốn theo lưới do TS tính
 *   (src/lib/warp.ts) bằng drawBitmapMesh. Cho giống ảnh chụp: cân độ sáng và tông theo da, đổi sang màu đã chọn
 *   hoặc màu tóc thật của người trong ảnh, đổ sáng một bên theo hướng sáng đo trên mặt, kèm bóng mờ dưới mép tóc.
 */
object Render {
  data class Layer(val kind: String, val raw: Map<String, Any?>)

  /** Độ đậm khi đổi tóc mẫu sang màu tóc thật của người dùng (chừa chút vân sáng tối của mẫu). */
  private const val OWN_STRENGTH = 0.85f

  /** Sáng bên trái / bên phải của mặt: [gain trái, gain phải], bên sáng hơn = 1. */
  internal fun faceLight(px: IntArray, w: Int, h: Int, box: List<Float>?): FloatArray {
    val none = floatArrayOf(1f, 1f)
    if (box == null || box.size < 4) return none
    val x0 = box[0].toInt().coerceIn(0, w - 1)
    val y0 = box[1].toInt().coerceIn(0, h - 1)
    val x1 = box[2].toInt().coerceIn(0, w - 1)
    val y1 = box[3].toInt().coerceIn(0, h - 1)
    val bw = x1 - x0
    val bh = y1 - y0
    if (bw < 24 || bh < 24) return none
    // Má hai bên (dưới mắt, trên miệng), bỏ điểm quá tối (râu, bóng tóc) và quá sáng (lóa).
    fun side(from: Float, to: Float): Float {
      var sum = 0.0
      var n = 0
      val ya = y0 + (bh * 0.45f).toInt()
      val yb = y0 + (bh * 0.72f).toInt()
      val xa = x0 + (bw * from).toInt()
      val xb = x0 + (bw * to).toInt()
      val step = maxOf(1, bw / 80)
      var y = ya
      while (y < yb) {
        var x = xa
        while (x < xb) {
          val c = px[y * w + x]
          val l = (0.299f * ((c shr 16) and 0xff) + 0.587f * ((c shr 8) and 0xff) + 0.114f * (c and 0xff)) / 255f
          if (l in 0.12f..0.97f) {
            sum += l
            n++
          }
          x += step
        }
        y += step
      }
      return if (n < 20) 0f else (sum / n).toFloat()
    }
    val l = side(0.12f, 0.34f)
    val r = side(0.66f, 0.88f)
    if (l <= 0f || r <= 0f) return none
    val ratio = minOf(l, r) / maxOf(l, r)
    // Giảm nửa độ chênh (tóc tán sáng hơn da) và không tối quá 25%.
    val dark = (1f - (1f - ratio) * 0.5f).coerceIn(0.75f, 1f)
    return if (l >= r) floatArrayOf(1f, dark) else floatArrayOf(dark, 1f)
  }

  @Suppress("UNCHECKED_CAST")
  fun run(context: Context, o: Map<String, Any?>): Map<String, Any?> {
    val photo = o["photo"] as String
    val maxSide = (o["maxSide"] as? Number)?.toInt() ?: 1280
    val bmp = Images.load(context, photo, maxSide)
    val w = bmp.width
    val h = bmp.height
    // Tọa độ do TS gửi theo cỡ ảnh lúc phân tích; ảnh xem trước có thể nhỏ hơn.
    val space = o["space"] as? Map<String, Any?>
    val sw = (space?.get("w") as? Number)?.toFloat() ?: w.toFloat()
    val k = w / sw

    val px = IntArray(w * h)
    bmp.getPixels(px, 0, w, 0, 0, w, h)
    val color = o["color"] as? Map<String, Any?>
    val maskUri = o["mask"] as? String
    val target = Recolor.parseColor(color?.get("hex") as? String)
    val strength = (color?.get("strength") as? Number)?.toFloat() ?: 0.8f
    val hideHair = o["hideHair"] == true && maskUri != null
    // Tóc gốc sắp bị xoá thì khỏi đổi màu (đỡ một lượt duyệt cả ảnh).
    if (!hideHair && color != null && target != null && maskUri != null) {
      val mask = Images.loadMask(context, maskUri, w, h)
      val hairLum = (color["hairLum"] as? Number)?.toFloat() ?: 0.15f
      Recolor.apply(px, mask, target, strength, hairLum)
    }
    val base = Bitmap.createBitmap(px, w, h, Bitmap.Config.ARGB_8888)
    bmp.recycle()

    val out = base.copy(Bitmap.Config.ARGB_8888, true)
    val canvas = Canvas(out)
    if (hideHair) HideHair.apply(canvas, base, w, h) { sw, sh -> Images.loadMask(context, maskUri!!, sw, sh) }
    val layers = (o["layers"] as? List<Map<String, Any?>>).orEmpty().map {
      Layer(it["kind"] as? String ?: "", it)
    }
    // Chưa chọn màu: tóc mới mang màu tóc thật của người trong ảnh, như đi cắt tóc chứ không nhuộm.
    val own = Recolor.parseColor(o["fallbackHex"] as? String) ?: 0x2a1e18
    val light = faceLight(px, w, h, (o["faceBox"] as? List<Number>)?.map { it.toFloat() * k })
    layers.filter { it.kind == "mesh" }.forEach {
      if (target != null) drawMesh(context, canvas, it.raw, k, w, h, target, strength, light)
      else drawMesh(context, canvas, it.raw, k, w, h, own, OWN_STRENGTH, light)
    }
    base.recycle()

    if (o["watermark"] == true) watermark(canvas, w, h)

    val outPath = o["out"] as? String
    val file = if (outPath != null) File(android.net.Uri.parse(outPath).path ?: outPath) else {
      val dir = Images.dir(context, "hair")
      // Ảnh xem trước đổi liên tục khi chọn kiểu: chỉ giữ các ảnh của 15 phút gần nhất.
      val cutoff = System.currentTimeMillis() - 15L * 60 * 1000
      dir.listFiles()?.forEach { f -> if (f.name.startsWith("look-") && f.lastModified() < cutoff) f.delete() }
      File(dir, "look-${System.currentTimeMillis()}.jpg")
    }
    file.parentFile?.mkdirs()
    val uri = Images.saveJpeg(out, file, 90)
    out.recycle()
    return mapOf("uri" to uri, "width" to w, "height" to h)
  }

  /** Ảnh tóc thật uốn theo lưới: cân ánh sáng, đổi màu (nếu chọn), bóng mờ, rồi vẽ. */
  @Suppress("UNCHECKED_CAST")
  private fun drawMesh(
    context: Context,
    canvas: Canvas,
    l: Map<String, Any?>,
    k: Float,
    w: Int,
    h: Int,
    target: Int,
    strength: Float,
    light: FloatArray,
  ) {
    val cols = (l["cols"] as? Number)?.toInt() ?: return
    val rows = (l["rows"] as? Number)?.toInt() ?: return
    val verts = (l["verts"] as? List<Number>)?.map { it.toFloat() * k }?.toFloatArray() ?: return
    if (cols < 1 || rows < 1 || verts.size < (cols + 1) * (rows + 1) * 2) return
    val gains = (l["gains"] as? List<Number>)?.map { it.toFloat() } ?: listOf(1f, 1f, 1f)
    val hairLum = (l["hairLum"] as? Number)?.toFloat() ?: 0.15f
    val src = Images.open(context, l["src"] as? String ?: return).use {
      BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inPreferredConfig = Bitmap.Config.ARGB_8888 })
    } ?: return
    val iw = src.width
    val ih = src.height
    val px = IntArray(iw * ih)
    src.getPixels(px, 0, iw, 0, 0, iw, ih)
    src.recycle()
    val gr = gains.getOrElse(0) { 1f }
    val gg = gains.getOrElse(1) { 1f }
    val gb = gains.getOrElse(2) { 1f }
    val tint = FloatArray(px.size)
    for (i in px.indices) {
      val c = px[i]
      val a = (c ushr 24) and 0xff
      // Đổi màu cả mép bán trong suốt (độ phủ đã do kênh alpha lo).
      tint[i] = if (a > 0) 1f else 0f
      if (a == 0) continue
      val r = (((c shr 16) and 0xff) * gr).toInt().coerceIn(0, 255)
      val g = (((c shr 8) and 0xff) * gg).toInt().coerceIn(0, 255)
      val b = ((c and 0xff) * gb).toInt().coerceIn(0, 255)
      px[i] = (a shl 24) or (r shl 16) or (g shl 8) or b
    }
    Recolor.apply(px, tint, target, strength, hairLum * (gr + gg + gb) / 3f)
    val hair = Bitmap.createBitmap(px, iw, ih, Bitmap.Config.ARGB_8888)

    // Uốn lên một lớp riêng cỡ ảnh, để lấy bóng từ chính hình tóc đã uốn.
    val layer = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    Canvas(layer).drawBitmapMesh(hair, cols, rows, verts, 0, null, 0, Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))
    hair.recycle()
    if (light[0] < 1f || light[1] < 1f) {
      // Hướng sáng: bên mặt tối hơn thì tóc bên đó cũng tối theo (nhân màu, giữ nguyên độ phủ).
      var minX = Float.MAX_VALUE
      var maxX = -Float.MAX_VALUE
      var i = 0
      while (i < verts.size) {
        minX = minOf(minX, verts[i])
        maxX = maxOf(maxX, verts[i])
        i += 2
      }
      if (maxX > minX) {
        fun gray(g: Float): Int {
          val v = (g * 255).toInt().coerceIn(0, 255)
          return Color.rgb(v, v, v)
        }
        val p = Paint().apply {
          shader = LinearGradient(minX, 0f, maxX, 0f, gray(light[0]), gray(light[1]), Shader.TileMode.CLAMP)
          xfermode = PorterDuffXfermode(PorterDuff.Mode.MULTIPLY)
        }
        Canvas(layer).drawRect(0f, 0f, w.toFloat(), h.toFloat(), p)
      }
    }
    val off = IntArray(2)
    val radius = maxOf(3f, w * 0.01f)
    val shadow = layer.extractAlpha(Paint().apply { maskFilter = BlurMaskFilter(radius, BlurMaskFilter.Blur.NORMAL) }, off)
    val sp = Paint(Paint.FILTER_BITMAP_FLAG).apply { color = Color.BLACK; alpha = 77 }
    canvas.drawBitmap(shadow, off[0].toFloat(), off[1] + maxOf(1f, h * 0.004f), sp)
    shadow.recycle()
    canvas.drawBitmap(layer, 0f, 0f, Paint(Paint.FILTER_BITMAP_FLAG))
    layer.recycle()
  }

  private fun watermark(canvas: Canvas, w: Int, h: Int) {
    val size = maxOf(14f, w * 0.032f)
    val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.WHITE
      alpha = 210
      textSize = size
      typeface = Typeface.DEFAULT_BOLD
      setShadowLayer(size * 0.2f, 0f, 0f, Color.argb(140, 0, 0, 0))
      textAlign = Paint.Align.RIGHT
    }
    canvas.drawText("Tóc Hợp", w - size * 0.8f, h - size * 0.8f, p)
  }
}
