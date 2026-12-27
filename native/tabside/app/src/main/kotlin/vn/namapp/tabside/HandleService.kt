package vn.namapp.tabside

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.content.res.Configuration
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.PowerManager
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
    private var watch: MuteWatch? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun attachBaseContext(base: Context) = super.attachBaseContext(Lang.wrap(base))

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
        KeepAlive.started(this, prefs)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (!prefs.enabled || !Settings.canDrawOverlays(this)) {
            stopSelf()
            return START_NOT_STICKY
        }
        watchMuted()
        refresh()
        return START_STICKY
    }

    override fun onDestroy() {
        instance = null
        watch?.stop()
        watch = null
        reasons = reasons and MUTED.inv()
        removeHandle()
        KeepAlive.stopped(prefs)
        super.onDestroy()
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        refresh()
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        Ads.trim()
    }

    private fun notification(): Notification {
        val manager = getSystemService(NotificationManager::class.java)
        val channel = NotificationChannel(CHANNEL, getString(R.string.channel), NotificationManager.IMPORTANCE_MIN)
        channel.setShowBadge(false)
        manager.createNotificationChannel(channel)
        return Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_notify)
            .setContentTitle(getString(R.string.arrow_running))
            .setContentText(getString(R.string.arrow_running_text))
            .setContentIntent(PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE))
            .setOngoing(true)
            .build()
    }

    // --- Mũi tên -------------------------------------------------------------------------------------------------

    private fun removeHandle() {
        handle?.let { windows.removeView(it) }
        handle = null
    }

    private fun refresh() {
        removeHandle()
        if (reasons != 0 || !Settings.canDrawOverlays(this)) return
        val view = HandleView(this, Look.of(this, prefs), prefs.left, prefs.shape, prefs.scale)
        val params = WindowManager.LayoutParams(
            view.touchW,
            view.touchH,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
            PixelFormat.TRANSLUCENT,
        )
        params.title = "Tabside arrow"
        params.gravity = Gravity.TOP or if (prefs.left) Gravity.LEFT else Gravity.RIGHT
        params.y = (prefs.y * room(view)).toInt()
        view.setOnTouchListener(Drag(params))
        view.setOnClickListener { openSidebar() }
        windows.addView(view, params)
        handle = view
    }

    private fun room(v: HandleView) = maxOf(1, resources.displayMetrics.heightPixels - v.touchH)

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
            val max = room(v as HandleView)
            when (e.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    downY = e.rawY
                    startY = params.y
                    moving = false
                }
                MotionEvent.ACTION_MOVE -> {
                    if (!moving && abs(e.rawY - downY) > slop) moving = true
                    if (moving) {
                        params.y = (startY + (e.rawY - downY).toInt()).coerceIn(0, max)
                        windows.updateViewLayout(v, params)
                    }
                }
                MotionEvent.ACTION_UP -> if (moving) prefs.y = params.y.toFloat() / max else v.performClick()
            }
            return true
        }
    }

    // --- Ẩn trong vài app ----------------------------------------------------------------------------------------

    private fun watchMuted() {
        val apps = prefs.muted
        watch?.stop()
        watch = null
        hide(MUTED, false)
        if (apps.isNotEmpty() && RecentApps.allowed(this)) watch = MuteWatch(this, apps).also { it.start() }
    }

    /**
     * Xem app nào đang ở trước để ẩn mũi tên. Chỉ chạy khi người dùng đã chọn ít nhất một app và màn hình đang sáng,
     * nên bình thường không tốn pin.
     */
    private class MuteWatch(private val service: HandleService, private val apps: Set<String>) {
        private val thread = HandlerThread("mute").apply { start() }
        private val worker = Handler(thread.looper)
        private val main = Handler(service.mainLooper)
        private var span = RecentApps.WINDOW_MS
        private var last: Boolean? = null
        private val tick = object : Runnable {
            override fun run() {
                val top = RecentApps.latest(service, span)
                span = EVERY_MS * 3
                if (top != null && top != service.packageName) {
                    val muted = top in apps
                    if (muted != last) {
                        last = muted
                        main.post { if (service.watch === this@MuteWatch) hide(MUTED, muted) }
                    }
                }
                worker.postDelayed(this, EVERY_MS)
            }
        }
        private val screen = object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) {
                worker.removeCallbacks(tick)
                if (intent.action == Intent.ACTION_SCREEN_ON) worker.post(tick)
            }
        }

        fun start() {
            service.registerReceiver(
                screen,
                IntentFilter().apply {
                    addAction(Intent.ACTION_SCREEN_ON)
                    addAction(Intent.ACTION_SCREEN_OFF)
                },
            )
            if (service.getSystemService(PowerManager::class.java).isInteractive) worker.post(tick)
        }

        fun stop() {
            service.unregisterReceiver(screen)
            worker.removeCallbacks(tick)
            thread.quitSafely()
        }
    }

    companion object {
        const val SIDEBAR = 1
        const val CLOSING = 2
        const val OWN = 8
        private const val MUTED = 4
        private const val EVERY_MS = 1200L
        private const val CHANNEL = "arrow"
        private var instance: HandleService? = null

        /** Những lý do đang khiến mũi tên phải ẩn; bằng 0 thì hiện. */
        private var reasons = 0

        fun hide(reason: Int, on: Boolean) {
            val now = if (on) reasons or reason else reasons and reason.inv()
            if (now == reasons) return
            val before = reasons
            reasons = now
            if ((before == 0) != (now == 0)) instance?.refresh()
        }

        val running get() = instance != null

        /** Bật, tắt hoặc vẽ lại theo cài đặt hiện tại. */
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
