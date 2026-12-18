package vn.namapp.matnha.camkit

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray

/**
 * Widget màn hình chính: 4 ảnh chụp gần nhất của 4 camera đã ghim, chạm vào ô thì mở camera đó.
 * App tự cập nhật (updateWidget) sau mỗi lần chụp ảnh nền; widget không tự tải gì, không tốn pin.
 */
class CamWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    render(context, manager, ids)
  }

  companion object {
    private const val PREFS = "camkit_widget"
    private const val KEY = "items"
    private val IMG = intArrayOf(R.id.cw_img0, R.id.cw_img1, R.id.cw_img2, R.id.cw_img3)
    private val TXT = intArrayOf(R.id.cw_txt0, R.id.cw_txt1, R.id.cw_txt2, R.id.cw_txt3)
    private val CELL = intArrayOf(R.id.cw_cell0, R.id.cw_cell1, R.id.cw_cell2, R.id.cw_cell3)

    /** items: JSON [{ id, name, path }] tối đa 4 mục; path là đường dẫn file ảnh (không có file://). */
    fun save(context: Context, json: String) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json).apply()
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, CamWidget::class.java))
      if (ids.isNotEmpty()) render(context, manager, ids)
    }

    fun installed(context: Context): Int =
      AppWidgetManager.getInstance(context).getAppWidgetIds(ComponentName(context, CamWidget::class.java)).size

    private fun render(context: Context, manager: AppWidgetManager, ids: IntArray) {
      val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "[]") ?: "[]"
      val arr = try {
        JSONArray(raw)
      } catch (_: Throwable) {
        JSONArray()
      }
      for (wid in ids) {
        val rv = RemoteViews(context.packageName, R.layout.cam_widget)
        rv.setViewVisibility(R.id.cw_empty, if (arr.length() == 0) View.VISIBLE else View.GONE)
        for (i in 0 until 4) {
          val o = if (i < arr.length()) arr.optJSONObject(i) else null
          if (o == null) {
            rv.setViewVisibility(CELL[i], if (i < 2 && arr.length() == 0) View.GONE else View.INVISIBLE)
            continue
          }
          rv.setViewVisibility(CELL[i], View.VISIBLE)
          rv.setTextViewText(TXT[i], o.optString("name"))
          val bmp = decode(o.optString("path"))
          if (bmp != null) rv.setImageViewBitmap(IMG[i], bmp) else rv.setImageViewResource(IMG[i], android.R.color.black)
          val link = Intent(Intent.ACTION_VIEW, Uri.parse("matnha://camera/" + Uri.encode(o.optString("id"))))
            .setPackage(context.packageName)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          rv.setOnClickPendingIntent(
            CELL[i],
            PendingIntent.getActivity(context, wid * 10 + i, link, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT),
          )
        }
        manager.updateAppWidget(wid, rv)
      }
    }

    /** Ảnh nhỏ (rộng ~320 px) để không vượt giới hạn bộ nhớ của RemoteViews. */
    private fun decode(path: String): Bitmap? {
      if (path.isBlank()) return null
      return try {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(path, bounds)
        var sample = 1
        while (bounds.outWidth / (sample * 2) >= 320) sample *= 2
        BitmapFactory.decodeFile(path, BitmapFactory.Options().apply { inSampleSize = sample })
      } catch (_: Throwable) {
        null
      }
    }
  }
}
