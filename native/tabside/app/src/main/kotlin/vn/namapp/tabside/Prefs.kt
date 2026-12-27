package vn.namapp.tabside

import android.content.Context
import android.content.SharedPreferences

/** Cài đặt lưu trên máy. */
class Prefs(context: Context) {
    private val p: SharedPreferences = context.applicationContext.getSharedPreferences("tabside", Context.MODE_PRIVATE)

    var enabled: Boolean
        get() = p.getBoolean("enabled", false)
        set(v) = p.edit().putBoolean("enabled", v).apply()

    var left: Boolean
        get() = p.getBoolean("left", false)
        set(v) = p.edit().putBoolean("left", v).apply()

    /** Vị trí mũi tên theo chiều cao màn hình, 0..1. */
    var y: Float
        get() = p.getFloat("y", 0.26f)
        set(v) = p.edit().putFloat("y", v).apply()

    var kept: Set<String>
        get() = p.getStringSet("kept", emptySet()).orEmpty().toSet()
        set(v) = p.edit().putStringSet("kept", v).apply()

    var saidHiddenOnly: Boolean
        get() = p.getBoolean("hiddenOnly", false)
        set(v) = p.edit().putBoolean("hiddenOnly", v).apply()

    /** Lúc đóng từng app; bỏ mục quá cũ vì danh sách chỉ xét 24 giờ gần nhất. */
    var closedAt: Map<String, Long>
        get() = p.getStringSet("closed", emptySet()).orEmpty().associate { it.substringBefore('|') to (it.substringAfter('|').toLongOrNull() ?: 0L) }
        set(v) {
            val oldest = System.currentTimeMillis() - RecentApps.WINDOW_MS
            p.edit().putStringSet("closed", v.filterValues { it > oldest }.map { "${it.key}|${it.value}" }.toSet()).apply()
        }

    fun markClosed(packages: Collection<String>) {
        if (packages.isEmpty()) return
        val now = System.currentTimeMillis()
        closedAt = closedAt + packages.associateWith { now }
    }
}
