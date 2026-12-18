package vn.namapp.editvideo.ai

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.Shader
import org.json.JSONArray
import org.json.JSONObject

/**
 * Vẽ khung hoá thân (dữ liệu ở src/ai/scenes.ts) trên khung 1080×1920: nền, lớp sau, khuôn mặt đã cắt (đặt bằng ma trận
 * tính ở TS), lớp trước (mũ, tóc đè lên mặt). Trả JPEG trong bộ nhớ đệm.
 */
object Costume {
  private const val W = 1080
  private const val H = 1920

  fun render(context: Context, sceneJson: String, faceUri: String, matrix: List<Double>): Map<String, Any?> {
    val scene = JSONObject(sceneJson)
    val out = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(out)
    canvas.drawColor(Color.BLACK)
    fillPaint(scene.opt("background"), 1f)?.let { canvas.drawRect(0f, 0f, W.toFloat(), H.toFloat(), it) }
    drawShapes(canvas, scene.optJSONArray("back"))

    val face = Images.open(context, faceUri).use { BitmapFactory.decodeStream(it) }
      ?: throw AiFailure("BAD_IMAGE", "Không đọc được ảnh mặt")
    if (matrix.size >= 6) {
      val m = Matrix()
      m.setValues(
        floatArrayOf(
          matrix[0].toFloat(), matrix[1].toFloat(), matrix[2].toFloat(),
          matrix[3].toFloat(), matrix[4].toFloat(), matrix[5].toFloat(),
          0f, 0f, 1f,
        ),
      )
      canvas.drawBitmap(face, m, Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG))
    }
    face.recycle()

    drawShapes(canvas, scene.optJSONArray("front"))
    val uri = Images.saveJpeg(out, Images.newFile(context, "costume", "jpg"), 92)
    out.recycle()
    return mapOf("uri" to uri, "width" to W, "height" to H)
  }

  private fun drawShapes(canvas: Canvas, list: JSONArray?) {
    if (list == null) return
    for (i in 0 until list.length()) {
      val sh = list.optJSONObject(i) ?: continue
      val d = sh.optString("d", "")
      if (d.isEmpty()) continue
      val path = try {
        SvgPath.parse(d)
      } catch (_: Throwable) {
        continue
      }
      if (sh.optBoolean("evenOdd", false)) path.fillType = Path.FillType.EVEN_ODD
      val opacity = sh.optDouble("opacity", 1.0).toFloat().coerceIn(0f, 1f)
      if (sh.has("fill")) fillPaint(sh.opt("fill"), opacity)?.let { canvas.drawPath(path, it) }
      val stroke = Segment.parseColor(sh.optString("stroke", ""))
      if (stroke != null) {
        val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
          style = Paint.Style.STROKE
          strokeWidth = sh.optDouble("strokeWidth", 4.0).toFloat()
          strokeCap = Paint.Cap.ROUND
          strokeJoin = Paint.Join.ROUND
          color = stroke
          alpha = (Color.alpha(stroke) * opacity).toInt()
        }
        canvas.drawPath(path, p)
      }
    }
  }

  /** Màu đơn hoặc dải màu (linear/radial). Không hiểu thì trả null (bỏ qua hình). */
  private fun fillPaint(fill: Any?, opacity: Float): Paint? {
    val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    when (fill) {
      is String -> {
        val c = Segment.parseColor(fill) ?: return null
        p.color = c
        p.alpha = (Color.alpha(c) * opacity).toInt()
        return p
      }
      is JSONObject -> {
        val arr = fill.optJSONArray("colors") ?: return null
        val colors = IntArray(arr.length()) { Segment.parseColor(arr.optString(it)) ?: Color.TRANSPARENT }
        if (colors.size < 2) return null
        val st = fill.optJSONArray("stops")
        val stops = if (st != null && st.length() == colors.size) FloatArray(st.length()) { st.optDouble(it).toFloat() } else null
        p.shader = when (fill.optString("type")) {
          "linear" -> LinearGradient(
            fill.optDouble("x0").toFloat(),
            fill.optDouble("y0").toFloat(),
            fill.optDouble("x1").toFloat(),
            fill.optDouble("y1").toFloat(),
            colors,
            stops,
            Shader.TileMode.CLAMP,
          )
          "radial" -> {
            val r = fill.optDouble("r").toFloat()
            if (r <= 0f) return null
            RadialGradient(fill.optDouble("cx").toFloat(), fill.optDouble("cy").toFloat(), r, colors, stops, Shader.TileMode.CLAMP)
          }
          else -> return null
        }
        p.alpha = (255 * opacity).toInt()
        return p
      }
      else -> return null
    }
  }
}

/**
 * Bộ đọc đường vẽ SVG tối giản: lệnh tuyệt đối M, L, C, Q, Z (đúng những lệnh src/ai/draw.ts sinh ra). Tự viết để khỏi
 * kéo thêm thư viện.
 */
object SvgPath {
  private val TOKEN = Regex("[MLCQZmlcqz]|-?\\d*\\.?\\d+")

  fun parse(d: String): Path {
    val path = Path()
    val tokens = TOKEN.findAll(d).map { it.value }.toList()
    var i = 0
    var cmd = 'M'
    fun num(): Float = tokens[i++].toFloat()
    while (i < tokens.size) {
      val t = tokens[i]
      if (t[0].isLetter()) {
        cmd = t[0].uppercaseChar()
        i++
        if (cmd == 'Z') {
          path.close()
          continue
        }
      }
      when (cmd) {
        'M' -> {
          path.moveTo(num(), num())
          cmd = 'L'
        }
        'L' -> path.lineTo(num(), num())
        'C' -> path.cubicTo(num(), num(), num(), num(), num(), num())
        'Q' -> path.quadTo(num(), num(), num(), num())
        else -> throw IllegalArgumentException("Lệnh vẽ không hỗ trợ: $cmd")
      }
    }
    return path
  }
}
