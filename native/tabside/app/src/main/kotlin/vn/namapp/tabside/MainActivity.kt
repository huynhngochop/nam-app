package vn.namapp.tabside

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.window.OnBackInvokedCallback
import android.window.OnBackInvokedDispatcher

/** Cửa sổ chính của Tabside: hướng dẫn lần đầu, trang chính và các trang cài đặt. */
class MainActivity : Activity() {
    enum class Page(val ad: Boolean = true) {
        TRY(false), PERMISSIONS(false), CLOSER(false), HOME, ALIVE, PINS, KEPT, MUTED, HIDDEN, LOOK, LANGUAGE, ABOUT(false), REPORT(false), STORE(false)
    }

    lateinit var prefs: Prefs
        private set
    lateinit var ui: Ui
        private set
    private lateinit var root: LinearLayout
    private lateinit var body: FrameLayout
    private lateinit var ad: FrameLayout
    private val stack = ArrayList<Page>()
    private var backCallback: OnBackInvokedCallback? = null
    private var asked = false

    override fun attachBaseContext(base: Context) = super.attachBaseContext(Lang.wrap(base))

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        prefs = Prefs(this)
        val saved = state?.getStringArrayList(KEY_STACK).orEmpty().mapNotNull(::pageOf)
        if (saved.isNotEmpty()) stack += saved else openFrom(intent)
        dress()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        // Mở lại từ icon thì giữ nguyên trang đang xem, ví dụ khi vừa đi bật quyền rồi quay lại.
        if (stack.isNotEmpty() && pageOf(intent.getStringExtra(EXTRA_PAGE)) == null) return
        stack.clear()
        openFrom(intent)
    }

    override fun onSaveInstanceState(out: Bundle) {
        super.onSaveInstanceState(out)
        out.putStringArrayList(KEY_STACK, ArrayList(stack.map { it.name }))
    }

    private fun pageOf(name: String?) = Page.entries.firstOrNull { it.name == name }

    private fun openFrom(intent: Intent) {
        if (!prefs.onboarded) {
            stack += Page.TRY
            if (canOverlay || canList) stack += Page.PERMISSIONS
            return
        }
        stack += Page.HOME
        pageOf(intent.getStringExtra(EXTRA_PAGE))?.takeIf { it != Page.HOME && it.ordinal > Page.HOME.ordinal }?.let { stack += it }
    }

    override fun onResume() {
        super.onResume()
        HandleService.sync(this)
        render()
        if (prefs.onboarded && !asked) {
            asked = true
            // Màn hình hiện xong mới hỏi đồng ý và khởi động quảng cáo.
            root.postDelayed({ if (!isDestroyed) Ads.askConsent(this) { if (!isDestroyed) showAd() } }, 600)
        }
    }

    override fun onPause() {
        super.onPause()
        HandleService.hide(HandleService.OWN, false)
    }

    /** Rời màn thì nhả banner để nó không nằm trong bộ nhớ; quay lại thì gắn lại ở onResume. */
    override fun onStop() {
        super.onStop()
        Ads.detach(this, Ads.Place.SCREEN)
        ad.removeAllViews()
    }

    /** Trong Tabside, mũi tên chỉ hiện ở trang đang chỉnh nó, và không bao giờ được đè lên quảng cáo ở đáy. */
    private fun placeArrow() {
        val page = stack.last()
        HandleService.hide(HandleService.OWN, (page != Page.HOME && page != Page.LOOK) || prefs.y > 0.7f)
    }

    override fun onDestroy() {
        Ads.detach(this, Ads.Place.SCREEN)
        super.onDestroy()
    }

    /** Dựng lại khung cửa sổ theo bảng màu hiện tại. Gọi lại khi người dùng đổi màu. */
    private fun dress() {
        ui = Ui(this, Look.of(this, prefs))
        Ads.detach(this, Ads.Place.SCREEN)
        body = FrameLayout(this)
        ad = FrameLayout(this).apply { visibility = View.GONE }
        root = with(ui) {
            column {
                setBackgroundColor(look.bg)
                put(body, h = 0, weight = 1f)
                put(ad)
            }
        }
        setContentView(root)
        bars()
    }

    private fun bars() {
        window.decorView.setBackgroundColor(ui.look.bg)
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false)
            val light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
            window.insetsController?.setSystemBarsAppearance(if (ui.look.isDark) 0 else light, light)
            root.setOnApplyWindowInsetsListener { v, insets ->
                val b = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                v.setPadding(b.left, b.top, b.right, b.bottom)
                insets
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = if (ui.look.isDark) 0 else View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
            @Suppress("DEPRECATION")
            window.statusBarColor = ui.look.bg
            @Suppress("DEPRECATION")
            window.navigationBarColor = ui.look.bg
        }
    }

    // --- Chuyển trang --------------------------------------------------------------------------------------------

    fun go(page: Page) {
        stack += page
        render()
    }

    /** Thay toàn bộ các trang đang xếp chồng. */
    fun reset(page: Page) {
        stack.clear()
        stack += page
        render()
    }

    fun back() {
        if (stack.size > 1) {
            stack.removeAt(stack.size - 1)
            render()
        } else {
            finish()
        }
    }

    /** Android 12 trở xuống; từ Android 13 dùng OnBackInvokedCallback. */
    @SuppressLint("GestureBackNavigation")
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() = back()

    /** Chỉ nhận nút quay lại khi còn trang trước, để hệ thống tự xử lý việc rời app. */
    private fun watchBack() {
        if (Build.VERSION.SDK_INT < 33) return
        val need = stack.size > 1
        val now = backCallback
        if (need && now == null) {
            backCallback = OnBackInvokedCallback { back() }.also {
                onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, it)
            }
        } else if (!need && now != null) {
            onBackInvokedDispatcher.unregisterOnBackInvokedCallback(now)
            backCallback = null
        }
    }

    /** Vẽ lại trang hiện tại. Trang không đổi thì giữ nguyên chỗ đang cuộn tới. */
    fun render() {
        val page = stack.last()
        val old = body.getChildAt(0)
        val at = if (old?.tag == page) old.scrollY else 0
        val view = Pages(this).build(page)
        view.tag = page
        body.removeAllViews()
        body.addView(view, FrameLayout.LayoutParams(FILL, FILL))
        if (at > 0) view.post { view.scrollY = at }
        watchBack()
        placeArrow()
        showAd()
    }

    /** Dải quảng cáo cố định ở đáy, không cuộn theo nội dung. */
    private fun showAd() {
        if (!stack.last().ad) {
            ad.visibility = View.GONE
            return
        }
        if (ad.childCount > 0) {
            ad.visibility = View.VISIBLE
        } else {
            ad.post { if (!isDestroyed && ad.childCount == 0) Ads.attach(this, ad, Ads.Place.SCREEN, ui, resources.configuration.screenWidthDp) }
        }
    }

    /** Đổi màu, kiểu mũi tên hoặc nền: vẽ lại cửa sổ và mũi tên ngay. */
    fun restyle() {
        dress()
        render()
        root.requestApplyInsets()
        HandleService.sync(this)
    }

    // --- Quyền ---------------------------------------------------------------------------------------------------

    val canOverlay get() = Settings.canDrawOverlays(this)
    val canList get() = RecentApps.allowed(this)

    val canClose: Boolean
        get() {
            if (CloserService.instance != null) return true
            val on = Settings.Secure.getString(contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES).orEmpty()
            val me = ComponentName(this, CloserService::class.java)
            return on.split(':').any { ComponentName.unflattenFromString(it) == me }
        }

    /** Android 13+ khoá Trợ năng với app cài từ file cho tới khi người dùng cho phép; cài từ Google Play thì không. */
    val needsUnlock: Boolean
        get() = Build.VERSION.SDK_INT >= 33 && !canClose &&
            packageManager.getInstallSourceInfo(packageName).installingPackageName != "com.android.vending"

    fun askOverlay() = settings(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, true)

    fun askUsage() = settings(Settings.ACTION_USAGE_ACCESS_SETTINGS, true)

    fun askCloser() = settings(Settings.ACTION_ACCESSIBILITY_SETTINGS, false)

    fun appInfo() = settings(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, true)

    fun batterySettings() = settings(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS, false)

    fun setArrow(on: Boolean) {
        prefs.enabled = on
        if (on && !canOverlay) {
            askOverlay()
            return
        }
        if (on && Build.VERSION.SDK_INT >= 33) requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
        HandleService.sync(this)
    }

    /** Vài máy không nhận tên gói kèm theo thì mở trang chung. */
    private fun settings(action: String, withPackage: Boolean) {
        val intent = Intent(action)
        if (withPackage) intent.data = Uri.fromParts("package", packageName, null)
        if (!open(intent)) open(Intent(action)) || open(Intent(Settings.ACTION_SETTINGS))
    }

    fun open(intent: Intent): Boolean = try {
        startActivity(intent)
        true
    } catch (_: ActivityNotFoundException) {
        false
    }

    fun shareReport() {
        val text = Report.device(this) + "\n" + Report.read(this).ifEmpty { getString(R.string.report_empty) }
        open(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), getText(R.string.report)))
    }

    companion object {
        const val EXTRA_PAGE = "page"
        private const val KEY_STACK = "stack"
    }
}
