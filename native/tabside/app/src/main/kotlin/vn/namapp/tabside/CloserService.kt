package vn.namapp.tabside

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Path
import android.graphics.Rect
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

class Target(val pkg: String, val labels: List<String>)

/** [how]: cách đã đóng được, hoặc lý do chưa đóng được. */
class Outcome(val target: Target, val closed: Boolean, val how: String, val ms: Long)

/**
 * Đóng app bằng đúng thao tác người dùng vẫn làm: mở màn hình Gần đây rồi bấm đóng thẻ app.
 * Chỉ chạy ngay sau khi người dùng bấm đóng trong sidebar; lúc khác không nhận sự kiện nào.
 */
class CloserService : AccessibilityService() {
    private lateinit var thread: HandlerThread
    private lateinit var worker: Handler
    private val main = Handler(Looper.getMainLooper())
    private var homes: Set<String> = emptySet()

    /** Ghi cấu trúc màn hình Gần đây một lần mỗi lần bật, để hỗ trợ từng hãng máy kể cả khi đóng được. */
    private var described = false

    override fun onServiceConnected() {
        thread = HandlerThread("closer").apply { start() }
        worker = Handler(thread.looper)
        instance = this
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) = Unit

    override fun onInterrupt() = Unit

    override fun onUnbind(intent: android.content.Intent?): Boolean {
        instance = null
        if (::thread.isInitialized) thread.quitSafely()
        return super.onUnbind(intent)
    }

    /** [everything]: không giữ lại app nào, nên bấm được nút đóng tất cả của máy. */
    fun close(targets: List<Target>, everything: Boolean, done: (List<Outcome>) -> Unit) {
        worker.post {
            val result = try {
                listen(true)
                session(targets, everything)
            } catch (e: RuntimeException) {
                Report.add(this, "LỖI ${e.javaClass.simpleName}: ${e.message}")
                targets.map { Outcome(it, false, "error", 0) }
            } finally {
                listen(false)
            }
            main.post { done(result) }
        }
    }

    /** Hệ thống chỉ làm mới cây phần tử cho dịch vụ đang nhận sự kiện, nên bật trong lúc đóng app rồi tắt ngay. */
    private fun listen(on: Boolean) {
        val info = serviceInfo ?: return
        info.eventTypes = if (on) {
            AccessibilityEvent.TYPE_WINDOWS_CHANGED or AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED or AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED
        } else {
            0
        }
        serviceInfo = info
        if (on && Build.VERSION.SDK_INT >= 33) clearCache()
    }

    private fun session(targets: List<Target>, everything: Boolean): List<Outcome> {
        homes = RecentApps.homePackages(this)
        val start = SystemClock.uptimeMillis()
        val root = openRecents()
        if (root == null) {
            Report.add(this, "Không thấy màn hình Gần đây. Cửa sổ: ${windows.mapNotNull { it.root?.packageName }.distinct()}")
            screen(anyPackage = true)?.let { Report.add(this, RecentsScreen.describe(it)) }
            return targets.map { Outcome(it, false, "no-recents", elapsed(start)) }
        }
        Report.add(this, "Gần đây mở sau ${elapsed(start)} ms, thẻ: ${RecentsScreen.cards(root)}")
        if (!described) {
            described = true
            Report.add(this, "Cấu trúc màn hình Gần đây:\n" + RecentsScreen.describe(root))
        }
        if (everything && targets.size > 1) clearAll(root, targets)?.let { return it }
        return targets.map { closeOne(it) }
    }

    private fun elapsed(from: Long) = SystemClock.uptimeMillis() - from

    /** Mở màn hình Gần đây nếu chưa mở. Đóng xong app cuối, nhiều máy tự về màn hình chính. */
    private fun openRecents(): UiNode? {
        screen()?.let { return it }
        performGlobalAction(GLOBAL_ACTION_RECENTS)
        settled(3000)?.let { return it }
        // Lần đầu dùng, vài máy hiện mẹo hướng dẫn che hết danh sách: quay lại để tắt mẹo rồi thử tiếp.
        performGlobalAction(GLOBAL_ACTION_BACK)
        settled(1500)?.let { return it }
        performGlobalAction(GLOBAL_ACTION_RECENTS)
        return settled(3000)
    }

    // --- Đóng từng app -------------------------------------------------------------------------------------------

