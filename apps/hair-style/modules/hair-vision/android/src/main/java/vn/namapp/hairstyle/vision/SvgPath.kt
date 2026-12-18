package vn.namapp.hairstyle.vision

import android.graphics.Path

/**
 * Đọc đường vẽ SVG tối giản của dáng tóc tạm (src/data/silhouettes.ts): lệnh tuyệt đối M, L, C, Q, Z.
 * Tự viết để khỏi kéo thêm thư viện; dữ liệu do app soạn nên không cần đủ chuẩn SVG.
 */
object SvgPath {
  fun parse(d: String): Path {
    val path = Path()
    val tokens = Regex("[MLCQZmlcqz]|-?\\d*\\.?\\d+").findAll(d).map { it.value }.toList()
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
