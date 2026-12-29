package vn.namapp.matnha.camkit

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager

/**
 * Chế độ Hub: một điện thoại cũ cắm sạc ở nhà giữ app chạy nền để theo dõi sự kiện camera và đẩy lên
 * máy chủ cho cả nhà. Service chỉ giữ tiến trình sống (thông báo thường trực + wake lock một phần);
 * việc theo dõi do JS làm. Loại connectedDevice: làm việc với thiết bị ngoài (camera), không bị giới hạn 6 giờ.
 */
class HubService : Service() {
  private var wake: PowerManager.WakeLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val text = intent?.getStringExtra(EXTRA_TEXT) ?: "Đang theo dõi camera"
    val n = buildNotification(text)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE)
    } else {
      startForeground(NOTIF_ID, n)
    }
    if (wake == null) {
      val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
      wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "matnha:hub").apply {
        setReferenceCounted(false)
        acquire()
      }
    }
    running = true
    // Không tự sống lại khi hệ thống giết tiến trình: lúc đó không còn JS theo dõi camera, thông báo
    // "Đang theo dõi" sẽ nói sai. App mở lại thì useHubKeeper bật lại Hub.
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    running = false
    wake?.let { if (it.isHeld) it.release() }
    wake = null
    super.onDestroy()
  }

  private fun buildNotification(text: String): Notification {
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      nm.createNotificationChannel(NotificationChannel(CHANNEL, "Chế độ Hub", NotificationManager.IMPORTANCE_LOW))
    }
    val launch = packageManager.getLaunchIntentForPackage(packageName)
    val pi = launch?.let { PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT) }
    val b = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(this, CHANNEL) else Notification.Builder(this)
    return b.setContentTitle("Mắt Nhà Hub")
      .setContentText(text)
      .setSmallIcon(android.R.drawable.presence_video_online)
      .setOngoing(true)
      .setContentIntent(pi)
      .build()
  }

  companion object {
    const val CHANNEL = "matnha-hub"
    const val NOTIF_ID = 4107
    const val EXTRA_TEXT = "text"

    @Volatile
    var running = false
      private set

    fun start(context: Context, text: String) {
      val i = Intent(context, HubService::class.java).putExtra(EXTRA_TEXT, text)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(i) else context.startService(i)
    }

    fun stop(context: Context) {
      context.stopService(Intent(context, HubService::class.java))
    }
  }
}
