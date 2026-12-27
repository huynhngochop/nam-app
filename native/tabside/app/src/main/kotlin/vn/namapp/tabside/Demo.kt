package vn.namapp.tabside

import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.TextView

/**
 * Máy mẫu với app giả, dùng cho màn dùng thử và ô xem trước. Không đọc và không đóng gì trên máy thật.
 * [live] false là hình đứng yên.
 */
class Demo(
    private val ui: Ui,
    private val left: Boolean,
    open: Boolean = false,
    private val live: Boolean = true,
    pins: Boolean = false,
    dragging: Boolean = false,
) : SidebarPanel.Host {
    private val c = ui.context
    private val now = System.currentTimeMillis()
    private val screen = FrameLayout(c)
    private val note: TextView
    private val handle = Prefs(c).let { HandleView(c, ui.look, left, it.shape, it.scale) }
    private val scrim = View(c)
    private val panel = SidebarPanel(ui, left, this)

    val view: View get() = screen

    init {
        note = ui.heading(ui.text(R.string.demo_note, 28, bold = true))
        with(ui) {
            screen.put(
                column {
                    pad(this, 24, 28)
                    put(note)
                    for (w in intArrayOf(300, 260, 310, 220)) put(View(c).apply { background = fill(look.line, 5) }, w, 10, top = 18)
                },
            )
            scrim.setBackgroundColor(Look.SCRIM)
            screen.put(scrim)
            val edge = if (left) Gravity.LEFT else Gravity.RIGHT
            screen.addView(handle, FrameLayout.LayoutParams(WRAP, WRAP, edge or Gravity.TOP).apply { topMargin = dp(200) })
            screen.put(panel, SidebarPanel.WIDTH, FILL, edge)
        }
        panel.show(
            APPS.mapIndexed { i, a -> PanelItem(a.first.toString(), c.getString(a.first), c.getDrawable(a.second), Lang.ago(c, now - i * 5 * 60_000L, now), i == 0) },
            if (pins) PINS.map { PanelPin(it.first.toString(), c.getString(it.first), c.getDrawable(it.second)) } else null,
        )
        if (dragging) panel.nudge(2, 96)
        show(open)
        if (live) {
            handle.setOnClickListener { show(true) }
            scrim.setOnClickListener { show(false) }
        }
    }

    private fun show(open: Boolean) {
        scrim.visibility = if (open) View.VISIBLE else View.GONE
        panel.visibility = if (open) View.VISIBLE else View.GONE
        handle.visibility = if (open) View.GONE else View.VISIBLE
        if (open && live) {
            panel.translationX = ui.dp(if (left) -SidebarPanel.WIDTH else SidebarPanel.WIDTH).toFloat()
            panel.animate().translationX(0f).setDuration(160).start()
        }
    }

    override fun open(id: String) {
        note.setText(id.toInt())
        show(false)
    }

    override fun close(ids: List<String>, all: Boolean) = Unit

    override fun settings() = Unit

    private companion object {
        val APPS = listOf(
            R.string.demo_messages to R.drawable.demo_messages,
            R.string.demo_browser to R.drawable.demo_browser,
            R.string.demo_maps to R.drawable.demo_maps,
            R.string.demo_music to R.drawable.demo_music,
            R.string.demo_movies to R.drawable.demo_movies,
            R.string.demo_shopping to R.drawable.demo_shopping,
            R.string.demo_camera to R.drawable.demo_camera,
        )
        val PINS = APPS.slice(listOf(3, 6, 2, 5))
    }
}
