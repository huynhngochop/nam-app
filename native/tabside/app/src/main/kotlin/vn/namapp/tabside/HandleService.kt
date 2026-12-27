package vn.namapp.tabside

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.content.res.Configuration
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import kotlin.math.abs

/** Giữ mũi tên nhỏ ở mép màn hình. Cửa sổ nổi này không bao giờ chứa quảng cáo. */
class HandleService : Service() {
    private lateinit var prefs: Prefs
    private lateinit var windows: WindowManager
    private var handle: HandleView? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        prefs = Prefs(this)
        windows = getSystemService(WindowManager::class.java)
        instance = this
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(1, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(1, notification())
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (!prefs.enabled || !Settings.canDrawOverlays(this)) {
            stopSelf()
            return START_NOT_STICKY
        }
        refresh()
        return START_STICKY
    }

    override fun onDestroy() {
        instance = null
        removeHandle()
        super.onDestroy()
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        refresh()
    }

    private fun notification(): Notification {
        val channel = NotificationChannel("arrow", getString(R.string.channel), NotificationManager.IMPORTANCE_MIN)
        channel.setShowBadge(false)
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        return Notification.Builder(this, "arrow")
            .setSmallIcon(R.drawable.ic_notify)
            .setContentTitle(getString(R.string.arrow_running))
            .setContentText(getString(R.string.arrow_running_text))
            .setContentIntent(open)
            .setOngoing(true)
            .build()
    }

    private fun removeHandle() {
        handle?.let { windows.removeView(it) }
        handle = null
    }

    private fun refresh() {
        removeHandle()
        if (sidebarShown || !Settings.canDrawOverlays(this)) return
        val view = HandleView(this, prefs.left)
        val d = resources.displayMetrics.density
        val params = WindowManager.LayoutParams(
            (HandleView.TOUCH_W * d).toInt(),
            (HandleView.TOUCH_H * d).toInt(),
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
            PixelFormat.TRANSLUCENT,
        )
        params.title = "Tabside arrow"
        params.gravity = Gravity.TOP or if (prefs.left) Gravity.LEFT else Gravity.RIGHT
        params.y = (prefs.y * resources.displayMetrics.heightPixels).toInt()
        view.setOnTouchListener(Drag(params))
        view.setOnClickListener { openSidebar() }
        windows.addView(view, params)
        handle = view
    }

    private fun openSidebar() {
        startActivity(Intent(this, SidebarActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION))
    }

    /** Chạm thì mở, kéo dọc thì đổi chỗ. Dùng chạm thay cho vuốt để không tranh với cử chỉ quay lại. */
    private inner class Drag(private val params: WindowManager.LayoutParams) : View.OnTouchListener {
        private val slop = ViewConfiguration.get(this@HandleService).scaledTouchSlop
        private var downY = 0f
        private var startY = 0
        private var moving = false

        @SuppressLint("ClickableViewAccessibility")
        override fun onTouch(v: View, e: MotionEvent): Boolean {
            when (e.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    downY = e.rawY
                    startY = params.y
                    moving = false
                }
                MotionEvent.ACTION_MOVE -> {
                    if (!moving && abs(e.rawY - downY) > slop) moving = true
                    if (moving) {
                        val max = resources.displayMetrics.heightPixels - v.height
                        params.y = (startY + (e.rawY - downY).toInt()).coerceIn(0, maxOf(0, max))
                        windows.updateViewLayout(v, params)
                    }
                }
                MotionEvent.ACTION_UP -> if (moving) {
                    prefs.y = params.y.toFloat() / resources.displayMetrics.heightPixels
                } else {
                    v.performClick()
                }
            }
            return true
        }
    }

    companion object {
        private var instance: HandleService? = null

        /** Ẩn mũi tên khi sidebar đang mở. */
        var sidebarShown = false
            set(v) {
                field = v
                instance?.refresh()
            }

        val running get() = instance != null

        /** Bật hoặc tắt theo cài đặt hiện tại. */
        fun sync(context: Context) {
            val intent = Intent(context, HandleService::class.java)
            if (Prefs(context).enabled && Settings.canDrawOverlays(context)) {
                context.startForegroundService(intent)
            } else {
                context.stopService(intent)
            }
        }
    }
}

/** Vẽ mũi tên trực tiếp, không dùng ảnh. */
class HandleView(context: Context, private val left: Boolean) : View(context) {
    private val d = resources.displayMetrics.density
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = context.getColor(R.color.accent) }
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = context.getColor(R.color.on_accent)
        style = Paint.Style.STROKE
        strokeWidth = 2.2f * d
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    private val arrow = Path()

    init {
        contentDescription = context.getString(R.string.open_sidebar)
        isClickable = true
    }

    override fun onDraw(canvas: Canvas) {
        val w = 24 * d
        val h = 68 * d
        val r = 14 * d
        val top = (height - h) / 2
        // Phần bo góc ở mép ngoài nằm ngoài màn hình nên chỉ thấy bo ở phía trong.
        if (left) canvas.drawRoundRect(-r, top, w, top + h, r, r, fill) else canvas.drawRoundRect(width - w, top, width + r, top + h, r, r, fill)
        val cx = if (left) w / 2 else width - w / 2
        val cy = height / 2f
        val dir = if (left) 1 else -1
        arrow.rewind()
        arrow.moveTo(cx - dir * 2.5f * d, cy - 5 * d)
        arrow.lineTo(cx + dir * 2.5f * d, cy)
        arrow.lineTo(cx - dir * 2.5f * d, cy + 5 * d)
        canvas.drawPath(arrow, stroke)
    }

    companion object {
        const val TOUCH_W = 32
        const val TOUCH_H = 88
    }
}