    private fun closeOne(target: Target): Outcome {
        val start = SystemClock.uptimeMillis()
        fun out(closed: Boolean, how: String) = Outcome(target, closed, how, elapsed(start))
        val first = openRecents() ?: return out(false, "no-recents")
        if (find(target) == null) {
            // Chỉ kết luận app không còn khi đọc được các thẻ khác, hoặc chắc chắn không có thẻ nào.
            return if (RecentsScreen.cards(first) == RecentsScreen.Cards.UNREADABLE) out(false, "unreadable") else out(true, "not-in-recents")
        }
        for (way in listOf("action", "swipe-up", "swipe-left", "swipe-right")) {
            val root = openRecents() ?: return out(false, "no-recents")
            val card = RecentsScreen.card(root, target.labels) ?: find(target) ?: return out(true, way)
            val sent = when (way) {
                "action" -> RecentsScreen.closeAction(card)?.let { perform(card, it) } ?: false
                "swipe-up" -> swipe(card, 0, -1, root)
                "swipe-left" -> swipe(card, -1, 0, root)
                else -> swipe(card, 1, 0, root)
            }
            if (sent && gone(target, sure = way == "action")) return out(true, way)
        }
        screen()?.let { Report.add(this, "Chưa đóng được ${target.labels.first()}:\n" + RecentsScreen.describe(it)) }
        return out(false, "stuck")
    }

    /** Tìm thẻ app, cuộn qua hai phía nếu chưa thấy. */
    private fun find(target: Target): UiNode? {
        var root = screen() ?: return null
        RecentsScreen.card(root, target.labels)?.let { return it }
        for (direction in listOf(RecentsScreen.ACTION_SCROLL_FORWARD, RecentsScreen.ACTION_SCROLL_BACKWARD)) {
            var left = MAX_SCROLLS
            while (left-- > 0) {
                root = scroll(root, direction) ?: break
                RecentsScreen.card(root, target.labels)?.let { return it }
            }
        }
        return null
    }

    private fun scroll(root: UiNode, direction: Int): UiNode? {
        val scroller = RecentsScreen.scroller(root, direction) ?: return null
        if (!perform(scroller, direction)) return null
        SystemClock.sleep(320)
        return screen()
    }

    /** Vuốt có thể vô tình mở app hoặc chỉ cuộn danh sách, nên khi không [sure] thì tìm lại lần nữa rồi mới tin. */
    private fun gone(target: Target, sure: Boolean): Boolean {
        val end = SystemClock.uptimeMillis() + 1000
        while (SystemClock.uptimeMillis() < end) {
            SystemClock.sleep(POLL)
            val root = screen()
            if (root == null || RecentsScreen.card(root, target.labels) == null) {
                if (sure) return true
                SystemClock.sleep(300)
                return openRecents() != null && find(target) == null
            }
        }
        return false
    }

    // --- Đóng tất cả ---------------------------------------------------------------------------------------------

    private fun clearAll(first: UiNode, targets: List<Target>): List<Outcome>? {
        val start = SystemClock.uptimeMillis()
        fun click(button: UiNode): Boolean {
            if (!perform(button, AccessibilityNodeInfo.ACTION_CLICK)) return false
            val end = SystemClock.uptimeMillis() + 2000
            while (SystemClock.uptimeMillis() < end) {
                SystemClock.sleep(POLL)
                val now = screen()
                if (now == null || RecentsScreen.cards(now) == RecentsScreen.Cards.NONE) return true
            }
            return false
        }
        fun done() = targets.map { Outcome(it, true, "clear-all", elapsed(start)) }
        val button = RecentsScreen.clearAll(first)
        if (button?.visible == true) return if (click(button)) done() else null
        // Máy Pixel để nút này ở cuối danh sách: cuộn dồn một mạch tới cuối, không dừng ở từng thẻ.
        for (direction in listOf(RecentsScreen.ACTION_SCROLL_FORWARD, RecentsScreen.ACTION_SCROLL_BACKWARD)) {
            val scroller = screen()?.let { RecentsScreen.scroller(it, direction) } ?: continue
            var left = MAX_FLINGS
            while (left-- > 0 && perform(scroller, direction)) SystemClock.sleep(25)
            val end = SystemClock.uptimeMillis() + 1200
            while (SystemClock.uptimeMillis() < end) {
                SystemClock.sleep(POLL)
                val found = screen()?.let { RecentsScreen.clearAll(it) }
                if (found?.visible == true) return if (click(found)) done() else null
            }
        }
        return null
    }

