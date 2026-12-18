package vn.namapp.editvideo.ai

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BlurMaskFilter
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * Cắt khuôn mặt cho khung hoá thân: viền mặt ML Kit, nới phần trên lên thêm cho đủ trán (theo hướng "lên" của mặt, tính
 * từ hai mắt nên mặt nghiêng vẫn đúng), viền mềm, nền trong suốt. Trả cả khung viền mặt trong PNG, góc nghiêng và màu da.
 */
object FaceCut {
  fun run(context: Context, faces: Faces, uri: String, faceIndex: Int): Map<String, Any?> {
    val bmp = Images.load(context, uri)
    try {
      val list = faces.detect(bmp)
      if (list.isEmpty()) throw AiFailure("NO_FACE", "Không thấy khuôn mặt")
      val f = if (faceIndex in list.indices) list[faceIndex] else list.maxByOrNull { it.box.width() * it.box.height() }!!
      val ovalArr = f.contours["face"] ?: throw AiFailure("NO_FACE", "Không đủ điểm viền mặt")
      if (ovalArr.size < 24) throw AiFailure("NO_FACE", "Không đủ điểm viền mặt")
      val pts = ovalArr.copyOf()
      val count = pts.size / 2

      // Hướng "lên" của mặt: vuông góc với đường nối hai mắt, chọn chiều ra xa miệng.
      val le = centroid(f.contours["leftEye"])
      val re = centroid(f.contours["rightEye"])
      val mouth = centroid(f.contours["upperLipTop"])
      var ux = 0f
      var uy = -1f
      var mx = 0f
      var my = 0f
      for (k in 0 until count) {
        mx += pts[k * 2]
        my += pts[k * 2 + 1]
      }
      mx /= count
      my /= count
      if (le != null && re != null) {
        val ex = re[0] - le[0]
        val ey = re[1] - le[1]
        val len = sqrt(ex * ex + ey * ey)
        if (len > 1f) {
          ux = ey / len
          uy = -ex / len
          mx = (le[0] + re[0]) / 2f
          my = (le[1] + re[1]) / 2f
          val ref = mouth ?: floatArrayOf(mx - ux, my - uy)
          if ((ref[0] - mx) * ux + (ref[1] - my) * uy > 0) {
            ux = -ux
            uy = -uy
          }
        }
      }
      // Kéo các điểm trên đường mắt lên thêm 30% để có trán.
      for (k in 0 until count) {
        val dx = pts[k * 2] - mx
        val dy = pts[k * 2 + 1] - my
        val h = dx * ux + dy * uy
        if (h > 0) {
          pts[k * 2] += ux * h * 0.3f
          pts[k * 2 + 1] += uy * h * 0.3f
        }
      }

      var minX = Float.MAX_VALUE
      var minY = Float.MAX_VALUE
      var maxX = -Float.MAX_VALUE
      var maxY = -Float.MAX_VALUE
      for (k in 0 until count) {
        minX = min(minX, pts[k * 2]); maxX = max(maxX, pts[k * 2])
        minY = min(minY, pts[k * 2 + 1]); maxY = max(maxY, pts[k * 2 + 1])
      }
      val faceW = maxX - minX
      val margin = faceW * 0.06f
      val left = max(0, (minX - margin).toInt())
      val top = max(0, (minY - margin).toInt())
      val right = min(bmp.width, (maxX + margin).toInt() + 1)
      val bottom = min(bmp.height, (maxY + margin).toInt() + 1)
      val cw = right - left
      val ch = bottom - top
      if (cw < 16 || ch < 16) throw AiFailure("NO_FACE", "Khuôn mặt quá nhỏ")

      // Đường viền mềm (cong qua trung điểm), thu vào 3% để phần mờ nằm trong viền.
      val ocx = (minX + maxX) / 2f - left
      val ocy = (minY + maxY) / 2f - top
      val path = Path()
      fun px(k: Int) = ocx + (pts[(k % count) * 2] - left - ocx) * 0.97f
      fun py(k: Int) = ocy + (pts[(k % count) * 2 + 1] - top - ocy) * 0.97f
      path.moveTo((px(0) + px(1)) / 2f, (py(0) + py(1)) / 2f)
      for (k in 1..count) {
        path.quadTo(px(k), py(k), (px(k) + px(k + 1)) / 2f, (py(k) + py(k + 1)) / 2f)
      }
      path.close()

      val out = Bitmap.createBitmap(cw, ch, Bitmap.Config.ARGB_8888)
      val canvas = Canvas(out)
      canvas.drawPath(
        path,
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
          color = Color.WHITE
          maskFilter = BlurMaskFilter(max(2f, faceW * 0.035f), BlurMaskFilter.Blur.NORMAL)
        },
      )
      canvas.drawBitmap(
        bmp,
        -left.toFloat(),
        -top.toFloat(),
        Paint(Paint.FILTER_BITMAP_FLAG).apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.SRC_IN) },
      )

      val skin = skinColor(bmp, f, mx, my, ux, uy, faceW)
      val file = Images.newFile(context, "face", "png")
      val res = Images.savePng(out, file)
      out.recycle()
      return mapOf(
        "uri" to res,
        "width" to cw,
        "height" to ch,
        "oval" to mapOf(
          "x" to (minX - left).toDouble(),
          "y" to (minY - top).toDouble(),
          "w" to (maxX - minX).toDouble(),
          "h" to (maxY - minY).toDouble(),
        ),
        "roll" to f.roll.toDouble(),
        "skin" to skin,
      )
    } finally {
      bmp.recycle()
    }
  }

  private fun centroid(a: FloatArray?): FloatArray? {
    if (a == null || a.size < 2) return null
    var x = 0f
    var y = 0f
    val n = a.size / 2
    for (k in 0 until n) {
      x += a[k * 2]
      y += a[k * 2 + 1]
    }
    return floatArrayOf(x / n, y / n)
  }

  /** Màu da: trung bình vùng má và mũi (dưới đường mắt), bỏ điểm quá tối hoặc quá sáng. */
  private fun skinColor(bmp: Bitmap, f: FaceData, ex: Float, ey: Float, ux: Float, uy: Float, faceW: Float): String {
    val cx = ex - ux * faceW * 0.2f
    val cy = ey - uy * faceW * 0.2f
    val r = max(2, (faceW * 0.18f).roundToInt())
    var sr = 0L
    var sg = 0L
    var sb = 0L
    var n = 0
    val step = max(1, r / 12)
    var y = (cy - r).roundToInt()
    while (y <= cy + r) {
      var x = (cx - r).roundToInt()
      while (x <= cx + r) {
        if (x in 0 until bmp.width && y in 0 until bmp.height) {
          val c = bmp.getPixel(x, y)
          val l = Images.lum(c)
          if (l in 45..235) {
            sr += (c shr 16) and 0xff
            sg += (c shr 8) and 0xff
            sb += c and 0xff
            n++
          }
        }
        x += step
      }
      y += step
    }
    if (n == 0) {
      val b = f.box
      val c = bmp.getPixel(
        b.centerX().roundToInt().coerceIn(0, bmp.width - 1),
        b.centerY().roundToInt().coerceIn(0, bmp.height - 1),
      )
      return String.format("#%06X", c and 0xffffff)
    }
    return String.format("#%02X%02X%02X", (sr / n).toInt(), (sg / n).toInt(), (sb / n).toInt())
  }
}
