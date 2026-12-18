package vn.namapp.hairstyle.vision

/**
 * Đổi màu tóc, giữ vân tóc. Bản Kotlin của `recolorPixel` trong src/lib/color.ts: sửa một bên thì sửa bên kia.
 */
object Recolor {
  private fun lum(r: Int, g: Int, b: Int) = (0.299f * r + 0.587f * g + 0.114f * b) / 255f

  /**
   * Đổi màu tại chỗ trên mảng ARGB [px].
   * @param mask độ chắc chắn là tóc (0..1) cho từng điểm, cùng cỡ với [px].
   * @param target màu đích 0xRRGGBB.
   * @param strength độ đậm 0..1.
   * @param hairLum độ sáng trung bình vùng tóc gốc 0..1.
   */
  fun apply(px: IntArray, mask: FloatArray, target: Int, strength: Float, hairLum: Float) {
    val tr = (target shr 16) and 0xff
    val tg = (target shr 8) and 0xff
    val tb = target and 0xff
    val lt = maxOf(0.02f, lum(tr, tg, tb))
    val base = maxOf(0.04f, hairLum)
    val s = strength.coerceIn(0f, 1f)
    for (i in px.indices) {
      val m = mask[i].coerceIn(0f, 1f) * s
      if (m <= 0.002f) continue
      val c = px[i]
      val r = (c shr 16) and 0xff
      val g = (c shr 8) and 0xff
      val b = c and 0xff
      val k = minOf(lum(r, g, b) / base, 4f)
      val ln = k * lt / (1f + (k - 1f) * lt)
      val scale = ln / lt
      val nr = Math.round(r + (minOf(255f, tr * scale) - r) * m)
      val ng = Math.round(g + (minOf(255f, tg * scale) - g) * m)
      val nb = Math.round(b + (minOf(255f, tb * scale) - b) * m)
      px[i] = (c and -0x1000000) or (nr.coerceIn(0, 255) shl 16) or (ng.coerceIn(0, 255) shl 8) or nb.coerceIn(0, 255)
    }
  }

  fun parseColor(hex: String?): Int? {
    if (hex.isNullOrBlank()) return null
    val h = hex.removePrefix("#")
    if (h.length != 6) return null
    return h.toIntOrNull(16)
  }
}
