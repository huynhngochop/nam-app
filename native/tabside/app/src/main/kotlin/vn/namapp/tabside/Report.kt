package vn.namapp.tabside

import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Nhật ký kết quả đóng app, để so các hãng máy. Chỉ có trong bản thử và chỉ nằm trên máy cho tới khi người dùng bấm Chia sẻ.
 * Bản trên Google Play không ghi gì.
 */
object Report {
    val on get() = BuildConfig.REPORT
    private const val MAX = 120_000L

    private fun file(context: Context) = File(context.filesDir, "report.txt")

    /** Chỉ ghi ra logcat, cho việc chạy thử trên máy ảo. */
    fun note(line: String) {
        if (on) Log.i("Tabside", line)
    }

    @Synchronized
    fun add(context: Context, line: String) {
        if (!on) return
        note(line)
        val f = file(context)
        if (f.length() > MAX) f.delete()
        f.appendText(SimpleDateFormat("HH:mm:ss", Locale.ROOT).format(Date()) + " " + line + "\n")
    }

    @Synchronized
    fun read(context: Context): String = file(context).takeIf { it.exists() }?.readText().orEmpty()

    @Synchronized
    fun clear(context: Context) {
        file(context).delete()
    }

    fun device(context: Context): String {
        val home = context.packageManager
            .resolveActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), 0)
            ?.activityInfo?.packageName
        return "Tabside ${BuildConfig.VERSION_NAME} | ${Build.MANUFACTURER} ${Build.MODEL} | Android ${Build.VERSION.RELEASE} (${Build.VERSION.SDK_INT}) | ${Build.DISPLAY} | $home"
    }
}
