package vn.namapp.tabside

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.format.DateUtils
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import android.window.OnBackInvokedDispatcher
import java.util.concurrent.Executors

/** Danh sách app mở gần đây. */
class SidebarActivity : Activity() {
    private lateinit var prefs: Prefs
    private lateinit var panel: View
    private lateinit var list: LinearLayout
    private var rows: List<AppRow> = emptyList()
    private var behind: String? = null
    private var kept: Set<String> = emptySet()
    private val main = Handler(Looper.getMainLooper())

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        prefs = Prefs(this)
        kept = prefs.kept
        setContentView(R.layout.sidebar)
        panel = findViewById(R.id.panel)
        list = findViewById(R.id.list)
        setUpPanel()
        findViewById<View>(R.id.scrim).setOnClickListener { leave() }
        findViewById<View>(R.id.close_all).setOnClickListener { closeAll() }
        findViewById<View>(R.id.settings).setOnClickListener {
            startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            leave()
        }
        val tall = resources.configuration.screenHeightDp >= 700
        findViewById<TextView>(R.id.ad_box).apply {
            layoutParams.height = dp(if (tall) 100 else 50)
            text = getString(R.string.ad_slot, if (tall) 100 else 50)
        }
        if (Build.VERSION.SDK_INT >= 33) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT) { leave() }
        }
        CloseQueue.attach(this)
        load()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        load()
    }

    override fun onStart() {
        super.onStart()
        HandleService.sidebarShown = true
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) CloseQueue.seen()
    }

    override fun onStop() {
        super.onStop()
        HandleService.sidebarShown = false
        if (!isFinishing && !isChangingConfigurations) finish()
    }

    override fun onDestroy() {
        CloseQueue.detach(this)
        super.onDestroy()
    }

    /** Android 12 trở xuống; từ Android 13 dùng OnBackInvokedCallback ở onCreate. */
    @SuppressLint("GestureBackNavigation")
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() = leave()

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    private fun setUpPanel() {
        val left = prefs.left
        (panel.layoutParams as FrameLayout.LayoutParams).gravity = if (left) Gravity.LEFT else Gravity.RIGHT
        val r = dp(22).toFloat()
        panel.background = GradientDrawable().apply {
            setColor(getColor(R.color.surface))
            cornerRadii = if (left) floatArrayOf(0f, 0f, r, r, r, r, 0f, 0f) else floatArrayOf(r, r, 0f, 0f, 0f, 0f, r, r)
        }
        // Tránh tai thỏ, thanh trạng thái và thanh điều hướng.
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false)
            panel.setOnApplyWindowInsetsListener { v, insets ->
                val b = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                v.setPadding(if (left) b.left else 0, b.top, if (left) 0 else b.right, b.bottom)
                insets
            }
        } else {
            @Suppress("DEPRECATION")
            run {
                window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
                    View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                panel.setOnApplyWindowInsetsListener { v, insets ->
                    v.setPadding(if (left) insets.systemWindowInsetLeft else 0, insets.systemWindowInsetTop, if (left) 0 else insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
                    insets
                }
            }
        }
        // Mở lại sau khi đóng app thì đứng yên, không trượt vào lần nữa.
        if (!intent.hasExtra(EXTRA_BEHIND)) {
            panel.translationX = dp(if (left) -332 else 332).toFloat()
            panel.animate().translationX(0f).setDuration(160).start()
        }
    }

    // --- Danh sách -----------------------------------------------------------------------------------------------

    private fun load() {
        if (!RecentApps.allowed(this)) {
            showMessage(null, R.string.need_usage, true)
            return
        }
        val closed = prefs.closedAt
        val app = applicationContext
        background.execute {
            val snap = RecentApps.load(app, closed)
            main.post { if (!isDestroyed) show(snap) }
        }
    }

    private fun show(snap: Snapshot) {
        behind = intent.getStringExtra(EXTRA_BEHIND)?.ifEmpty { null } ?: snap.behind
        rows = snap.rows
        list.removeAllViews()
        val now = System.currentTimeMillis()
        for (row in rows) list.addView(view(row, now))
        refreshHead()
    }

    private fun view(row: AppRow, now: Long): View {
        val v = layoutInflater.inflate(R.layout.row_app, list, false) as SwipeRow
        v.tag = row.pkg
        v.findViewById<ImageView>(R.id.icon).setImageDrawable(row.icon)
        v.findViewById<TextView>(R.id.name).text = row.label
        v.findViewById<ImageButton>(R.id.close).apply {
            contentDescription = getString(R.string.close_app, row.label)
            setOnClickListener { v.leave() }
        }
        v.onSwiped = { close(row, v) }
        v.setOnClickListener { open(row) }
        v.setOnLongClickListener {
            toggleKept(row, v, now)
            true
        }
        sub(row, v, now)
        return v
    }

    private fun sub(row: AppRow, v: View, now: Long) {
        val keep = row.pkg in kept
        v.findViewById<TextView>(R.id.sub).apply {
            text = if (keep) getString(R.string.always_kept) else ago(row.lastUsed, now)
            setCompoundDrawablesRelativeWithIntrinsicBounds(if (keep) R.drawable.ic_lock else 0, 0, 0, 0)
        }
    }

    private fun ago(time: Long, now: Long): CharSequence =
        if (now - time < DateUtils.MINUTE_IN_MILLIS) getText(R.string.just_now) else DateUtils.getRelativeTimeSpanString(time, now, DateUtils.MINUTE_IN_MILLIS)

    private fun toggleKept(row: AppRow, v: View, now: Long) {
        kept = if (row.pkg in kept) kept - row.pkg else kept + row.pkg
        prefs.kept = kept
        v.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
        sub(row, v, now)
        refreshHead()
    }

    private fun refreshHead() {
        val keptHere = rows.count { it.pkg in kept }
        val apps = resources.getQuantityString(R.plurals.apps, rows.size, rows.size)
        findViewById<TextView>(R.id.count).text = if (keptHere > 0) getString(R.string.kept_suffix, apps, keptHere) else apps
        findViewById<View>(R.id.close_all).visibility = if (rows.size > keptHere) View.VISIBLE else View.GONE
        if (rows.isEmpty()) showMessage(R.string.empty_title, R.string.empty_text, false) else hideMessage()
    }

    /** Màn trống không hiện quảng cáo: chính sách AdMob cấm quảng cáo khi không có nội dung. */
    private fun showMessage(title: Int?, text: Int, action: Boolean) {
        findViewById<View>(R.id.empty).visibility = View.VISIBLE
        findViewById<TextView>(R.id.empty_title).apply {
            visibility = if (title == null) View.GONE else View.VISIBLE
            title?.let(::setText)
        }
        findViewById<TextView>(R.id.empty_text).setText(text)
        findViewById<View>(R.id.empty_action).apply {
            visibility = if (action) View.VISIBLE else View.GONE
            setOnClickListener {
                startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                finish()
            }
        }
        findViewById<View>(R.id.head).visibility = View.GONE
        findViewById<View>(R.id.ad).visibility = View.GONE
    }

    private fun hideMessage() {
        findViewById<View>(R.id.empty).visibility = View.GONE
        findViewById<View>(R.id.head).visibility = View.VISIBLE
        findViewById<View>(R.id.ad).visibility = View.VISIBLE
    }

    // --- Mở và đóng app -----------------------------------------------------------------------------------------

    private fun open(row: AppRow) {
        if (!CloseQueue.leaving(row.pkg)) RecentApps.launchIntent(this, row.pkg)?.let(::startActivity)
        finish()
    }

    private fun close(row: AppRow, v: View) {
        (v.parent as? ViewGroup)?.removeView(v)
        rows = rows.filter { it.pkg != row.pkg }
        refreshHead()
        send(listOf(row), rows.isEmpty())
    }

    private fun closeAll() {
        val going = rows.filter { it.pkg !in kept }
        if (going.isEmpty()) return
        val all = going.size == rows.size
        var delay = 1L
        for (i in 0 until list.childCount) {
            val v = list.getChildAt(i) as? SwipeRow ?: continue
            if (v.tag in kept) continue
            v.onSwiped = { v.visibility = View.GONE }
            v.leave(delay)
            delay += 22
        }
        list.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
        main.postDelayed({
            rows = rows - going.toSet()
            refreshHead()
            send(going, all)
        }, delay + 150)
    }

    private fun send(going: List<AppRow>, all: Boolean) {
        if (CloseQueue.add(going.map { Target(it.pkg, it.labels) }, all, behind)) return
        prefs.markClosed(going.map { it.pkg })
        if (!prefs.saidHiddenOnly) {
            prefs.saidHiddenOnly = true
            Toast.makeText(this, R.string.hidden_only, Toast.LENGTH_LONG).show()
        }
    }

    private fun leave() {
        CloseQueue.leaving(null)
        if (isFinishing) return
        val out = dp(if (prefs.left) -332 else 332).toFloat()
        panel.animate().translationX(out).setDuration(120).withEndAction { finishQuietly() }.start()
        findViewById<View>(R.id.scrim).animate().alpha(0f).setDuration(120).start()
    }

    fun finishQuietly() {
        finish()
        @Suppress("DEPRECATION")
        overridePendingTransition(0, 0)
    }

    companion object {
        /** App nằm dưới sidebar khi mở lại sau lúc đóng app; rỗng là màn hình chính. */
        const val EXTRA_BEHIND = "behind"
        private val background = Executors.newSingleThreadExecutor()
    }
}
