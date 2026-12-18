package vn.namapp.editvideo.ai

import android.content.Context
import android.graphics.Bitmap
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.min

/**
 * Làm nét ảnh, phóng 4 lần: Real-ESRGAN general x4v3 (BSD-3-Clause, Xintao Wang), trộn đều với bản khử nhiễu
 * wdn-x4v3 như mặc định của Real-ESRGAN (denoise 0,5), chuyển sang TFLite float16 (~2,5 MB).
 *
 * Mô hình nhận ô cố định 192×192 (ra 768×768). Ảnh được cắt thành ô, mỗi ô đệm 12 px soi gương ở mép để không lộ
 * đường nối, chỉ giữ phần giữa. Ảnh ra ghi thẳng vào Bitmap đích (bộ nhớ native), không giữ mảng lớn trong Java.
 * GPU (nếu có) nhanh hơn CPU khoảng 5–10 lần, nên khi chỉ có CPU thì ảnh vào được thu nhỏ hơn.
 *
 * Máy không có bộ chạy TFLite của Google Play (máy không có Play services, hay bộ chạy chưa tải được): lùi về cách
 * thường không dùng AI (làm nét nhẹ ở cỡ gốc rồi phóng hai lần ×2 bằng lọc song tuyến), kết quả ghi "method" = "basic"
 * để giao diện nói rõ.
 */
object Enhance {
  private const val TILE = 192
  private const val PAD = 12
  private const val SCALE = 4
  private const val INNER = TILE - 2 * PAD
  private const val MAX_GPU = 1024
  private const val MAX_CPU = 640

  private const val MAX_BASIC = 768

  /** [cancelled] do module đặt lại về false lúc nhận lệnh (không đặt lại ở đây để lệnh huỷ sớm không bị mất). */
  fun run(context: Context, uri: String, cancelled: AtomicBoolean, onProgress: (Int) -> Unit): Map<String, Any?> {
    Images.prune(context)
    val runner = try {
      Tflite.open(context, "realesr_x4v3.tflite", preferGpu = true)
    } catch (t: AiFailure) {
      if (t.code != "MODEL_NOT_READY") throw t
      return basic(context, uri, cancelled, onProgress)
    }
    try {
      val limit = if (runner.onGpu) MAX_GPU else MAX_CPU
      val src = Images.load(context, uri, limit)
      val w = src.width
      val h = src.height
      val px = IntArray(w * h)
      src.getPixels(px, 0, w, 0, 0, w, h)
      src.recycle()

      val ow = w * SCALE
      val oh = h * SCALE
      val out = Bitmap.createBitmap(ow, oh, Bitmap.Config.ARGB_8888)
      try {
        val input = Tflite.floats(TILE * TILE * 3)
        val output = Tflite.floats(TILE * SCALE * TILE * SCALE * 3)
        val tilesX = (w + INNER - 1) / INNER
        val tilesY = (h + INNER - 1) / INNER
        val total = tilesX * tilesY
        val row = IntArray(INNER * SCALE * INNER * SCALE)
        var done = 0
        for (ty in 0 until tilesY) {
          for (tx in 0 until tilesX) {
            if (cancelled.get()) throw AiFailure("CANCELLED", "Đã huỷ")
            val x0 = tx * INNER
            val y0 = ty * INNER
            input.rewind()
            for (yy in 0 until TILE) {
              val sy = reflect(y0 - PAD + yy, h)
              for (xx in 0 until TILE) {
                val c = px[sy * w + reflect(x0 - PAD + xx, w)]
                input.putFloat(((c shr 16) and 0xff) / 255f)
                input.putFloat(((c shr 8) and 0xff) / 255f)
                input.putFloat((c and 0xff) / 255f)
              }
            }
            input.rewind()
            output.rewind()
            runner.api.run(input, output)
            output.rewind()
            val fb = output.asFloatBuffer()
            val cw = min(INNER, w - x0) * SCALE
            val ch = min(INNER, h - y0) * SCALE
            val ts = TILE * SCALE
            val off = PAD * SCALE
            for (yy in 0 until ch) {
              var p = ((off + yy) * ts + off) * 3
              for (xx in 0 until cw) {
                val r = (fb.get(p) * 255f + 0.5f).toInt().coerceIn(0, 255)
                val g = (fb.get(p + 1) * 255f + 0.5f).toInt().coerceIn(0, 255)
                val b = (fb.get(p + 2) * 255f + 0.5f).toInt().coerceIn(0, 255)
                row[yy * cw + xx] = (0xff shl 24) or (r shl 16) or (g shl 8) or b
                p += 3
              }
            }
            out.setPixels(row, 0, cw, x0 * SCALE, y0 * SCALE, cw, ch)
            done++
            onProgress((done * 100 / total).coerceIn(0, 99))
          }
        }
        val uriOut = Images.saveJpeg(out, Images.newFile(context, "enhance", "jpg"), 94)
        onProgress(100)
        return mapOf("uri" to uriOut, "width" to ow, "height" to oh, "gpu" to runner.onGpu, "method" to "ai")
      } finally {
        out.recycle()
      }
    } finally {
      runner.close()
    }
  }

  /** Cách thường (không AI): unsharp mask trên độ sáng ở cỡ gốc, rồi phóng ×2 hai lần bằng lọc song tuyến. */
  private fun basic(context: Context, uri: String, cancelled: AtomicBoolean, onProgress: (Int) -> Unit): Map<String, Any?> {
    val src = Images.load(context, uri, MAX_BASIC)
    val w = src.width
    val h = src.height
    val px = IntArray(w * h)
    src.getPixels(px, 0, w, 0, 0, w, h)
    val lum = FloatArray(w * h) { Images.lum(px[it]).toFloat() }
    val blur = Images.blurChannel(lum, w, h, 2, 2)
    for (i in px.indices) {
      val d = (lum[i] - blur[i]) * 0.7f
      val c = px[i]
      px[i] = (0xff shl 24) or
        (Images.clamp255(((c shr 16) and 0xff) + d) shl 16) or
        (Images.clamp255(((c shr 8) and 0xff) + d) shl 8) or
        Images.clamp255((c and 0xff) + d)
    }
    val sharp = Bitmap.createBitmap(px, w, h, Bitmap.Config.ARGB_8888)
    src.recycle()
    onProgress(30)
    if (cancelled.get()) {
      sharp.recycle()
      throw AiFailure("CANCELLED", "Đã huỷ")
    }
    val mid = Bitmap.createScaledBitmap(sharp, w * 2, h * 2, true)
    if (mid !== sharp) sharp.recycle()
    onProgress(60)
    val big = Bitmap.createScaledBitmap(mid, w * SCALE, h * SCALE, true)
    if (big !== mid) mid.recycle()
    try {
      if (cancelled.get()) throw AiFailure("CANCELLED", "Đã huỷ")
      val uriOut = Images.saveJpeg(big, Images.newFile(context, "enhance", "jpg"), 94)
      onProgress(100)
      return mapOf("uri" to uriOut, "width" to big.width, "height" to big.height, "gpu" to false, "method" to "basic")
    } finally {
      big.recycle()
    }
  }

  /** Chỉ số soi gương trong [0, n). */
  private fun reflect(i: Int, n: Int): Int {
    if (n <= 1) return 0
    var x = i
    val period = 2 * (n - 1)
    x = ((x % period) + period) % period
    return if (x < n) x else period - x
  }
}
