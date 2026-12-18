package vn.namapp.editvideo.engine

import android.content.ContentValues
import android.content.Context
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException

/**
 * Lưu video đã xuất vào thư viện ảnh (thư mục Movies/<tên app>) qua MediaStore.
 *
 * Android 10 trở lên: không cần quyền nào (app chỉ thêm file của chính mình), nên app không khai báo
 * READ_MEDIA_IMAGES / READ_MEDIA_VIDEO (chính sách quyền ảnh và video của Google Play).
 * Android 9 trở xuống: cần WRITE_EXTERNAL_STORAGE (khai báo maxSdkVersion=28), giao diện xin quyền trước khi gọi.
 */
object GallerySaver {
  private const val MIME = "video/mp4"

  /** Trả về URI của video trong thư viện (content:// hoặc file://). */
  fun save(context: Context, uri: String, displayName: String): String {
    val src = File(UriIO.parse(uri).path ?: uri)
    if (!src.isFile) throw FileNotFoundException("Không thấy video đã xuất: $uri")
    val name = fileName(displayName.ifBlank { src.nameWithoutExtension })
    val album = albumName(context)
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) saveQ(context, src, name, album) else saveLegacy(context, src, name, album)
  }

  private fun saveQ(context: Context, src: File, name: String, album: String): String {
    val resolver = context.contentResolver
    val values = ContentValues().apply {
      put(MediaStore.Video.Media.DISPLAY_NAME, name)
      put(MediaStore.Video.Media.MIME_TYPE, MIME)
      put(MediaStore.Video.Media.RELATIVE_PATH, "${Environment.DIRECTORY_MOVIES}/$album")
      put(MediaStore.Video.Media.IS_PENDING, 1)
    }
    val collection = MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
    val item = resolver.insert(collection, values) ?: throw IOException("Thư viện ảnh không nhận file mới")
    try {
      val out = resolver.openOutputStream(item) ?: throw IOException("Không mở được file trong thư viện ảnh")
      out.use { o -> src.inputStream().use { it.copyTo(o, BUFFER) } }
      values.clear()
      values.put(MediaStore.Video.Media.IS_PENDING, 0)
      resolver.update(item, values, null, null)
    } catch (t: Throwable) {
      try {
        resolver.delete(item, null, null)
      } catch (_: Throwable) {
        // dọn file dở là việc phụ
      }
      throw noSpaceOr(t)
    }
    return item.toString()
  }

  @Suppress("DEPRECATION")
  private fun saveLegacy(context: Context, src: File, name: String, album: String): String {
    val dir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES), album)
    if (!dir.isDirectory && !dir.mkdirs()) throw SecurityException("Chưa có quyền lưu vào thư viện ảnh")
    var dst = File(dir, name)
    var n = 1
    while (dst.exists()) dst = File(dir, name.removeSuffix(".mp4") + " (${n++}).mp4")
    try {
      src.copyTo(dst, overwrite = false, bufferSize = BUFFER)
    } catch (t: Throwable) {
      dst.delete()
      throw noSpaceOr(t)
    }
    MediaScannerConnection.scanFile(context, arrayOf(dst.absolutePath), arrayOf(MIME), null)
    return Uri.fromFile(dst).toString()
  }

  private fun noSpaceOr(t: Throwable): Throwable =
    if (t is IOException && (t.message ?: "").contains("ENOSPC")) EngineFailure("NO_SPACE", "Máy hết dung lượng trống", t) else t

  /** Tên file an toàn cho mọi máy: bỏ ký tự cấm trong tên file, tối đa 80 ký tự, đuôi .mp4. */
  fun fileName(raw: String): String {
    val base = raw.replace(Regex("""[\\/:*?"<>|\u0000-\u001F]"""), " ").replace(Regex("\\s+"), " ").trim()
      .removeSuffix(".mp4").take(80).trim()
    return (base.ifBlank { "video-${System.currentTimeMillis()}" }) + ".mp4"
  }

  /** Thư mục con theo tên app đang cài (đổi tên app thì thư mục đi theo). */
  private fun albumName(context: Context): String {
    val label = try {
      context.applicationInfo.loadLabel(context.packageManager).toString()
    } catch (_: Throwable) {
      ""
    }
    return label.replace(Regex("""[\\/:*?"<>|\u0000-\u001F]"""), " ").trim().ifBlank { "Video" }
  }

  private const val BUFFER = 1 shl 16
}
