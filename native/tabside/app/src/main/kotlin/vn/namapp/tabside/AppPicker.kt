package vn.namapp.tabside

import android.graphics.Color
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.BaseAdapter
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.TextView
import android.widget.Toast
import java.util.concurrent.Executors
import vn.namapp.tabside.MainActivity.Page
import vn.namapp.tabside.Pages.Companion.topBar

/** Trang chọn app bằng công tắc: app ghim, app giữ lại, app cần tránh, app ẩn khỏi danh sách. */
class AppPicker(private val host: MainActivity, private val page: Page) {
    private val ui = host.ui
    private val look = ui.look
    private val prefs = host.prefs
    private var apps: List<AppName> = emptyList()
    private val chosen = LinkedHashSet<String>(
        when (page) {
            Page.PINS -> prefs.pins
            Page.KEPT -> prefs.kept
            Page.MUTED -> prefs.muted
            else -> prefs.hidden
        },
    )
    private val slots = LinearLayout(host)
    private val count = ui.text("", 13, look.muted)
    private val adapter = Rows()

    val view: View = ListView(host).apply {
        divider = null
        isVerticalScrollBarEnabled = false
        clipToPadding = false
        ui.pad(this, 0, 8, 0, 24)
        addHeaderView(header(), null, false)
        adapter = this@AppPicker.adapter
    }

    init {
        load()
    }

    private fun header() = ui.run {
        column {
            pad(this, 16, 0, 16, 8)
            put(
                topBar(
                    host,
                    when (page) {
                        Page.PINS -> R.string.pins_title
                        Page.KEPT -> R.string.kept_title
                        Page.MUTED -> R.string.mute_title
                        else -> R.string.hidden_title
                    },
                ),
                start = -12,
            )
            put(
                text(
                    when (page) {
                        Page.PINS -> R.string.pins_text
                        Page.KEPT -> R.string.kept_text
                        Page.MUTED -> R.string.mute_text
                        else -> R.string.hidden_text
                    },
                    15, look.muted,
                ),
            )
            if (page == Page.PINS) {
                slots.background = fill(look.surface, 14, look.line)
                pad(slots, 12, 10)
                put(slots, top = 12)
                put(count, top = 8)
            }
        }
    }

    private fun load() {
        val first = chosen.toSet()
        background.execute {
            // App đang được chọn nằm trên đầu để dễ bỏ chọn.
            val all = RecentApps.all(host).partition { it.pkg in first }.let { it.first + it.second }
            val shown = if (page == Page.HIDDEN) all.filter { it.pkg in first } else all
            main.post {
                if (host.isDestroyed) return@post
                apps = shown
                adapter.notifyDataSetChanged()
                drawSlots()
            }
        }
        drawSlots()
    }

    private fun drawSlots() {
        if (page != Page.PINS) return
        count.text = host.getString(if (chosen.size >= Prefs.MAX_PINS) R.string.pins_full else R.string.pins_count, chosen.size)
        slots.removeAllViews()
        val ids = chosen.toList()
        with(ui) {
            for (i in 0 until Prefs.MAX_PINS) {
                val id = ids.getOrNull(i)
                slots.put(
                    column {
                        gravity = Gravity.CENTER_HORIZONTAL
                        val image = ImageView(host)
                        if (id != null) picture(image, id) else image.background = fill(Color.TRANSPARENT, 14, look.line, dashed = true)
                        put(image, 44, 44, gravity = Gravity.CENTER_HORIZONTAL)
                        val name = if (id == null) host.getText(R.string.slot_empty) else apps.firstOrNull { it.pkg == id }?.label.orEmpty()
                        put(text(name, 12, if (id == null) look.muted else look.ink, lines = 1).apply { textAlignment = View.TEXT_ALIGNMENT_CENTER }, top = 4)
                    },
                    w = 0, weight = 1f,
                )
            }
        }
    }

    private fun flip(id: String): Boolean {
        val on = id !in chosen
        if (on && page == Page.PINS && chosen.size >= Prefs.MAX_PINS) {
            Toast.makeText(host, R.string.pins_full, Toast.LENGTH_SHORT).show()
            return false
        }
        if (on) chosen += id else chosen -= id
        when (page) {
            Page.PINS -> prefs.pins = chosen.toList()
            Page.KEPT -> prefs.kept = chosen.toSet()
            Page.MUTED -> {
                prefs.muted = chosen.toSet()
                HandleService.sync(host)
            }
            else -> prefs.hidden = chosen.toSet()
        }
        drawSlots()
        return true
    }

    /** Hình app tải ở luồng nền, chỉ gắn nếu ô đó vẫn đang chờ đúng app này. */
    private fun picture(v: ImageView, id: String) {
        v.setImageDrawable(null)
        v.tag = id
        background.execute {
            val icon = RecentApps.icon(host, id)
            main.post { if (v.tag == id) v.setImageDrawable(icon) }
        }
    }

    private inner class Rows : BaseAdapter() {
        override fun getCount() = apps.size
        override fun getItem(i: Int) = apps[i]
        override fun getItemId(i: Int) = i.toLong()

        override fun getView(i: Int, old: View?, parent: ViewGroup): View {
            val v = old as? LinearLayout ?: blank()
            val app = apps[i]
            picture(v.getChildAt(0) as ImageView, app.pkg)
            (v.getChildAt(1) as TextView).text = app.label
            mark(v, app.pkg in chosen)
            v.contentDescription = app.label
            v.setOnClickListener { if (flip(app.pkg)) mark(v, app.pkg in chosen) }
            return v
        }

        private fun mark(v: LinearLayout, on: Boolean) {
            val state = v.getChildAt(2) as TextView
            state.setText(if (on) R.string.chosen else R.string.choose)
            state.setTextColor(if (on) look.accent else look.ink)
            state.background = ui.fill(if (on) look.tint else look.surface2, 12)
            if (android.os.Build.VERSION.SDK_INT >= 30) v.stateDescription = state.text
        }

        private fun blank() = ui.run {
            row {
                background = touch(null)
                minimumHeight = dp(60)
                pad(this, 16, 6)
                put(ImageView(host).apply { importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO }, 40, 40)
                put(text("", 16, bold = true, lines = 1), w = 0, weight = 1f, start = 12, end = 8)
                put(text("", 14, bold = true).apply { pad(this, 14, 8); importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO }, WRAP)
            }
        }
    }

    companion object {
        private val background = Executors.newSingleThreadExecutor()
        private val main = Handler(Looper.getMainLooper())
    }
}