    // --- Đọc và chạm màn hình ------------------------------------------------------------------------------------

    /** Chờ màn hình Gần đây hiện ra, có thẻ và đứng yên. Hết giờ mà vẫn không có thẻ thì coi như danh sách trống. */
    private fun settled(timeout: Long): UiNode? {
        val end = SystemClock.uptimeMillis() + timeout
        var emptyUntil = 0L
        var before = ""
        while (SystemClock.uptimeMillis() < end) {
            SystemClock.sleep(POLL)
            val root = screen() ?: continue
            val now = root.all().filter { it.visible && it.area > 0 }.joinToString { "${it.left},${it.top},${it.right}" }
            if (now == before) {
                // Tên app nạp sau khung thẻ một chút.
                if (RecentsScreen.cards(root) == RecentsScreen.Cards.READABLE) return root
                if (emptyUntil == 0L) emptyUntil = SystemClock.uptimeMillis() + 1500
                if (SystemClock.uptimeMillis() > emptyUntil) return root
            }
            before = now
        }
        return screen()
    }

    /** Khung danh sách Gần đây. Bỏ qua thanh điều hướng, thanh trạng thái và mọi thứ của màn hình chính nằm ngoài khung. */
    private fun screen(anyPackage: Boolean = false): UiNode? {
        val m = resources.displayMetrics
        val min = m.widthPixels.toLong() * m.heightPixels * 4 / 10
        return windows.asSequence()
            .mapNotNull { it.root }
            .filter { anyPackage || it.packageName?.toString() in homes }
            .map { snapshot(it) }
            .filter { it.area >= min }
            .firstNotNullOfOrNull { if (anyPackage) it else RecentsScreen.scope(it) }
    }

    private fun snapshot(root: AccessibilityNodeInfo): UiNode {
        var budget = 1500
        val box = Rect()
        fun copy(n: AccessibilityNodeInfo, depth: Int): UiNode {
            budget--
            val children = if (depth > 30) emptyList() else (0 until n.childCount).mapNotNull { i ->
                if (budget <= 0) null else n.getChild(i)?.let { copy(it, depth + 1) }
            }
            n.getBoundsInScreen(box)
            return UiNode(
                id = n.viewIdResourceName.orEmpty(),
                text = n.text?.toString().orEmpty(),
                desc = n.contentDescription?.toString().orEmpty(),
                left = box.left, top = box.top, right = box.right, bottom = box.bottom,
                visible = n.isVisibleToUser,
                clickable = n.isClickable,
                actions = n.actionList.associate { it.id to it.label?.toString().orEmpty() },
                children = children,
                source = n,
            )
        }
        return copy(root, 0)
    }

    private fun perform(n: UiNode, action: Int) = (n.source as? AccessibilityNodeInfo)?.performAction(action) ?: false

    private fun swipe(card: UiNode, dx: Int, dy: Int, root: UiNode): Boolean {
        // Chạm vào phần thẻ đang nằm trong màn hình.
        val x = (maxOf(card.left, root.left) + minOf(card.right, root.right)) / 2f
        val y = (maxOf(card.top, root.top) + minOf(card.bottom, root.bottom)) / 2f
        val toX = when (dx) { -1 -> root.left + 4f; 1 -> root.right - 4f; else -> x }
        val toY = if (dy < 0) root.top + 4f else y
        if (x < 0 || y < 0 || card.height < root.height / 10) return false
        val path = Path().apply {
            moveTo(x, y)
            lineTo(toX, toY)
        }
        val gesture = GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(path, 0, 130)).build()
        val latch = CountDownLatch(1)
        var completed = false
        val callback = object : GestureResultCallback() {
            override fun onCompleted(g: GestureDescription?) {
                completed = true
                latch.countDown()
            }

            override fun onCancelled(g: GestureDescription?) = latch.countDown()
        }
        if (!dispatchGesture(gesture, callback, main)) return false
        latch.await(1200, TimeUnit.MILLISECONDS)
        return completed
    }

    companion object {
        private const val POLL = 80L
        private const val MAX_SCROLLS = 10
        private const val MAX_FLINGS = 40

        @Volatile
        var instance: CloserService? = null
            private set
    }
}
