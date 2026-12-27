package vn.namapp.tabside

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.view.View

/** Mũi tên ở mép, vẽ trực tiếp nên không cần ảnh. Vùng chạm rộng hơn phần nhìn thấy. */
class HandleView(context: Context, look: Look, private val left: Boolean, private val shape: Shape, private val scale: Float) : View(context) {
    private val d = resources.displayMetrics.density
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = look.accent }
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = look.on
        style = Paint.Style.STROKE
        strokeWidth = 2.2f * d * scale
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    private val arrow = Path()

    /** Kích thước vùng chạm, tính bằng px. */
    val touchW = ((maxOf(shape.w * scale, 24f) + 8) * d).toInt()
    val touchH = ((shape.h * scale + 20) * d).toInt()

    init {
        contentDescription = context.getText(R.string.open_sidebar)
        isClickable = true
    }

    override fun onMeasure(widthSpec: Int, heightSpec: Int) = setMeasuredDimension(touchW, touchH)

    override fun onDraw(canvas: Canvas) {
        val w = shape.w * scale * d
        val h = shape.h * scale * d
        val r = minOf(shape.r * scale * d, h / 2)
        val top = (height - h) / 2
        if (shape == Shape.DOT) {
            // Nút tròn cách mép một chút, hai kiểu kia dính vào mép nên phần bo phía ngoài nằm ngoài màn hình.
            val gap = 4 * d
            val x = if (left) gap else width - w - gap
            canvas.drawRoundRect(x, top, x + w, top + h, r, r, fill)
            chevron(canvas, x + w / 2)
        } else {
            if (left) canvas.drawRoundRect(-r, top, w, top + h, r, r, fill) else canvas.drawRoundRect(width - w, top, width + r, top + h, r, r, fill)
            if (shape == Shape.ARROW) chevron(canvas, if (left) w / 2 else width - w / 2)
        }
    }

    private fun chevron(canvas: Canvas, cx: Float) {
        val cy = height / 2f
        val dx = (if (left) 2.5f else -2.5f) * d * scale
        val dy = 5 * d * scale
        arrow.rewind()
        arrow.moveTo(cx - dx, cy - dy)
        arrow.lineTo(cx + dx, cy)
        arrow.lineTo(cx - dx, cy + dy)
        canvas.drawPath(arrow, stroke)
    }
}
