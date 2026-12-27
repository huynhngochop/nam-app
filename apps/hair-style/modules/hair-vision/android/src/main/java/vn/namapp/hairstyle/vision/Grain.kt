package vn.namapp.hairstyle.vision

import java.util.Random
import kotlin.math.abs

/**
 * Hạt ảnh: phần lấp (chỗ tóc cũ) và tóc mới vẽ ra mịn tuyệt đối nên trông như dán lên ảnh chụp. Đo độ hạt của chính
 * ảnh (ngoài vùng tóc) rồi rắc hạt cùng độ lên phần vẽ thêm.
 */
object Grain {
  private const val TILE = 128

  /** Bảng nhiễu Gauss cố định (lặp lại theo ô), để mỗi lần dựng ra cùng một ảnh và đỡ tốn gọi hàm ngẫu nhiên. */
  private val tile: FloatArray by lazy {
    val r = Random(7)
    FloatArray(TILE * TILE) { r.nextGaussian().toFloat() }
  }

  fun at(x: Int, y: Int): Float = tile[(y and (TILE - 1)) * TILE + (x and (TILE - 1))]

  /**
   * Độ lệch chuẩn của hạt ảnh (theo thang 0–255): trung vị |điểm − trung bình 3×3| ở vùng không phải tóc, đổi sang
   * lệch chuẩn. [isHair] cho biết điểm (x, y) có phải tóc không.
   */
  fun sigma(px: IntArray, w: Int, h: Int, isHair: (Int, Int) -> Boolean): Float {
    if (w < 3 || h < 3) return 0f
    val hist = IntArray(256)
    var n = 0
    val step = maxOf(1, minOf(w, h) / 300)
    var y = 1
    while (y < h - 1) {
      var x = 1
      while (x < w - 1) {
        if (!isHair(x, y)) {
          var s = 0f
          for (dy in -1..1) for (dx in -1..1) s += gray(px[(y + dy) * w + x + dx])
          val d = abs(gray(px[y * w + x]) - s / 9f) * 9f / 8f
          hist[d.toInt().coerceIn(0, 255)]++
          n++
        }
        x += step
      }
      y += step
    }
    if (n < 100) return 0f
    var acc = 0
    for (i in 0..255) {
      acc += hist[i]
      if (acc * 2 >= n) return (i + 0.5f) * 1.4826f
    }
    return 0f
  }

  private fun gray(c: Int): Float =
    0.299f * ((c shr 16) and 0xff) + 0.587f * ((c shr 8) and 0xff) + 0.114f * (c and 0xff)
}
