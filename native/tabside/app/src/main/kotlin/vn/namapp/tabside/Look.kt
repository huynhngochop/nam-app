package vn.namapp.tabside

import android.content.Context
import android.content.res.Configuration

/** Màu nhấn người dùng chọn. Nền tối dùng sắc sáng hơn để chữ vẫn đủ tương phản. */
enum class Tone(val label: Int, val light: Int, val lightTint: Int, val dark: Int, val darkTint: Int) {
    COBALT(R.string.tone_cobalt, 0xFF1F56D0.toInt(), 0xFFE7EEFC.toInt(), 0xFF9DB9FF.toInt(), 0xFF1C2947.toInt()),
    FOREST(R.string.tone_forest, 0xFF1F6B47.toInt(), 0xFFE3F2EA.toInt(), 0xFF7FD0A5.toInt(), 0xFF17332A.toInt()),
    CORAL(R.string.tone_coral, 0xFFB8402F.toInt(), 0xFFFDEBE7.toInt(), 0xFFF5A08F.toInt(), 0xFF3D1F1A.toInt()),
    AMBER(R.string.tone_amber, 0xFF855800.toInt(), 0xFFFBF0D9.toInt(), 0xFFE6B85C.toInt(), 0xFF362A12.toInt()),
    PLUM(R.string.tone_plum, 0xFF7A3B8F.toInt(), 0xFFF4E9F7.toInt(), 0xFFD7A5E6.toInt(), 0xFF321D3A.toInt()),
}

/** Kiểu mũi tên ở mép, kích thước tính bằng dp. */
enum class Shape(val label: Int, val w: Int, val h: Int, val r: Int) {
    ARROW(R.string.shape_arrow, 24, 68, 14),
    BAR(R.string.shape_bar, 8, 84, 8),
    DOT(R.string.shape_dot, 40, 40, 20),
}

enum class Night(val label: Int) { AUTO(R.string.night_auto), LIGHT(R.string.night_light), DARK(R.string.night_dark) }

/** Bảng màu đang dùng. */
class Look(val isDark: Boolean, tone: Tone) {
    val accent = if (isDark) tone.dark else tone.light
    val tint = if (isDark) tone.darkTint else tone.lightTint
    val on = if (isDark) 0xFF14110F.toInt() else 0xFFFFFFFF.toInt()
    val bg = if (isDark) 0xFF141311.toInt() else 0xFFF6F4F0.toInt()
    val surface = if (isDark) 0xFF1E1C1A.toInt() else 0xFFFFFFFF.toInt()
    val surface2 = if (isDark) 0xFF2A2724.toInt() else 0xFFEFECE6.toInt()
    val ink = if (isDark) 0xFFF2EFEA.toInt() else 0xFF1C1A17.toInt()
    val muted = if (isDark) 0xFFA8A198.toInt() else 0xFF6B655D.toInt()
    val line = if (isDark) 0xFF36322E.toInt() else 0xFFE3DED6.toInt()
    val ok = if (isDark) 0xFF7FD0A5.toInt() else 0xFF1F7A4D.toInt()
    val okTint = if (isDark) 0xFF17332A.toInt() else 0xFFE3F2EA.toInt()
    val warn = if (isDark) 0xFFE6B85C.toInt() else 0xFF7A5200.toInt()
    val warnTint = if (isDark) 0xFF362A12.toInt() else 0xFFFBF0D9.toInt()

    companion object {
        const val SCRIM = 0x85141110.toInt()

        fun of(context: Context, prefs: Prefs = Prefs(context)): Look {
            val system = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
            return Look(
                when (prefs.night) {
                    Night.AUTO -> system
                    Night.LIGHT -> false
                    Night.DARK -> true
                },
                prefs.tone,
            )
        }
    }
}
