package vn.namapp.hairstyle.vision

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BlurMaskFilter
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Shader
import android.graphics.Typeface
import java.io.File

/**
 * Dựng ảnh "đã ướm".
 * - Chỉ đổi màu: đổi màu tóc thật theo mặt nạ tóc.
 * - Có kiểu tóc mới (lớp "mesh"): xoá tóc gốc (HideHair), rồi vẽ ảnh tóc thật uốn theo lưới do TS tính
 *   (src/lib/warp.ts) bằng drawBitmapMesh, đã cân ánh sáng và đổi màu nếu chọn, kèm bóng mờ dưới mép tóc.
 * Lớp "image" / "path" (đặt bằng ma trận 6 số) giữ lại cho dữ liệu cũ.
 */
object Render {
  data class Layer(val kind: String, val src: String, val matrix: List<Double>, val order: String, val raw: Map<String, Any?>)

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
      Layer(
        it["kind"] as? String ?: "path",
        it["src"] as? String ?: "",
        (it["matrix"] as? List<Number>)?.map(Number::toDouble) ?: listOf(1.0, 0.0, 0.0, 1.0, 0.0, 0.0),
        it["order"] as? String ?: "front",
        it,
      )
    }
    val fill = target ?: Recolor.parseColor(o["fallbackHex"] as? String) ?: 0x2a1e18
    val back = layers.filter { it.order == "back" }
    val front = layers.filter { it.order != "back" }
    if (back.isNotEmpty()) {
      back.forEach { draw(context, canvas, it, k, fill) }
      // Vẽ lại khuôn mặt (từ ảnh đã đổi màu) đè lên lớp sau, theo viền mặt.
      val clip = (o["faceClip"] as? List<Number>)?.map { it.toFloat() * k }
      if (clip != null && clip.size >= 6) {
        val path = Path()
        path.moveTo(clip[0], clip[1])
        var i = 2
        while (i + 1 < clip.size) {
          path.lineTo(clip[i], clip[i + 1])
          i += 2
        }
        path.close()
        canvas.save()
        canvas.clipPath(path)
        canvas.drawBitmap(base, 0f, 0f, null)
        canvas.restore()
      }
    }
    front.forEach {
      if (it.kind == "mesh") drawMesh(context, canvas, it.raw, k, w, h, target, strength)
      else draw(context, canvas, it, k, fill)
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

  private fun matrixOf(m: List<Double>, k: Float): Matrix {
    // TS: x' = a x + c y + e, y' = b x + d y + f.
    val mx = Matrix()
    mx.setValues(
      floatArrayOf(
        (m[0] * k).toFloat(), (m[2] * k).toFloat(), (m[4] * k).toFloat(),
        (m[1] * k).toFloat(), (m[3] * k).toFloat(), (m[5] * k).toFloat(),
        0f, 0f, 1f,
      ),
    )
    return mx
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
    target: Int?,
    strength: Float,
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
    val alpha = FloatArray(px.size)
    for (i in px.indices) {
      val c = px[i]
      val a = (c ushr 24) and 0xff
      // Đổi màu cả mép bán trong suốt (độ phủ đã do kênh alpha lo).
      alpha[i] = if (a > 0) 1f else 0f
      if (a == 0) continue
      val r = (((c shr 16) and 0xff) * gr).toInt().coerceIn(0, 255)
      val g = (((c shr 8) and 0xff) * gg).toInt().coerceIn(0, 255)
      val b = ((c and 0xff) * gb).toInt().coerceIn(0, 255)
      px[i] = (a shl 24) or (r shl 16) or (g shl 8) or b
    }
    if (target != null) Recolor.apply(px, alpha, target, strength, hairLum * (gr + gg + gb) / 3f)
    val hair = Bitmap.createBitmap(px, iw, ih, Bitmap.Config.ARGB_8888)

    // Uốn lên một lớp riêng cỡ ảnh, để lấy bóng từ chính hình tóc đã uốn.
    val layer = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    Canvas(layer).drawBitmapMesh(hair, cols, rows, verts, 0, null, 0, Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))
    hair.recycle()
    val off = IntArray(2)
    val radius = maxOf(3f, w * 0.01f)
    val shadow = layer.extractAlpha(Paint().apply { maskFilter = BlurMaskFilter(radius, BlurMaskFilter.Blur.NORMAL) }, off)
    val sp = Paint(Paint.FILTER_BITMAP_FLAG).apply { color = Color.BLACK; alpha = 77 }
    canvas.drawBitmap(shadow, off[0].toFloat(), off[1] + maxOf(1f, h * 0.004f), sp)
    shadow.recycle()
    canvas.drawBitmap(layer, 0f, 0f, Paint(Paint.FILTER_BITMAP_FLAG))
    layer.recycle()
  }

  private fun draw(context: Context, canvas: Canvas, l: Layer, k: Float, fill: Int) {
    val mx = matrixOf(l.matrix, k)
    if (l.kind == "image") {
      val img = Images.open(context, l.src).use { BitmapFactory.decodeStream(it) } ?: return
      // Ảnh kiểu tóc vẽ trên khung 1000×1000; ảnh có thể nhỏ hơn thì phóng lên khung đó trước.
      val pre = Matrix().apply { setScale(1000f / img.width, 1000f / img.height) }
      pre.postConcat(mx)
      canvas.drawBitmap(img, pre, Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))
      img.recycle()
      return
    }
    val path = try {
      SvgPath.parse(l.src)
    } catch (_: Throwable) {
      return
    }
    path.transform(mx)
    val bounds = android.graphics.RectF()
    path.computeBounds(bounds, true)
    val light = shade(fill, 1.35f)
    val dark = shade(fill, 0.6f)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.FILL
      shader = LinearGradient(bounds.left, bounds.top, bounds.right, bounds.bottom, light, dark, Shader.TileMode.CLAMP)
      val blur = maxOf(1f, bounds.width() * 0.012f)
      maskFilter = BlurMaskFilter(blur, BlurMaskFilter.Blur.NORMAL)
    }
    canvas.drawPath(path, paint)
    // Vân sợi nhẹ để dáng tạm không phẳng lì.
    val strand = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE
      strokeWidth = maxOf(1f, bounds.width() * 0.004f)
      color = shade(fill, 1.6f)
      alpha = 50
    }
    canvas.save()
    canvas.clipPath(path)
    val n = 18
    for (i in 0..n) {
      val x = bounds.left + bounds.width() * i / n
      canvas.drawLine(x, bounds.top, x + bounds.width() * 0.08f, bounds.bottom, strand)
    }
    canvas.restore()
  }

  private fun shade(c: Int, f: Float): Int {
    val r = (((c shr 16) and 0xff) * f + if (f > 1f) 12 else 0).toInt().coerceIn(0, 255)
    val g = (((c shr 8) and 0xff) * f + if (f > 1f) 10 else 0).toInt().coerceIn(0, 255)
    val b = ((c and 0xff) * f + if (f > 1f) 8 else 0).toInt().coerceIn(0, 255)
    return Color.rgb(r, g, b)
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
