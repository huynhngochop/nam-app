package vn.namapp.tabside

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.widget.FrameLayout
import android.widget.Toast
import android.window.OnBackInvokedDispatcher
import java.util.concurrent.Executors

/** Danh sách app mở gần đây, mở từ mũi tên. */
class SidebarActivity : Activity(), SidebarPanel.Host {
    private lateinit var prefs: Prefs
    private lateinit var ui: Ui
    private lateinit var panel: SidebarPanel
    private lateinit var scrim: View
    private var rows: List<AppRow> = emptyList()
    private var behind: String? = null
    private var settled = false
    private var loaded = false
    private val main = Handler(Looper.getMainLooper())

    override fun attachBaseContext(base: Context) = super.attachBaseContext(Lang.wrap(base))

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        prefs = Prefs(this)
        ui = Ui(this, Look.of(this, prefs))
        val left = prefs.left
        panel = SidebarPanel(ui, left, this)
        scrim = View(this).apply {
            setBackgroundColor(Look.SCRIM)
            contentDescription = getText(R.string.hide_sidebar)
            setOnClickListener { leave() }
        }
        setContentView(
            FrameLayout(this).apply {
                addView(scrim, FrameLayout.LayoutParams(FILL, FILL))
                addView(panel, FrameLayout.LayoutParams(ui.dp(SidebarPanel.WIDTH), FILL, if (left) Gravity.LEFT else Gravity.RIGHT))
            },
        )
        fitInsets(left)
        if (Build.VERSION.SDK_INT >= 33) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT) { back() }
        }
        CloseQueue.attach(this)
        // Mở lại sau khi đóng app thì đứng yên, không trượt vào lần nữa.
        if (intent.hasExtra(EXTRA_BEHIND)) {
            settled = true
        } else {
            panel.translationX = offscreen()
            panel.animate().translationX(0f).setDuration(160).withEndAction {
                settled = true
                showAd()
            }.start()
        }
        load()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        load()
    }

    override fun onStart() {
        super.onStart()
        HandleService.hide(HandleService.SIDEBAR, true)
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) CloseQueue.seen()
    }

    override fun onStop() {
        super.onStop()
        HandleService.hide(HandleService.SIDEBAR, false)
        if (!isFinishing && !isChangingConfigurations) finish()
    }

    override fun onDestroy() {
        CloseQueue.detach(this)
        Ads.detach(this, Ads.Place.SIDEBAR)
        super.onDestroy()
    }

    /** Android 12 trở xuống; từ Android 13 dùng OnBackInvokedCallback ở onCreate. */
    @SuppressLint("GestureBackNavigation")
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() = back()

    private fun back() {
        if (!panel.closeMenu()) leave()
    }

    private fun offscreen() = ui.dp(if (prefs.left) -SidebarPanel.WIDTH else SidebarPanel.WIDTH).toFloat()

    /** Tránh tai thỏ, thanh trạng thái và thanh điều hướng. */
    private fun fitInsets(left: Boolean) {
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false)
            panel.setOnApplyWindowInsetsListener { _, insets ->
                val b = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                panel.setInsets(if (left) b.left else 0, b.top, if (left) 0 else b.right, b.bottom)
                insets
            }
        } else {
            @Suppress("DEPRECATION")
            run {
                window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
                    View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                panel.setOnApplyWindowInsetsListener { _, i ->
                    panel.setInsets(if (left) i.systemWindowInsetLeft else 0, i.systemWindowInsetTop, if (left) 0 else i.systemWindowInsetRight, i.systemWindowInsetBottom)
                    i
                }
            }
        }
    }

    // --- Danh sách -----------------------------------------------------------------------------------------------

    private fun load() {
        if (!RecentApps.allowed(this)) {
            panel.show(emptyList(), null)
            panel.message(null, R.string.need_usage, R.string.open_settings) {
                startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                finish()
            }
            return
        }
        val closed = prefs.closedAt
        val hidden = prefs.hidden
        val pins = prefs.pins
        val app = this
        background.execute {
            val snap = RecentApps.load(app, closed, hidden)
            val pinned = pins.mapNotNull { RecentApps.one(app, it) }
            main.post { if (!isDestroyed) show(snap, pinned) }
        }
    }

    private fun show(snap: Snapshot, pinned: List<AppRow>) {
        behind = intent.getStringExtra(EXTRA_BEHIND)?.ifEmpty { null } ?: snap.behind
        rows = snap.rows
        val now = System.currentTimeMillis()
        val kept = prefs.kept
        panel.show(
            rows.map { PanelItem(it.pkg, it.label, it.icon, Lang.ago(this, it.lastUsed, now), it.pkg in kept) },
            pinned.map { PanelPin(it.pkg, it.label, it.icon) },
            intent.getIntExtra(EXTRA_CLOSED, 0),
        )
        loaded = true
        showAd()
    }

    /** Quảng cáo chỉ vào sau khi sidebar đã đứng yên và có danh sách, để mở nhanh và khó chạm nhầm. */
    private fun showAd() {
        if (settled && loaded && rows.isNotEmpty() && panel.ad.childCount == 0) {
            Ads.attach(this, panel.ad, Ads.Place.SIDEBAR, ui, SidebarPanel.WIDTH)
        }
    }

    // --- Việc người dùng yêu cầu ---------------------------------------------------------------------------------

    override fun open(id: String) {
        if (!CloseQueue.leaving(id)) RecentApps.launchIntent(this, id)?.let(::startActivity)
        finish()
    }

    override fun openPin(id: String) = open(id)

    override fun addPin() = openPage(MainActivity.Page.PINS)

    override fun settings() = openPage(MainActivity.Page.HOME)

    private fun openPage(page: MainActivity.Page) {
        CloseQueue.leaving(null)
        startActivity(
            Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra(MainActivity.EXTRA_PAGE, page.name),
        )
        finish()
    }

    override fun close(ids: List<String>, all: Boolean) {
        val going = rows.filter { it.pkg in ids }
        rows = rows - going.toSet()
        if (CloseQueue.add(going.map { Target(it.pkg, it.labels) }, all, behind)) return
        prefs.markClosed(ids)
        if (!prefs.saidHiddenOnly) {
            prefs.saidHiddenOnly = true
            Toast.makeText(this, R.string.hidden_only, Toast.LENGTH_LONG).show()
        }
    }

    override fun menu(id: String): List<SidebarPanel.MenuItem> {
        val kept = id in prefs.kept
        val pinned = id in prefs.pins
        return listOf(
            SidebarPanel.MenuItem(R.string.keep_option, kept) {
                prefs.kept = if (kept) prefs.kept - id else prefs.kept + id
                panel.setKept(id, !kept)
            },
            SidebarPanel.MenuItem(R.string.pin_option, pinned) {
                if (!pinned && prefs.pins.size >= Prefs.MAX_PINS) {
                    Toast.makeText(this, R.string.pins_full, Toast.LENGTH_SHORT).show()
                } else {
                    prefs.pins = if (pinned) prefs.pins - id else prefs.pins + id
                    load()
                }
            },
            SidebarPanel.MenuItem(R.string.hide_option) {
                prefs.hidden = prefs.hidden + id
                rows = rows.filter { it.pkg != id }
                panel.remove(id)
            },
            SidebarPanel.MenuItem(R.string.info_option) {
                startActivity(
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.fromParts("package", id, null))
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                )
                finish()
            },
        )
    }

    private fun leave() {
        CloseQueue.leaving(null)
        if (isFinishing) return
        panel.animate().translationX(offscreen()).setDuration(120).withEndAction { finishQuietly() }.start()
        scrim.animate().alpha(0f).setDuration(120).start()
    }

    fun finishQuietly() {
        finish()
        @Suppress("DEPRECATION")
        overridePendingTransition(0, 0)
    }

    companion object {
        /** App nằm dưới sidebar khi mở lại sau lúc đóng app; rỗng là màn hình chính. */
        const val EXTRA_BEHIND = "behind"

        /** Số app vừa đóng, để ghi "đã đóng 7" thay cho số app còn lại. */
        const val EXTRA_CLOSED = "closed"
        private val background = Executors.newSingleThreadExecutor()
    }
}
