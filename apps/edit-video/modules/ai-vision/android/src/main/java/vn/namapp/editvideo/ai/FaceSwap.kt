package vn.namapp.editvideo.ai

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BlurMaskFilter
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * Thay mặt cổ điển, không mô hình sinh ảnh:
 * 1. Lưới tam giác theo điểm mốc (dựng sẵn ở TS: src/ai/mesh.ts) → kéo từng tam giác của mặt nguồn sang đúng tam giác
 *    trên ảnh đích bằng phép affine (Matrix.setPolyToPoly + cắt theo tam giác).
 * 2. Chỉnh màu: trung bình và độ lệch chuẩn từng kênh trong lòng mặt của mặt nguồn khớp theo mặt đích.
 * 3. Hoà: mặt nạ viền mặt của ảnh đích, thu vào một chút rồi làm mềm (BlurMaskFilter), trộn theo độ mờ của mặt nạ.
 */
object FaceSwap {
  fun run(context: Context, sourceUri: String, targetUri: String, meshJson: String): Map<String, Any?> {
    val mesh = JSONObject(meshJson)
    val srcPts = floats(mesh.getJSONArray("src"))
    val dstPts = floats(mesh.getJSONArray("dst"))
    val tris = ints(mesh.getJSONArray("triangles"))
    val oval = mesh.optInt("oval", 36)
    if (srcPts.size != dstPts.size || srcPts.size < 6 || tris.size < 3 || oval * 2 > dstPts.size) {
      throw AiFailure("NO_FACE_SOURCE", "Lưới mặt không hợp lệ")
    }

    val src = Images.load(context, sourceUri)
    val dst = Images.load(context, targetUri)
    // Toạ độ tính trên ảnh lúc tìm mặt; nạp lại cùng cách nên thường trùng cỡ, lệch thì co giãn theo.
    val ks = src.width / mesh.getJSONArray("srcSize").getDouble(0).toFloat()
    val kd = dst.width / mesh.getJSONArray("dstSize").getDouble(0).toFloat()
    for (i in srcPts.indices) srcPts[i] *= ks
    for (i in dstPts.indices) dstPts[i] *= kd

    // Vùng làm việc: khung các điểm đích nới 15%.
    var minX = Float.MAX_VALUE
    var minY = Float.MAX_VALUE
    var maxX = -Float.MAX_VALUE
    var maxY = -Float.MAX_VALUE
    var i = 0
    while (i + 1 < dstPts.size) {
      minX = min(minX, dstPts[i]); maxX = max(maxX, dstPts[i])
      minY = min(minY, dstPts[i + 1]); maxY = max(maxY, dstPts[i + 1])
      i += 2
    }
    val faceW = maxX - minX
    val padX = faceW * 0.15f
    val padY = (maxY - minY) * 0.15f
    val left = max(0, (minX - padX).toInt())
    val top = max(0, (minY - padY).toInt())
    val right = min(dst.width, (maxX + padX).toInt() + 1)
    val bottom = min(dst.height, (maxY + padY).toInt() + 1)
    val rw = right - left
    val rh = bottom - top
    if (rw < 8 || rh < 8) throw AiFailure("NO_FACE_TARGET", "Mặt đích quá nhỏ")

    // 1. Kéo mặt nguồn vào khung đích, từng tam giác.
    val warped = Bitmap.createBitmap(rw, rh, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(warped)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    val m = Matrix()
    val path = Path()
    val s = FloatArray(6)
    val d = FloatArray(6)
    var t = 0
    while (t + 2 < tris.size) {
      val a = tris[t]
      val b = tris[t + 1]
      val c = tris[t + 2]
      t += 3
      if (max(a, max(b, c)) * 2 + 1 >= srcPts.size || min(a, min(b, c)) < 0) continue
      for ((k, idx) in intArrayOf(a, b, c).withIndex()) {
        s[k * 2] = srcPts[idx * 2]
        s[k * 2 + 1] = srcPts[idx * 2 + 1]
        d[k * 2] = dstPts[idx * 2] - left
        d[k * 2 + 1] = dstPts[idx * 2 + 1] - top
      }
      m.reset()
      if (!m.setPolyToPoly(s, 0, d, 0, 3)) continue
      // Nới tam giác ~1 px quanh trọng tâm để không hở đường nối giữa các tam giác.
      val cx = (d[0] + d[2] + d[4]) / 3f
      val cy = (d[1] + d[3] + d[5]) / 3f
      path.rewind()
      for (k in 0 until 3) {
        val dx = d[k * 2] - cx
        val dy = d[k * 2 + 1] - cy
        val len = sqrt(dx * dx + dy * dy)
        val g = if (len > 0.01f) (len + 1.2f) / len else 1f
        val x = cx + dx * g
        val y = cy + dy * g
        if (k == 0) path.moveTo(x, y) else path.lineTo(x, y)
      }
      path.close()
      canvas.save()
      canvas.clipPath(path)
      canvas.drawBitmap(src, m, paint)
      canvas.restore()
    }
    src.recycle()

    // 3a. Mặt nạ: viền mặt đích thu về trọng tâm rồi làm mềm.
    var ocx = 0f
    var ocy = 0f
    for (k in 0 until oval) {
      ocx += dstPts[k * 2] - left
      ocy += dstPts[k * 2 + 1] - top
    }
    ocx /= oval
    ocy /= oval
    val feather = max(3f, faceW * 0.06f)
    val maskPath = Path()
    val shrinkX = 0.9f
    val shrinkY = 0.93f
    for (k in 0 until oval) {
      val x = ocx + (dstPts[k * 2] - left - ocx) * shrinkX
      val y = ocy + (dstPts[k * 2 + 1] - top - ocy) * shrinkY
      if (k == 0) maskPath.moveTo(x, y) else maskPath.lineTo(x, y)
    }
    maskPath.close()
    val mask = Bitmap.createBitmap(rw, rh, Bitmap.Config.ARGB_8888)
    Canvas(mask).drawPath(
      maskPath,
      Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        style = Paint.Style.FILL
        maskFilter = BlurMaskFilter(feather, BlurMaskFilter.Blur.NORMAL)
      },
    )

    val wp = IntArray(rw * rh)
    val mp = IntArray(rw * rh)
    val tp = IntArray(rw * rh)
    warped.getPixels(wp, 0, rw, 0, 0, rw, rh)
    mask.getPixels(mp, 0, rw, 0, 0, rw, rh)
    dst.getPixels(tp, 0, rw, left, top, rw, rh)
    warped.recycle()
    mask.recycle()

    // 2. Chỉnh màu trong lòng mặt (mặt nạ gần đặc và đã có điểm ảnh của mặt nguồn).
    val sumW = DoubleArray(3)
    val sqW = DoubleArray(3)
    val sumT = DoubleArray(3)
    val sqT = DoubleArray(3)
    var n = 0
    for (p in wp.indices) {
      if ((mp[p] ushr 24) < 200 || (wp[p] ushr 24) < 250) continue
      val w = wp[p]
      val q = tp[p]
      for (ch in 0 until 3) {
        val sh = 16 - ch * 8
        val vw = ((w shr sh) and 0xff).toDouble()
        val vt = ((q shr sh) and 0xff).toDouble()
        sumW[ch] += vw; sqW[ch] += vw * vw
        sumT[ch] += vt; sqT[ch] += vt * vt
      }
      n++
    }
    val gain = FloatArray(3) { 1f }
    val offset = FloatArray(3)
    if (n > 50) {
      for (ch in 0 until 3) {
        val mw = sumW[ch] / n
        val mt = sumT[ch] / n
        val sw = sqrt(max(1.0, sqW[ch] / n - mw * mw))
        val st = sqrt(max(1.0, sqT[ch] / n - mt * mt))
        val g = (st / sw).coerceIn(0.6, 1.6)
        gain[ch] = g.toFloat()
        offset[ch] = (mt - mw * g).toFloat()
      }
    }

    // 3b. Trộn.
    for (p in tp.indices) {
      val am = (mp[p] ushr 24) / 255f
      val aw = (wp[p] ushr 24) / 255f
      val a = am * aw
      if (a <= 0.003f) continue
      val w = wp[p]
      val q = tp[p]
      val r = ((w shr 16) and 0xff) * gain[0] + offset[0]
      val g = ((w shr 8) and 0xff) * gain[1] + offset[1]
      val b = (w and 0xff) * gain[2] + offset[2]
      val nr = ((q shr 16) and 0xff) * (1 - a) + r * a
      val ng = ((q shr 8) and 0xff) * (1 - a) + g * a
      val nb = (q and 0xff) * (1 - a) + b * a
      tp[p] = Color.rgb(Images.clamp255(nr), Images.clamp255(ng), Images.clamp255(nb))
    }
    dst.setPixels(tp, 0, rw, left, top, rw, rh)
    val uri = Images.saveJpeg(dst, Images.newFile(context, "swap", "jpg"), 92)
    val out = mapOf("uri" to uri, "width" to dst.width, "height" to dst.height)
    dst.recycle()
    return out
  }

  private fun floats(a: JSONArray) = FloatArray(a.length()) { a.getDouble(it).toFloat() }

  private fun ints(a: JSONArray) = IntArray(a.length()) { a.getInt(it) }
}
