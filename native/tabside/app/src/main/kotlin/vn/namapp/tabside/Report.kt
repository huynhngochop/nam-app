package vn.namapp.tabside

import android.content.Context
import android.os.Build
import android.util.Log
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Nhật ký kết quả đóng app, để so các hãng máy. Chỉ nằm trên máy cho tới khi người dùng bấm Chia sẻ. */
object Report {
    private const val MAX = 120_000L

    private fun file(context: Context) = File(context.filesDir, "report.txt")

    @Synchronized
    fun add(context: Context, line: String) {
        Log.i("Tabside", line)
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
        val version = context.packageManager.getPackageInfo(context.packageName, 0).versionName
        val home = context.packageManager
            .resolveActivity(android.content.Intent(android.content.Intent.ACTION_MAIN).addCategory(android.content.Intent.CATEGORY_HOME), 0)
            ?.activityInfo?.packageName
        return "Tabside $version | ${Build.MANUFACTURER} ${Build.MODEL} | Android ${Build.VERSION.RELEASE} (${Build.VERSION.SDK_INT}) | ${Build.DISPLAY} | $home"
    }
}
