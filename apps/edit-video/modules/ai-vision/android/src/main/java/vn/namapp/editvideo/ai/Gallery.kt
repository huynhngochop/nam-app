package vn.namapp.editvideo.ai

import android.content.ContentValues
import android.content.Context
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import java.io.File
import java.io.IOException

/**
 * Lưu ảnh kết quả vào thư viện ảnh (Pictures/<tên app>) qua MediaStore. Android 10+ không cần quyền; Android 9 trở
 * xuống cần WRITE_EXTERNAL_STORAGE (maxSdkVersion=28, đã khai báo cho app), JS xin quyền trước khi gọi.
 */
object Gallery {
  fun save(context: Context, uri: String, displayName: String): String {
    val u = if (uri.startsWith("/")) Uri.fromFile(File(uri)) else Uri.parse(uri)
    val src = File(u.path ?: uri)
    if (!src.isFile) throw AiFailure("BAD_IMAGE", "Không thấy ảnh kết quả")
    val png = src.extension.equals("png", ignoreCase = true)
    val mime = if (png) "image/png" else "image/jpeg"
    val ext = if (png) ".png" else ".jpg"
    val base = displayName.replace(Regex("""[\\/:*?"<>|\u0000-\u001F]"""), " ").trim().take(80)
      .ifBlank { "anh-ai-${System.currentTimeMillis()}" }
    val name = base + ext
    val album = albumName(context)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      val resolver = context.contentResolver
      val values = ContentValues().apply {
        put(MediaStore.Images.Media.DISPLAY_NAME, name)
        put(MediaStore.Images.Media.MIME_TYPE, mime)
        put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/$album")
        put(MediaStore.Images.Media.IS_PENDING, 1)
      }
      val collection = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
      val item = resolver.insert(collection, values) ?: throw IOException("Thư viện ảnh không nhận file mới")
      try {
        val out = resolver.openOutputStream(item) ?: throw IOException("Không mở được file trong thư viện ảnh")
        out.use { o -> src.inputStream().use { it.copyTo(o) } }
        values.clear()
        values.put(MediaStore.Images.Media.IS_PENDING, 0)
        resolver.update(item, values, null, null)
      } catch (t: Throwable) {
        try {
          resolver.delete(item, null, null)
        } catch (_: Throwable) {
          // dọn file dở là việc phụ
        }
        throw t
      }
      return item.toString()
    }
    @Suppress("DEPRECATION")
    val dir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), album)
    if (!dir.isDirectory && !dir.mkdirs()) throw SecurityException("Chưa có quyền lưu vào thư viện ảnh")
    var dst = File(dir, name)
    var n = 1
    while (dst.exists()) dst = File(dir, "$base (${n++})$ext")
    src.copyTo(dst, overwrite = false)
    MediaScannerConnection.scanFile(context, arrayOf(dst.absolutePath), arrayOf(mime), null)
    return Uri.fromFile(dst).toString()
  }

  private fun albumName(context: Context): String {
    val label = try {
      context.applicationInfo.loadLabel(context.packageManager).toString()
    } catch (_: Throwable) {
      ""
    }
    return label.replace(Regex("""[\\/:*?"<>|\u0000-\u001F]"""), " ").trim().ifBlank { "Anh" }
  }
}
