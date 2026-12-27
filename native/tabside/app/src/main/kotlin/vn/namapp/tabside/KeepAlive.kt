package vn.namapp.tabside

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.PowerManager
import android.provider.Settings

/** Theo dõi việc máy tự tắt mũi tên để tiết kiệm pin, và nhắc đúng một lần. */
object KeepAlive {
    private const val CHANNEL = "alert"

    /** Đổi khi khởi động lại máy hoặc cập nhật app: hai trường hợp đó không phải máy tự tắt. */
    private fun mark(context: Context) =
        "${Settings.Global.getInt(context.contentResolver, Settings.Global.BOOT_COUNT, 0)}/${BuildConfig.VERSION_CODE}"

    fun started(context: Context, prefs: Prefs) {
        val now = mark(context)
        if (prefs.runMark == now) {
            prefs.killedAt = System.currentTimeMillis()
            if (!prefs.saidKilled && !unrestricted(context)) {
                prefs.saidKilled = true
                remind(context)
            }
        }
        prefs.runMark = now
        prefs.runSince = System.currentTimeMillis()
    }

    /** Tắt đúng cách. */
    fun stopped(prefs: Prefs) {
        prefs.runMark = ""
    }

    fun unrestricted(context: Context) = context.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(context.packageName)

    /** Các hãng có thêm một công tắc "tự khởi chạy" riêng. */
    val hasAutostart get() = Build.MANUFACTURER.lowercase() in setOf("xiaomi", "redmi", "poco", "oppo", "realme", "oneplus", "vivo", "iqoo", "huawei", "honor", "tecno", "infinix", "itel", "asus")

    private fun remind(context: Context) {
        val manager = context.getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel(CHANNEL, context.getString(R.string.alive_title), NotificationManager.IMPORTANCE_DEFAULT))
        val open = Intent(context, MainActivity::class.java).putExtra(MainActivity.EXTRA_PAGE, MainActivity.Page.ALIVE.name)
        manager.notify(
            2,
            Notification.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_notify)
                .setContentTitle(context.getString(R.string.killed_title))
                .setContentText(context.getString(R.string.killed_text))
                .setContentIntent(PendingIntent.getActivity(context, 2, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
                .setAutoCancel(true)
                .build(),
        )
    }
}
