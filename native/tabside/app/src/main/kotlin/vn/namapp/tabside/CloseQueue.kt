package vn.namapp.tabside

import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper

/**
 * Gom các app vừa đóng trong sidebar rồi mở màn hình Gần đây một lần, thay vì nhấp nháy mỗi lần bấm.
 * Mọi hàm gọi ở luồng chính.
 */
object CloseQueue {
    private const val WAIT_MS = 500L
    private const val REOPEN_MS = 1500L

    /** Sau khi đóng xong thì đi đâu. */
    private sealed interface Next {
        data object Sidebar : Next
        data object Stay : Next
        class Open(val pkg: String) : Next
    }

    private val main = Handler(Looper.getMainLooper())
    private val pending = LinkedHashMap<String, Target>()
    private var everything = false
    private var behind: String? = null
    private var next: Next = Next.Sidebar
    private var sidebar: SidebarActivity? = null
    private var busy = false
    private val fire = Runnable { run() }
    private var retry = Runnable {}

    fun attach(activity: SidebarActivity) {
        sidebar = activity
        next = Next.Sidebar
    }

    /** Sidebar đã lên trước màn hình. */
    fun seen() {
        main.removeCallbacks(retry)
    }

    fun detach(activity: SidebarActivity) {
        if (sidebar === activity) sidebar = null
    }

    /** False khi chưa bật Trợ năng: chỉ ẩn khỏi danh sách được. */
    fun add(targets: List<Target>, all: Boolean, behindApp: String?): Boolean {
        if (CloserService.instance == null) return false
        for (t in targets) pending[t.pkg] = t
        everything = all
        behind = behindApp
        main.removeCallbacks(fire)
        main.postDelayed(fire, WAIT_MS)
        return true
    }

    /** Người dùng tự thu sidebar lại hoặc mở app khác trong lúc chờ. True: việc mở app sẽ làm sau khi đóng xong. */
    fun leaving(openPkg: String?): Boolean {
        if (pending.isEmpty()) return false
        next = if (openPkg == null) Next.Stay else Next.Open(openPkg)
        main.removeCallbacks(fire)
        main.post(fire)
        return openPkg != null
    }

    private fun run() {
        val service = CloserService.instance ?: return
        if (busy || pending.isEmpty()) return
        busy = true
        val targets = pending.values.toList()
        val all = everything
        val then = next
        pending.clear()
        everything = false
        next = Next.Sidebar
        // Sidebar rời đi trước để không tự hiện thành một thẻ trong màn hình Gần đây.
        sidebar?.finishQuietly()
        HandleService.hide(HandleService.CLOSING, true)
        service.close(targets, all) { outcomes ->
            busy = false
            HandleService.hide(HandleService.CLOSING, false)
            for (o in outcomes) Report.add(service, "${if (o.closed) "ĐÓNG" else "CHƯA"} ${o.target.labels.first()} | ${o.how} | ${o.ms} ms")
            Report.add(service, "XONG ${outcomes.count { it.closed }}/${outcomes.size}")
            Prefs(service).markClosed(outcomes.filter { it.closed }.map { it.target.pkg })
            goBack(service, then, outcomes.filter { it.closed }.map { it.target.pkg }.toSet(), if (outcomes.size > 1) outcomes.count { it.closed } else 0)
            if (pending.isNotEmpty()) main.post(fire)
        }
    }

    private fun goBack(context: Context, then: Next, closed: Set<String>, count: Int) {
        val under = (then as? Next.Open)?.pkg ?: behind?.takeIf { it !in closed }
        val intent = under?.let { RecentApps.launchIntent(context, it) }
            ?: Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        if (then != Next.Sidebar) return
        val again = Intent(context, SidebarActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION)
            .putExtra(SidebarActivity.EXTRA_BEHIND, under.orEmpty())
            .putExtra(SidebarActivity.EXTRA_CLOSED, count)
        // Màn hình Gần đây đang chạy hiệu ứng có thể che mất sidebar: chưa thấy lên thì gọi lại một lần.
        main.removeCallbacks(retry)
        retry = Runnable { context.startActivity(again) }
        main.postDelayed(retry, REOPEN_MS)
        context.startActivity(again)
    }
}
