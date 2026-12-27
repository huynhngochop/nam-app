package vn.namapp.tabside

import android.content.Context
import android.graphics.Color
import android.graphics.Outline
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

class PanelItem(val id: String, val label: String, val icon: Drawable?, val sub: CharSequence, var kept: Boolean = false)

class PanelPin(val id: String, val label: String, val icon: Drawable?)

/**
 * Bảng danh sách app. Dùng chung cho sidebar thật, màn dùng thử và ô xem trước ở trang Giao diện,
 * nên không tự đọc dữ liệu hay đóng app: mọi việc báo cho [Host].
 */
class SidebarPanel(private val ui: Ui, private val left: Boolean, private val host: Host) : FrameLayout(ui.context) {
    interface Host {
        fun open(id: String)
        fun close(ids: List<String>, all: Boolean)
        fun settings()
        fun openPin(id: String) = Unit
        fun addPin() = Unit

        /** Các lựa chọn khi giữ lâu một app, null là không có. */
        fun menu(id: String): List<MenuItem>? = null
    }

    class MenuItem(val label: Int, val on: Boolean = false, val action: () -> Unit)

    private val look = ui.look
    private val content = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
    private val count: TextView
    private val head: View
    private val closeAll: View
    private val pinRow: LinearLayout
    private val list = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
    private val body = FrameLayout(context)
    private var sheet: View? = null
    private var items: List<PanelItem> = emptyList()
    private var justClosed = 0

    /** Chỗ quảng cáo, luôn ở đáy và chỉ hiện khi có danh sách. */
    val ad = FrameLayout(context)

    init {
        val r = ui.dp(22).toFloat()
        background = GradientDrawable().apply {
            setColor(look.surface)
            cornerRadii = if (left) floatArrayOf(0f, 0f, r, r, r, r, 0f, 0f) else floatArrayOf(r, r, 0f, 0f, 0f, 0f, r, r)
        }
        outlineProvider = object : ViewOutlineProvider() {
            override fun getOutline(v: View, o: Outline) {
                val x = r.toInt()
                if (left) o.setRoundRect(-x, 0, v.width, v.height, r) else o.setRoundRect(0, 0, v.width + x, v.height, r)
            }
        }
        clipToOutline = true
        isClickable = true
        with(ui) {
            count = text("", 13, look.muted)
            closeAll = button(R.string.close_all) { closeAllNow() }.apply { id = R.id.close_all }
            head = row {
                minimumHeight = dp(60)
                pad(this, 16, 0)
                put(
                    column {
                        put(heading(text(R.string.recent, 16, bold = true, lines = 1)))
                        put(count)
                    },
                    w = 0, weight = 1f, end = 8,
                )
                put(closeAll, WRAP, 44)
            }
            pinRow = row { pad(this, 12, 6, 12, 8) }
            content.put(
                row {
                    pad(this, 16, 0, 4, 0)
                    put(brand(), 24, 24)
                    put(text("Tabside", 16, look.accent, bold = true), w = 0, weight = 1f, start = 8)
                    put(iconButton(R.drawable.ic_settings, context.getText(R.string.settings)) { host.settings() }.apply { id = R.id.settings }, 48, 48)
                },
                h = 52,
            )
            content.put(head)
            content.put(pinRow)
            content.put(
                ScrollView(context).apply {
                    isVerticalScrollBarEnabled = false
                    addView(list)
                }.let { scroll ->
                    body.addView(scroll)
                    body
                },
                h = 0, weight = 1f,
            )
            content.put(ad)
        }
        ad.visibility = View.GONE
        addView(content, LayoutParams(FILL, FILL))
    }

    private fun Ui.brand() = FrameLayout(context).apply {
        background = fill(look.accent, 8)
        put(icon(R.drawable.ic_brand, look.on, 14), 14, 14, Gravity.CENTER)
    }

    fun show(items: List<PanelItem>, pins: List<PanelPin>?, closed: Int = 0) {
        this.items = items
        justClosed = closed
        showPins(pins)
        list.removeAllViews()
        for (item in items) list.addView(rowOf(item), LayoutParams(FILL, ui.dp(62)))
        refresh()
    }

