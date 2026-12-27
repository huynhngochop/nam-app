package vn.namapp.tabside

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ResolveInfo
import android.content.res.Configuration
import android.graphics.drawable.Drawable
import android.os.Build
import android.os.LocaleList
import android.os.Process
import android.util.LruCache

/** Một app hiện được. [labels] gồm mọi tên app có thể mang trên màn hình Gần đây. */
class AppRow(val pkg: String, val label: String, val labels: List<String>, val icon: Drawable, val lastUsed: Long)

/** Tên app cho các trang chọn app; hình tải sau, chỉ khi dòng đó hiện ra. */
class AppName(val pkg: String, val label: String)

class Snapshot(val rows: List<AppRow>, val behind: String?)

/** Đọc danh sách app và app mở gần đây. Gọi ở luồng nền. */
object RecentApps {
    const val WINDOW_MS = 24 * 60 * 60 * 1000L
    private const val LIMIT = 24

    private class Looks(val label: String, val labels: List<String>, val icon: Drawable)

    private val cache = LruCache<String, Looks>(64)
    private var cacheLocales: LocaleList? = null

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

    private fun handlers(context: Context, category: String, pkg: String? = null): List<ResolveInfo> =
        context.packageManager.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(category).setPackage(pkg), 0)

    /** Các gói có thể vẽ màn hình Gần đây: mọi màn hình chính và giao diện hệ thống. */
    fun homePackages(context: Context): Set<String> =
        // App Cài đặt cũng khai báo một màn hình chính dự phòng, với độ ưu tiên âm.
        handlers(context, Intent.CATEGORY_HOME).filter { it.priority >= 0 }.map { it.activityInfo.packageName }.toSet() + "com.android.systemui"

    /** Các lần app lên trước màn hình trong [span] mili giây gần nhất. */
    private fun uses(context: Context, span: Long): List<Use> {
        val now = System.currentTimeMillis()
        val out = ArrayList<Use>()
        val events = context.getSystemService(UsageStatsManager::class.java).queryEvents(now - span, now) ?: return out
        val e = UsageEvents.Event()
        while (events.hasNextEvent()) {
            events.getNextEvent(e)
            // ACTIVITY_RESUMED (Android 10+) có cùng giá trị với MOVE_TO_FOREGROUND.
            @Suppress("DEPRECATION")
            if (e.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND) out += Use(e.packageName, e.timeStamp)
        }
        return out
    }

    /** App vừa lên trước màn hình trong [span] gần nhất, null nếu không có gì mới. */
    fun latest(context: Context, span: Long): String? = uses(context, span).lastOrNull()?.pkg

    fun load(context: Context, closedAt: Map<String, Long>, hidden: Set<String>): Snapshot {
        val uses = uses(context, WINDOW_MS)
        val home = homePackages(context)
        val apps = handlers(context, Intent.CATEGORY_LAUNCHER).associateBy { it.activityInfo.packageName }
        val order = RecentOrder.order(uses, apps.keys - home - context.packageName - hidden, closedAt, LIMIT)
        val rows = order.mapNotNull { use -> apps[use.pkg]?.let { row(context, it, use.time) } }
        return Snapshot(rows, RecentOrder.behind(uses, context.packageName)?.takeIf { it in apps && it !in home })
    }

    /** Một app theo tên gói, null nếu đã gỡ. */
    fun one(context: Context, pkg: String): AppRow? = handlers(context, Intent.CATEGORY_LAUNCHER, pkg).firstOrNull()?.let { row(context, it, 0) }

    fun icon(context: Context, pkg: String): Drawable? = one(context, pkg)?.icon

    /** Mọi app mở được, xếp theo tên. */
    fun all(context: Context): List<AppName> {
        val collator = java.text.Collator.getInstance(Lang.locale(context))
        return handlers(context, Intent.CATEGORY_LAUNCHER)
            .filter { it.activityInfo.packageName != context.packageName }
            .distinctBy { it.activityInfo.packageName }
            .map { AppName(it.activityInfo.packageName, it.loadLabel(context.packageManager).toString()) }
            .sortedWith { a, b -> collator.compare(a.label, b.label) }
    }

    private fun row(context: Context, info: ResolveInfo, time: Long): AppRow {
        val pkg = info.activityInfo.packageName
        val locales = context.resources.configuration.locales
        synchronized(this) {
            if (cacheLocales != locales) {
                cacheLocales = locales
                cache.evictAll()
            }
        }
        val look = cache[pkg] ?: read(context, info).also { cache.put(pkg, it) }
        return AppRow(pkg, look.label, look.labels, look.icon, time)
    }

    private fun read(context: Context, info: ResolveInfo): Looks {
        val pm = context.packageManager
        val label = info.loadLabel(pm).toString()
        val app = info.activityInfo.applicationInfo.loadLabel(pm).toString()
        return Looks(label, (listOf(label, app) + systemLabels(context, info)).distinct(), info.loadIcon(pm))
    }

    /** Tên app theo ngôn ngữ của máy, cần khi Tabside đang dùng ngôn ngữ khác. */
    private fun systemLabels(context: Context, info: ResolveInfo): List<String> {
        val system = Lang.system(context)
        if (system.isEmpty || system[0] == Lang.locale(context)) return emptyList()
        return try {
            val config = Configuration(context.resources.configuration).apply { setLocales(system) }
            val other = context.createPackageContext(info.activityInfo.packageName, 0).createConfigurationContext(config)
            listOf(info.activityInfo.labelRes, info.activityInfo.applicationInfo.labelRes).filter { it != 0 }.map { other.getString(it) }
        } catch (_: PackageManager.NameNotFoundException) {
            emptyList()
        } catch (_: android.content.res.Resources.NotFoundException) {
            emptyList()
        }
    }

    fun launchIntent(context: Context, pkg: String): Intent? =
        context.packageManager.getLaunchIntentForPackage(pkg)
            ?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
}
