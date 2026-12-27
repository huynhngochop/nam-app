package vn.namapp.tabside

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ResolveInfo
import android.graphics.drawable.Drawable
import android.os.Build
import android.os.Process
import android.util.LruCache

/** Một dòng trong sidebar. [labels] gồm mọi tên app có thể mang trên màn hình Gần đây. */
class AppRow(val pkg: String, val label: String, val labels: List<String>, val icon: Drawable, val lastUsed: Long)

class Snapshot(val rows: List<AppRow>, val behind: String?)

/** Đọc app mở gần đây từ quyền xem app đã dùng. Gọi ở luồng nền. */
object RecentApps {
    const val WINDOW_MS = 24 * 60 * 60 * 1000L
    private const val LIMIT = 24

    private class Look(val label: String, val labels: List<String>, val icon: Drawable)

    private val looks = LruCache<String, Look>(48)

    @Suppress("DEPRECATION")
    fun allowed(context: Context): Boolean {
        val ops = context.getSystemService(AppOpsManager::class.java)
        val op = AppOpsManager.OPSTR_GET_USAGE_STATS
        val mode = if (Build.VERSION.SDK_INT >= 29) {
            ops.unsafeCheckOpNoThrow(op, Process.myUid(), context.packageName)
        } else {
            ops.checkOpNoThrow(op, Process.myUid(), context.packageName)
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }

    private fun handlers(context: Context, category: String): List<ResolveInfo> =
        context.packageManager.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(category), 0)

    /** Các gói có thể vẽ màn hình Gần đây: mọi màn hình chính và giao diện hệ thống. */
    fun homePackages(context: Context): Set<String> =
        // App Cài đặt cũng khai báo một màn hình chính dự phòng, với độ ưu tiên âm.
        handlers(context, Intent.CATEGORY_HOME).filter { it.priority >= 0 }.map { it.activityInfo.packageName }.toSet() + "com.android.systemui"

    fun load(context: Context, closedAt: Map<String, Long>): Snapshot {
        val now = System.currentTimeMillis()
        val uses = ArrayList<Use>()
        val events = context.getSystemService(UsageStatsManager::class.java).queryEvents(now - WINDOW_MS, now)
        val e = UsageEvents.Event()
        while (events != null && events.hasNextEvent()) {
            events.getNextEvent(e)
            // ACTIVITY_RESUMED (Android 10+) có cùng giá trị với MOVE_TO_FOREGROUND.
            @Suppress("DEPRECATION")
            if (e.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND) uses += Use(e.packageName, e.timeStamp)
        }
        val home = homePackages(context)
        val apps = handlers(context, Intent.CATEGORY_LAUNCHER).associateBy { it.activityInfo.packageName }
        val order = RecentOrder.order(uses, apps.keys - home - context.packageName, closedAt, LIMIT)
        val pm = context.packageManager
        val rows = order.mapNotNull { use ->
            val info = apps[use.pkg] ?: return@mapNotNull null
            val look = looks[use.pkg] ?: look(info, pm).also { looks.put(use.pkg, it) }
            AppRow(use.pkg, look.label, look.labels, look.icon, use.time)
        }
        return Snapshot(rows, RecentOrder.behind(uses, context.packageName)?.takeIf { it in apps && it !in home })
    }

    private fun look(info: ResolveInfo, pm: PackageManager): Look {
        val label = info.loadLabel(pm).toString()
        val app = info.activityInfo.applicationInfo.loadLabel(pm).toString()
        return Look(label, listOf(label, app).distinct(), info.loadIcon(pm))
    }

    fun launchIntent(context: Context, pkg: String): Intent? =
        context.packageManager.getLaunchIntentForPackage(pkg)
            ?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
}