    private fun showPins(pins: List<PanelPin>?) {
        pinRow.removeAllViews()
        pinRow.visibility = if (pins == null) View.GONE else View.VISIBLE
        if (pins == null) return
        pinRow.contentDescription = context.getText(R.string.pinned)
        for (pin in pins) pinRow.addView(pinOf(pin.label, ImageView(context).apply { setImageDrawable(pin.icon) }) { host.openPin(pin.id) }, cell())
        if (pins.size < Prefs.MAX_PINS) {
            val plus = ui.icon(R.drawable.ic_add, look.muted).apply {
                background = ui.fill(Color.TRANSPARENT, 14, look.line, dashed = true)
                ui.pad(this, 11, 11)
            }
            pinRow.addView(pinOf(context.getString(R.string.add), plus) { host.addPin() }, cell())
        }
        // Giữ các ô cùng bề rộng dù ghim ít app.
        repeat(COLUMNS - pinRow.childCount) { pinRow.addView(View(context), cell()) }
    }

    private fun cell() = LinearLayout.LayoutParams(0, ui.dp(72), 1f)

    private fun pinOf(label: String, icon: ImageView, action: () -> Unit) = ui.run {
        column {
            gravity = Gravity.CENTER
            background = touch(null, 14)
            icon.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            put(icon, 44, 44, gravity = Gravity.CENTER_HORIZONTAL)
            put(text(label, 12, lines = 1).apply { textAlignment = View.TEXT_ALIGNMENT_CENTER }, top = 4)
            isClickable = true
            isFocusable = true
            setOnClickListener { action() }
        }
    }

    private fun rowOf(item: PanelItem): SwipeRow = ui.run {
        val v = SwipeRow(context)
        v.gravity = Gravity.CENTER_VERTICAL
        v.background = touch(null)
        v.tag = item
        pad(v, 16, 0, 4, 0)
        with(v) {
            put(
                ImageView(context).apply {
                    setImageDrawable(item.icon)
                    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                },
                40, 40,
            )
            put(
                column {
                    put(text(item.label, 16, bold = true, lines = 1))
                    put(text("", 13, look.muted, lines = 1).apply { id = R.id.sub; compoundDrawablePadding = dp(4) })
                },
                w = 0, weight = 1f, start = 12,
            )
            put(
                iconButton(R.drawable.ic_close, context.getString(R.string.close_app, item.label)) { v.leave() }.apply { id = R.id.close },
                48, 48,
            )
        }
        v.onSwiped = { closed(item, v) }
        v.setOnClickListener { host.open(item.id) }
        v.setOnLongClickListener { openMenu(item) }
        describe(item, v)
        v
    }

    private fun describe(item: PanelItem, v: View) {
        v.findViewById<TextView>(R.id.sub).apply {
            text = if (item.kept) context.getText(R.string.always_kept) else item.sub
            val lock = if (item.kept) context.getDrawable(R.drawable.ic_lock)?.mutate()?.apply { setTint(look.muted) } else null
            lock?.setBounds(0, 0, ui.dp(13), ui.dp(13))
            setCompoundDrawablesRelative(lock, null, null, null)
        }
    }

    /** Cập nhật lại khi một app được đánh dấu giữ lại hoặc bỏ. */
    fun setKept(id: String, kept: Boolean) {
        for (i in 0 until list.childCount) {
            val v = list.getChildAt(i)
            val item = v.tag as? PanelItem ?: continue
            if (item.id == id) {
                item.kept = kept
                describe(item, v)
            }
        }
        refresh()
    }

    fun remove(id: String) {
        for (i in 0 until list.childCount) {
            if ((list.getChildAt(i).tag as? PanelItem)?.id == id) {
                list.removeViewAt(i)
                break
            }
        }
        items = items.filter { it.id != id }
        refresh()
    }

    private fun refresh() {
        val kept = items.count { it.kept }
        val first = if (justClosed > 0) {
            context.getString(R.string.closed_n, justClosed)
        } else {
            resources.getQuantityString(R.plurals.apps, items.size, items.size)
        }
        count.text = if (kept > 0) first + context.getString(R.string.list_comma) + context.getString(R.string.kept_n, kept) else first
        closeAll.visibility = if (items.size > kept) View.VISIBLE else View.GONE
        if (items.isEmpty()) message(R.string.empty_title, R.string.empty_text) else clearMessage()
    }

    // --- Màn trống -----------------------------------------------------------------------------------------------

