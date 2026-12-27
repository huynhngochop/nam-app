package vn.namapp.tabside

import android.content.Context
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.ViewConfiguration
import android.widget.LinearLayout
import kotlin.math.abs

/** Dòng kéo qua phải là đóng. Kéo ngắn rồi thả cũng đóng, kéo xa thì đóng ngay khi chưa nhấc tay. */
class SwipeRow(context: Context) : LinearLayout(context) {
    var onSwiped: (() -> Unit)? = null

    private val slop = ViewConfiguration.get(context).scaledTouchSlop
    private val density = resources.displayMetrics.density
    private var x0 = 0f
    private var y0 = 0f
    private var dragging = false
    private var gone = false

    override fun onInterceptTouchEvent(e: MotionEvent): Boolean {
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                x0 = e.rawX
                y0 = e.rawY
                dragging = false
            }
            MotionEvent.ACTION_MOVE -> if (startsDrag(e)) return true
        }
        return dragging
    }

    private fun startsDrag(e: MotionEvent): Boolean {
        val dx = e.rawX - x0
        if (dragging || dx <= slop || dx <= abs(e.rawY - y0)) return dragging
        dragging = true
        x0 += slop
        isPressed = false
        cancelLongPress()
        parent?.requestDisallowInterceptTouchEvent(true)
        return true
    }

    override fun onTouchEvent(e: MotionEvent): Boolean {
        if (gone) return true
        when (e.actionMasked) {
            MotionEvent.ACTION_MOVE -> {
                if (!startsDrag(e)) return super.onTouchEvent(e)
                val dx = maxOf(0f, e.rawX - x0)
                translationX = dx
                alpha = 1f - minOf(1f, dx / width)
                if (dx > SwipeRule.farDp * density) leave()
                return true
            }
            // Vuốt rất nhanh có thể không kịp có ACTION_MOVE nào, nên xét cả lúc nhấc tay để không bị tính là chạm.
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> if (dragging || (e.actionMasked == MotionEvent.ACTION_UP && startsDrag(e))) {
                dragging = false
                if (e.actionMasked == MotionEvent.ACTION_UP && SwipeRule.closesOnRelease((e.rawX - x0) / density)) {
                    leave()
                } else {
                    animate().translationX(0f).alpha(1f).setDuration(120).start()
                }
                return true
            }
        }
        return super.onTouchEvent(e)
    }

    /** Trượt ra rồi báo đã đóng. */
    fun leave(delay: Long = 0) {
        if (gone) return
        gone = true
        if (delay == 0L) performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
        animate().translationX(width.toFloat()).alpha(0f).setStartDelay(delay).setDuration(140).withEndAction { onSwiped?.invoke() }.start()
    }
}

object SwipeRule {
    const val farDp = 140f
    const val shortDp = 60f

    fun closesOnRelease(dxDp: Float) = dxDp > shortDp
}
