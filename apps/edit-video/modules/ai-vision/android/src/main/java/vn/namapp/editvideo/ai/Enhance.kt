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
 */
object Enhance {
  private const val TILE = 192
  private const val PAD = 12
  private const val SCALE = 4
  private const val INNER = TILE - 2 * PAD
  private const val MAX_GPU = 1024
  private const val MAX_CPU = 640

  fun run(context: Context, uri: String, cancelled: AtomicBoolean, onProgress: (Int) -> Unit): Map<String, Any?> {
    cancelled.set(false)
    Images.prune(context)
    val runner = Tflite.open(context, "realesr_x4v3.tflite", preferGpu = true)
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
        return mapOf("uri" to uriOut, "width" to ow, "height" to oh, "gpu" to runner.onGpu)
      } finally {
        out.recycle()
      }
    } finally {
      runner.close()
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