    /** Màn trống không có quảng cáo: AdMob không cho đặt quảng cáo ở nơi không có nội dung. */
    fun message(title: Int?, info: Int, action: Int? = null, run: () -> Unit = {}) {
        clearMessage()
        head.visibility = View.GONE
        ad.visibility = View.GONE
        val box = ui.run {
            column {
                gravity = Gravity.CENTER
                pad(this, 32, 0, 32, 40)
                put(
                    FrameLayout(context).apply {
                        background = fill(look.tint, 22)
                        put(icon(if (action == null) R.drawable.ic_check else R.drawable.ic_clock, look.accent, 34), 34, 34, Gravity.CENTER)
                    },
                    72, 72, gravity = Gravity.CENTER_HORIZONTAL,
                )
                if (title != null) put(centered(text(title, 20, bold = true)), top = 12)
                put(centered(text(info, 15, look.muted)), top = 8)
                if (action != null) put(button(action) { run() }, WRAP, 48, top = 16, gravity = Gravity.CENTER_HORIZONTAL)
            }
        }
        box.tag = MESSAGE
        body.addView(box, LayoutParams(FILL, FILL))
    }

    private fun centered(v: TextView) = v.apply { textAlignment = View.TEXT_ALIGNMENT_CENTER }

    private fun clearMessage() {
        body.findViewWithTag<View>(MESSAGE)?.let { body.removeView(it) }
        head.visibility = View.VISIBLE
        ad.visibility = if (ad.childCount > 0) View.VISIBLE else View.GONE
    }

    // --- Đóng app ------------------------------------------------------------------------------------------------

    private fun closed(item: PanelItem, v: View) {
        (v.parent as? ViewGroup)?.removeView(v)
        items = items.filter { it !== item }
        justClosed = 0
        refresh()
        host.close(listOf(item.id), items.isEmpty())
    }

    private fun closeAllNow() {
        val going = items.filter { !it.kept }
        if (going.isEmpty()) return
        var delay = 1L
        for (i in 0 until list.childCount) {
            val v = list.getChildAt(i) as? SwipeRow ?: continue
            if ((v.tag as PanelItem).kept) continue
            v.onSwiped = { v.visibility = View.GONE }
            v.leave(delay)
            delay += 22
        }
        performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
        val all = going.size == items.size
        postDelayed({
            items = items - going.toSet()
            justClosed = going.size
            refresh()
            host.close(going.map { it.id }, all)
        }, delay + 150)
    }

    // --- Menu giữ lâu --------------------------------------------------------------------------------------------

    private fun openMenu(item: PanelItem): Boolean {
        val entries = host.menu(item.id) ?: return false
        performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
        val dim = FrameLayout(context).apply {
            setBackgroundColor(0x5C141110)
            isClickable = true
            setOnClickListener { closeMenu() }
        }
        val card = ui.run {
            column {
                background = fill(look.surface, 22)
                elevation = dp(12).toFloat()
                isClickable = true
                pad(this, 8, 8)
                put(heading(text(item.label, 16, bold = true, lines = 1)), start = 12, top = 8, end = 12, bottom = 6)
                for (e in entries) {
                    put(
                        row {
                            background = touch(if (e.on) fill(look.tint, 14) else null, 14)
                            minimumHeight = dp(52)
                            pad(this, 12, 6)
                            put(text(e.label, 15, if (e.on) look.accent else look.ink, bold = e.on), w = 0, weight = 1f)
                            if (e.on) put(icon(R.drawable.ic_check, look.accent, 18), 18, 18)
                            isClickable = true
                            isFocusable = true
                            isSelected = e.on
                            setOnClickListener {
                                closeMenu()
                                e.action()
                            }
                        },
                    )
                }
            }
        }
        dim.addView(card, LayoutParams(FILL, WRAP, Gravity.CENTER).apply { marginStart = ui.dp(16); marginEnd = ui.dp(16) })
        addView(dim, LayoutParams(FILL, FILL))
        dim.alpha = 0f
        dim.animate().alpha(1f).setDuration(100).start()
        sheet = dim
        return true
    }

    /** True nếu đang có menu và vừa đóng nó. */
    fun closeMenu(): Boolean {
        val s = sheet ?: return false
        removeView(s)
        sheet = null
        return true
    }

    /** Vẽ dòng thứ [index] như đang được kéo sang phải [dx] dp, chỉ cho ảnh minh hoạ. */
    fun nudge(index: Int, dx: Int) {
        val v = list.getChildAt(index) ?: return
        v.translationX = ui.dp(dx).toFloat()
        v.alpha = 1f - dx / WIDTH.toFloat()
    }

    fun setInsets(l: Int, t: Int, r: Int, b: Int) = content.setPadding(l, t, r, b)

    companion object {
        const val WIDTH = 332
        private const val COLUMNS = 5
        private const val MESSAGE = "message"
    }
}
