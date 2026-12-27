package vn.namapp.tabside

import android.content.Context
import android.content.SharedPreferences

/** Cài đặt lưu trên máy. */
class Prefs(context: Context) {
    private val p: SharedPreferences = context.applicationContext.getSharedPreferences("tabside", Context.MODE_PRIVATE)

    private fun edit(block: SharedPreferences.Editor.() -> Unit) = p.edit().apply(block).apply()

    private fun set(key: String): Set<String> = p.getStringSet(key, emptySet()).orEmpty().toSet()

    private inline fun <reified T : Enum<T>> pick(key: String, default: T): T {
        val name = p.getString(key, null)
        return enumValues<T>().firstOrNull { it.name == name } ?: default
    }

    /** Đã qua phần hướng dẫn lần đầu. */
    var onboarded: Boolean
        get() = p.getBoolean("onboarded", false)
        set(v) = edit { putBoolean("onboarded", v) }

    var enabled: Boolean
        get() = p.getBoolean("enabled", false)
        set(v) = edit { putBoolean("enabled", v) }

    var left: Boolean
        get() = p.getBoolean("left", false)
        set(v) = edit { putBoolean("left", v) }

    /** Vị trí mũi tên theo chiều cao màn hình, 0..1. */
    var y: Float
        get() = p.getFloat("y", 0.26f)
        set(v) = edit { putFloat("y", v.coerceIn(0f, 1f)) }

    /** Cỡ mũi tên so với mặc định. */
    var scale: Float
        get() = p.getFloat("scale", 1f)
        set(v) = edit { putFloat("scale", v.coerceIn(MIN_SCALE, MAX_SCALE)) }

    var tone: Tone
        get() = pick("tone", Tone.COBALT)
        set(v) = edit { putString("tone", v.name) }

    var shape: Shape
        get() = pick("shape", Shape.ARROW)
        set(v) = edit { putString("shape", v.name) }

    var night: Night
        get() = pick("night", Night.AUTO)
        set(v) = edit { putString("night", v.name) }

    /** Mã ngôn ngữ người dùng chọn, rỗng là theo máy. Từ Android 13 hệ thống giữ giá trị này. */
    var lang: String
        get() = p.getString("lang", "").orEmpty()
        set(v) = edit { putString("lang", v) }

    /** App ghim, giữ đúng thứ tự người dùng ghim. */
    var pins: List<String>
        get() = p.getString("pins", "").orEmpty().split('|').filter { it.isNotEmpty() }
        set(v) = edit { putString("pins", v.distinct().take(MAX_PINS).joinToString("|")) }

    var kept: Set<String>
        get() = set("kept")
        set(v) = edit { putStringSet("kept", v) }

    /** App mà mũi tên phải tránh, ví dụ game và ngân hàng. */
    var muted: Set<String>
        get() = set("muted")
        set(v) = edit { putStringSet("muted", v) }

    /** App không hiện trong danh sách. */
    var hidden: Set<String>
        get() = set("hidden")
        set(v) = edit { putStringSet("hidden", v) }

    var saidHiddenOnly: Boolean
        get() = p.getBoolean("hiddenOnly", false)
        set(v) = edit { putBoolean("hiddenOnly", v) }

    /** Dấu của lần chạy mũi tên gần nhất, còn lại nghĩa là lần đó không kết thúc bình thường. */
    var runMark: String
        get() = p.getString("runMark", "").orEmpty()
        set(v) = edit { putString("runMark", v) }

    var runSince: Long
        get() = p.getLong("runSince", 0)
        set(v) = edit { putLong("runSince", v) }

    /** Lần gần nhất máy tự tắt mũi tên, 0 là chưa có. */
    var killedAt: Long
        get() = p.getLong("killedAt", 0)
        set(v) = edit { putLong("killedAt", v) }

    var saidKilled: Boolean
        get() = p.getBoolean("saidKilled", false)
        set(v) = edit { putBoolean("saidKilled", v) }

    /** Lúc đóng từng app; bỏ mục quá cũ vì danh sách chỉ xét 24 giờ gần nhất. */
    var closedAt: Map<String, Long>
        get() = set("closed").associate { it.substringBefore('|') to (it.substringAfter('|').toLongOrNull() ?: 0L) }
        set(v) {
            val oldest = System.currentTimeMillis() - RecentApps.WINDOW_MS
            edit { putStringSet("closed", v.filterValues { it > oldest }.map { "${it.key}|${it.value}" }.toSet()) }
        }

    fun markClosed(packages: Collection<String>) {
        if (packages.isEmpty()) return
        val now = System.currentTimeMillis()
        closedAt = closedAt + packages.associateWith { now }
    }

    companion object {
        const val MAX_PINS = 4
        const val MIN_SCALE = 0.75f
        const val MAX_SCALE = 1.5f
    }
}
