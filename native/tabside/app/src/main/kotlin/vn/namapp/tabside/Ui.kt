package vn.namapp.tabside

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.CompoundButton
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.Switch
import android.widget.TextView
import kotlin.math.roundToInt

const val FILL = ViewGroup.LayoutParams.MATCH_PARENT
const val WRAP = ViewGroup.LayoutParams.WRAP_CONTENT

/**
 * Dựng giao diện bằng View có sẵn của Android, theo bảng màu [look]. Không cần thêm thư viện giao diện nào.
 * Mọi kích thước truyền vào tính bằng dp.
 */
class Ui(val context: Context, val look: Look) {
    private val density = context.resources.displayMetrics.density

    fun dp(v: Number): Int = (v.toFloat() * density).roundToInt()

    private fun side(v: Int) = if (v < 0) v else dp(v)

    fun column(build: LinearLayout.() -> Unit = {}) = LinearLayout(context).apply {
        orientation = LinearLayout.VERTICAL
        build()
    }

    fun row(build: LinearLayout.() -> Unit = {}) = LinearLayout(context).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        build()
    }

    fun <T : View> LinearLayout.put(
        v: T, w: Int = FILL, h: Int = WRAP, weight: Float = 0f,
        start: Int = 0, top: Int = 0, end: Int = 0, bottom: Int = 0, gravity: Int = -1,
    ): T {
        val p = LinearLayout.LayoutParams(side(w), side(h), weight)
        p.marginStart = dp(start)
        p.marginEnd = dp(end)
        p.topMargin = dp(top)
        p.bottomMargin = dp(bottom)
        if (gravity != -1) p.gravity = gravity
        addView(v, p)
        return v
    }

    fun <T : View> FrameLayout.put(v: T, w: Int = FILL, h: Int = FILL, gravity: Int = Gravity.NO_GRAVITY): T {
        addView(v, FrameLayout.LayoutParams(side(w), side(h), gravity))
        return v
    }

    fun pad(v: View, start: Int, top: Int, end: Int = start, bottom: Int = top) = v.setPaddingRelative(dp(start), dp(top), dp(end), dp(bottom))

    // --- Chữ -----------------------------------------------------------------------------------------------------

    fun text(s: CharSequence, size: Int = 15, color: Int = look.ink, bold: Boolean = false, lines: Int = 0) = TextView(context).apply {
        text = s
        textSize = size.toFloat()
        setTextColor(color)
        if (bold) typeface = MEDIUM
        if (lines > 0) {
            maxLines = lines
            ellipsize = TextUtils.TruncateAt.END
        }
        textAlignment = View.TEXT_ALIGNMENT_VIEW_START
    }

    fun text(res: Int, size: Int = 15, color: Int = look.ink, bold: Boolean = false, lines: Int = 0) =
        text(context.getText(res), size, color, bold, lines)

    fun heading(v: TextView) = v.apply { if (android.os.Build.VERSION.SDK_INT >= 28) isAccessibilityHeading = true }

    // --- Nền -----------------------------------------------------------------------------------------------------

    fun fill(color: Int, radius: Number = 0, stroke: Int = 0, dashed: Boolean = false) = GradientDrawable().apply {
        setColor(color)
        cornerRadius = radius.toFloat() * density
        if (stroke != 0) if (dashed) setStroke(dp(2), stroke, dp(5).toFloat(), dp(4).toFloat()) else setStroke(dp(1), stroke)
    }

    fun touch(content: Drawable?, radius: Number = 0): Drawable =
        RippleDrawable(ColorStateList.valueOf(0x30808080), content, fill(Color.WHITE, radius))

    // --- Nút -----------------------------------------------------------------------------------------------------

    fun button(res: Int, main: Boolean = true, size: Int = 15, action: () -> Unit) = Button(context).apply {
        setText(res)
        textSize = size.toFloat()
        isAllCaps = false
        typeface = MEDIUM
        setTextColor(if (main) look.on else look.accent)
        background = touch(fill(if (main) look.accent else look.tint, 14), 14)
        stateListAnimator = null
        minWidth = 0
        minimumWidth = 0
        minHeight = dp(44)
        minimumHeight = dp(44)
        pad(this, 16, 8)
        setOnClickListener { action() }
    }

    fun icon(res: Int, color: Int, size: Int = 22) = ImageView(context).apply {
        setImageResource(res)
        imageTintList = ColorStateList.valueOf(color)
        scaleType = ImageView.ScaleType.FIT_CENTER
        layoutParams = ViewGroup.LayoutParams(dp(size), dp(size))
        importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
    }

    fun iconButton(res: Int, label: CharSequence, color: Int = look.muted, action: () -> Unit) = ImageButton(context).apply {
        setImageResource(res)
        imageTintList = ColorStateList.valueOf(color)
        contentDescription = label
        background = touch(null, 24)
        pad(this, 0, 0)
        setOnClickListener { action() }
    }

    fun switch(checked: Boolean, label: CharSequence, change: (Boolean) -> Unit) = Switch(context).apply {
        contentDescription = label
        isChecked = checked
        paint(this)
        setOnCheckedChangeListener { _, on -> change(on) }
    }

    fun paint(s: CompoundButton) {
        if (s !is Switch) return
        val states = arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf())
        s.thumbTintList = ColorStateList(states, intArrayOf(look.accent, if (look.isDark) look.muted else Color.WHITE))
        s.trackTintList = ColorStateList(states, intArrayOf(look.accent, look.muted))
    }

    /** Dải lựa chọn, một mục được chọn. */
    fun <T> segments(items: List<T>, chosen: T, name: (T) -> Int, pick: (T) -> Unit) = row {
        background = fill(look.surface2, 14)
        pad(this, 4, 4)
        for (item in items) {
            val on = item == chosen
            put(
                Button(context).apply {
                    setText(name(item))
                    textSize = 15f
                    isAllCaps = false
                    typeface = MEDIUM
                    maxLines = 1
                    ellipsize = TextUtils.TruncateAt.END
                    setTextColor(if (on) look.accent else look.muted)
                    background = touch(fill(if (on) look.surface else Color.TRANSPARENT, 10), 10)
                    stateListAnimator = null
                    minWidth = 0
                    minimumWidth = 0
                    minHeight = dp(44)
                    minimumHeight = dp(44)
                    pad(this, 6, 4)
                    isSelected = on
                    setOnClickListener { if (!on) pick(item) }
                },
                w = 0, weight = 1f,
            )
        }
    }

    // --- Khối ----------------------------------------------------------------------------------------------------

    fun card(build: LinearLayout.() -> Unit) = column {
        background = fill(look.surface, 14, look.line)
        clipToOutline = true
        build()
    }

    fun LinearLayout.divider(start: Int = 0) = put(View(context).apply { setBackgroundColor(look.line) }, h = 1, start = start)

    /** Dòng dẫn sang trang khác. */
    fun link(icon: Int, title: CharSequence, sub: CharSequence?, warn: Boolean = false, action: () -> Unit) = row {
        background = touch(null)
        minimumHeight = dp(64)
        pad(this, 16, 10, 12)
        put(icon(icon, if (warn) look.warn else look.accent), 22, 22)
        put(
            column {
                put(text(title, 16, bold = true))
                if (!sub.isNullOrEmpty()) put(text(sub, 13, if (warn) look.warn else look.muted, lines = 2))
            },
            w = 0, weight = 1f, start = 14, end = 8,
        )
        put(icon(R.drawable.ic_next, look.muted, 18), 18, 18)
        isClickable = true
        isFocusable = true
        setOnClickListener { action() }
    }

    companion object {
        private val MEDIUM: Typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
    }
}

/** Thu nhỏ nội dung rộng [designW] dp cho vừa khung, dùng để vẽ máy mẫu. */
class ScaledBox(context: Context, private val designW: Int, private val frozen: Boolean = false) : FrameLayout(context) {
    /** Hình xem trước đứng yên thì không nhận chạm. */
    override fun onInterceptTouchEvent(e: android.view.MotionEvent) = frozen

    override fun onMeasure(widthSpec: Int, heightSpec: Int) {
        val w = MeasureSpec.getSize(widthSpec)
        val h = MeasureSpec.getSize(heightSpec)
        setMeasuredDimension(w, h)
        val childW = (designW * resources.displayMetrics.density).roundToInt()
        val k = w.toFloat() / childW
        for (i in 0 until childCount) {
            val c = getChildAt(i)
            c.pivotX = 0f
            c.pivotY = 0f
            c.scaleX = k
            c.scaleY = k
            c.measure(MeasureSpec.makeMeasureSpec(childW, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec((h / k).roundToInt(), MeasureSpec.EXACTLY))
        }
    }

    override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
        for (i in 0 until childCount) getChildAt(i).let { it.layout(0, 0, it.measuredWidth, it.measuredHeight) }
    }
}
