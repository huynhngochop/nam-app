package vn.namapp.tabside

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.View
import android.view.WindowInsets
import android.widget.LinearLayout
import android.widget.RadioGroup
import android.widget.Switch
import android.widget.TextView

/** Màn cài đặt của bản thử: bật mũi tên, cấp quyền và lấy báo cáo kết quả. */
class MainActivity : Activity() {
    private lateinit var prefs: Prefs
    private lateinit var enabled: Switch

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        prefs = Prefs(this)
        setContentView(R.layout.main)
        findViewById<View>(R.id.scroll).setOnApplyWindowInsetsListener { v, insets ->
            if (Build.VERSION.SDK_INT >= 30) {
                val b = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                v.setPadding(b.left, b.top, b.right, b.bottom)
            }
            insets
        }
        if (Build.VERSION.SDK_INT >= 30) window.setDecorFitsSystemWindows(false)

        enabled = findViewById(R.id.enabled)
        enabled.setOnClickListener { setEnabled(enabled.isChecked) }
        findViewById<RadioGroup>(R.id.side).apply {
            check(if (prefs.left) R.id.left else R.id.right)
            setOnCheckedChangeListener { _, id ->
                prefs.left = id == R.id.left
                HandleService.sync(this@MainActivity)
            }
        }
        findViewById<View>(R.id.app_info).setOnClickListener { go(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, true) }
        findViewById<View>(R.id.share).setOnClickListener { share() }
        findViewById<View>(R.id.clear).setOnClickListener {
            Report.clear(this)
            refresh()
        }
    }

    override fun onResume() {
        super.onResume()
        HandleService.sync(this)
        refresh()
    }

    private fun setEnabled(on: Boolean) {
        prefs.enabled = on
        if (on && !Settings.canDrawOverlays(this)) {
            go(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, true)
            return
        }
        if (on && Build.VERSION.SDK_INT >= 33) requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
        HandleService.sync(this)
    }

    private fun refresh() {
        enabled.isChecked = prefs.enabled && Settings.canDrawOverlays(this)
        val closer = closerOn()
        val box = findViewById<LinearLayout>(R.id.permissions)
        box.removeAllViews()
        permission(box, R.string.perm_overlay, R.string.perm_overlay_text, Settings.canDrawOverlays(this)) { go(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, true) }
        permission(box, R.string.perm_usage, R.string.perm_usage_text, RecentApps.allowed(this)) { go(Settings.ACTION_USAGE_ACCESS_SETTINGS, true) }
        permission(box, R.string.perm_closer, R.string.perm_closer_text, closer) { explainCloser() }
        // Android 13+ khoá Trợ năng với app cài từ file APK cho tới khi người dùng cho phép.
        findViewById<View>(R.id.restricted).visibility = if (Build.VERSION.SDK_INT >= 33 && !closer) View.VISIBLE else View.GONE
        findViewById<TextView>(R.id.results).text = Report.read(this).ifEmpty { getString(R.string.report_empty) }
    }

    private fun permission(box: LinearLayout, name: Int, text: Int, on: Boolean, action: () -> Unit) {
        val row = layoutInflater.inflate(R.layout.row_permission, box, false)
        row.findViewById<TextView>(R.id.name).setText(name)
        row.findViewById<TextView>(R.id.sub).setText(text)
        row.findViewById<TextView>(R.id.action).apply {
            setText(if (on) R.string.perm_on else R.string.perm_turn_on)
            contentDescription = "${getText(name)}: $text"
            if (on) {
                background = null
                setTextColor(getColor(R.color.ok))
                isClickable = false
            } else {
                setOnClickListener { action() }
            }
        }
        box.addView(row)
    }

    private fun closerOn(): Boolean {
        if (CloserService.instance != null) return true
        val on = Settings.Secure.getString(contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES).orEmpty()
        val me = ComponentName(this, CloserService::class.java)
        return on.split(':').any { ComponentName.unflattenFromString(it) == me }
    }

    /** Google Play yêu cầu giải thích riêng và được đồng ý trước khi mở cài đặt Trợ năng. */
    private fun explainCloser() {
        AlertDialog.Builder(this)
            .setTitle(R.string.disclosure_title)
            .setMessage(R.string.disclosure_text)
            .setPositiveButton(R.string.agree) { _, _ -> go(Settings.ACTION_ACCESSIBILITY_SETTINGS, false) }
            .setNegativeButton(R.string.not_now, null)
            .show()
    }

    /** Vài máy không nhận tên gói kèm theo thì mở trang chung. */
    private fun go(action: String, withPackage: Boolean) {
        val intent = Intent(action)
        if (withPackage) intent.data = Uri.fromParts("package", packageName, null)
        try {
            startActivity(intent)
        } catch (_: ActivityNotFoundException) {
            startActivity(Intent(action))
        }
    }

    private fun share() {
        val text = Report.device(this) + "\n" + Report.read(this).ifEmpty { getString(R.string.report_empty) }
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
        startActivity(Intent.createChooser(send, getString(R.string.report)))
    }
}
