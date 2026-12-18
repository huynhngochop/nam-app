package vn.namapp.hairstyle.vision

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream

/** Đọc, xoay đúng chiều, thu nhỏ và lưu ảnh. Ảnh lưu lại luôn là JPEG mới nên không còn EXIF (vị trí, máy chụp). */
object Images {
  fun open(context: Context, uri: String): InputStream {
    val u = Uri.parse(uri)
    return when (u.scheme) {
      null, "file" -> File(u.path ?: uri).inputStream()
      else -> requireNotNull(context.contentResolver.openInputStream(u)) { "Không mở được ảnh" }
    }
  }

  /** Ảnh đúng chiều, cạnh dài nhất không quá [maxSide]. */
  fun load(context: Context, uri: String, maxSide: Int): Bitmap {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    open(context, uri).use { BitmapFactory.decodeStream(it, null, bounds) }
    require(bounds.outWidth > 0 && bounds.outHeight > 0) { "Tệp không phải ảnh" }
    var sample = 1
    while (maxOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= maxSide) sample *= 2
    val opts = BitmapFactory.Options().apply {
      inSampleSize = sample
      inPreferredConfig = Bitmap.Config.ARGB_8888
    }
    val raw = open(context, uri).use { BitmapFactory.decodeStream(it, null, opts) }
      ?: throw IllegalArgumentException("Không đọc được ảnh")
    val orientation = try {
      open(context, uri).use { ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL) }
    } catch (_: Throwable) {
      ExifInterface.ORIENTATION_NORMAL
    }
    val m = Matrix()
    when (orientation) {
      ExifInterface.ORIENTATION_ROTATE_90 -> m.postRotate(90f)
      ExifInterface.ORIENTATION_ROTATE_180 -> m.postRotate(180f)
      ExifInterface.ORIENTATION_ROTATE_270 -> m.postRotate(270f)
      ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> m.postScale(-1f, 1f)
      ExifInterface.ORIENTATION_FLIP_VERTICAL -> m.postScale(1f, -1f)
      ExifInterface.ORIENTATION_TRANSPOSE -> { m.postRotate(90f); m.postScale(-1f, 1f) }
      ExifInterface.ORIENTATION_TRANSVERSE -> { m.postRotate(270f); m.postScale(-1f, 1f) }
    }
    val longSide = maxOf(raw.width, raw.height)
    if (longSide > maxSide) {
      val s = maxSide.toFloat() / longSide
      m.postScale(s, s)
    }
    if (m.isIdentity) return raw
    val out = Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, m, true)
    if (out !== raw) raw.recycle()
    return out
  }

  fun dir(context: Context, name: String): File = File(context.cacheDir, name).apply { mkdirs() }

  fun saveJpeg(bmp: Bitmap, file: File, quality: Int = 90): String {
    FileOutputStream(file).use { bmp.compress(Bitmap.CompressFormat.JPEG, quality, it) }
    return Uri.fromFile(file).toString()
  }

  /** Mặt nạ tóc lưu thành PNG xám (0 = không phải tóc, 255 = chắc chắn tóc). */
  fun saveMask(mask: FloatArray, w: Int, h: Int, file: File): String {
    val px = IntArray(w * h)
    for (i in px.indices) {
      val v = (mask[i].coerceIn(0f, 1f) * 255f + 0.5f).toInt()
      px[i] = Color.argb(255, v, v, v)
    }
    val bmp = Bitmap.createBitmap(px, w, h, Bitmap.Config.ARGB_8888)
    FileOutputStream(file).use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
    bmp.recycle()
    return Uri.fromFile(file).toString()
  }

  /** Đọc lại mặt nạ, co giãn về đúng cỡ ảnh. */
  fun loadMask(context: Context, uri: String, w: Int, h: Int): FloatArray {
    var bmp = open(context, uri).use { BitmapFactory.decodeStream(it) } ?: throw IllegalArgumentException("Thiếu mặt nạ tóc")
    if (bmp.width != w || bmp.height != h) {
      val s = Bitmap.createScaledBitmap(bmp, w, h, true)
      if (s !== bmp) bmp.recycle()
      bmp = s
    }
    val px = IntArray(w * h)
    bmp.getPixels(px, 0, w, 0, 0, w, h)
    bmp.recycle()
    return FloatArray(px.size) { ((px[it] shr 8) and 0xff) / 255f }
  }

  /** Xóa ảnh tạm cũ hơn [maxAgeMs] để bộ nhớ đệm không phình. */
  fun prune(dir: File, maxAgeMs: Long) {
    val now = System.currentTimeMillis()
    dir.listFiles()?.forEach { if (now - it.lastModified() > maxAgeMs) it.delete() }
  }
}
