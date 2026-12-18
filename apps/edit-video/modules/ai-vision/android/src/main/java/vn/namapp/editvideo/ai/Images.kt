package vn.namapp.editvideo.ai

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import java.io.File
import java.io.FileNotFoundException
import java.io.FileOutputStream
import java.io.InputStream
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** Lỗi có mã ổn định để JS dịch ra lời (xem AiErrorCode trong src/ai/index.ts). */
class AiFailure(val code: String, message: String, cause: Throwable? = null) : Exception(message, cause)

/**
 * Đọc ảnh (xoay theo EXIF, thu nhỏ), ghi ảnh ra bộ nhớ đệm, và vài phép làm mờ rẻ dùng chung.
 * Ảnh ghi ra luôn là file mới (JPEG/PNG) nên không mang EXIF (vị trí, máy chụp) của ảnh gốc.
 */
object Images {
  const val MAX_SIDE = 2048

  fun open(context: Context, uri: String): InputStream {
    val u = if (uri.startsWith("/")) Uri.fromFile(File(uri)) else Uri.parse(uri)
    return when (u.scheme) {
      null, "file" -> File(u.path ?: uri).inputStream()
      else -> context.contentResolver.openInputStream(u) ?: throw FileNotFoundException(uri)
    }
  }

  /** Ảnh đúng chiều, cạnh dài không quá [maxSide], ARGB_8888 có thể sửa. */
  fun load(context: Context, uri: String, maxSide: Int = MAX_SIDE): Bitmap {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    try {
      open(context, uri).use { BitmapFactory.decodeStream(it, null, bounds) }
    } catch (t: FileNotFoundException) {
      throw AiFailure("BAD_IMAGE", "Không mở được ảnh", t)
    }
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw AiFailure("BAD_IMAGE", "Tệp không phải ảnh")
    var sample = 1
    while (max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= maxSide) sample *= 2
    val opts = BitmapFactory.Options().apply {
      inSampleSize = sample
      inPreferredConfig = Bitmap.Config.ARGB_8888
      inMutable = true
    }
    val raw = open(context, uri).use { BitmapFactory.decodeStream(it, null, opts) }
      ?: throw AiFailure("BAD_IMAGE", "Không đọc được ảnh")
    val orientation = try {
      open(context, uri).use {
        ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
      }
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
      ExifInterface.ORIENTATION_TRANSPOSE -> {
        m.postRotate(90f)
        m.postScale(-1f, 1f)
      }
      ExifInterface.ORIENTATION_TRANSVERSE -> {
        m.postRotate(270f)
        m.postScale(-1f, 1f)
      }
    }
    val longSide = max(raw.width, raw.height)
    if (longSide > maxSide) {
      val s = maxSide.toFloat() / longSide
      m.postScale(s, s)
    }
    if (m.isIdentity) return ensureArgb(raw)
    val out = Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, m, true)
    if (out !== raw) raw.recycle()
    return ensureArgb(out)
  }

  private fun ensureArgb(b: Bitmap): Bitmap {
    if (b.config == Bitmap.Config.ARGB_8888 && b.isMutable) return b
    val c = b.copy(Bitmap.Config.ARGB_8888, true)
    if (c !== b) b.recycle()
    return c
  }

  /** Bản thu nhỏ (giữ tỉ lệ) để cạnh dài ≤ [maxSide]; trả chính ảnh nếu đã nhỏ. */
  fun shrink(b: Bitmap, maxSide: Int): Bitmap {
    val longSide = max(b.width, b.height)
    if (longSide <= maxSide) return b
    val s = maxSide.toFloat() / longSide
    return Bitmap.createScaledBitmap(b, max(1, (b.width * s).roundToInt()), max(1, (b.height * s).roundToInt()), true)
  }

  fun dir(context: Context): File = File(context.cacheDir, "ai").apply { mkdirs() }

  fun newFile(context: Context, prefix: String, ext: String): File =
    File(dir(context), "$prefix-${System.currentTimeMillis()}-${(Math.random() * 1e6).toInt()}.$ext")

  fun saveJpeg(bmp: Bitmap, file: File, quality: Int = 92): String {
    FileOutputStream(file).use { bmp.compress(Bitmap.CompressFormat.JPEG, quality, it) }
    return Uri.fromFile(file).toString()
  }

  fun savePng(bmp: Bitmap, file: File): String {
    FileOutputStream(file).use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
    return Uri.fromFile(file).toString()
  }

  /** Xoá ảnh tạm cũ hơn [maxAgeMs]. */
  fun prune(context: Context, maxAgeMs: Long = 2L * 24 * 3600 * 1000) {
    val now = System.currentTimeMillis()
    dir(context).listFiles()?.forEach { if (now - it.lastModified() > maxAgeMs) it.delete() }
  }

  fun clear(context: Context) {
    dir(context).listFiles()?.forEach { it.delete() }
  }

  // -------------------------------------------------------------------------------------------
  // Làm mờ rẻ (hộp trượt tách hai chiều; ba lượt xấp xỉ Gauss)

  /** Làm mờ mảng một kênh [a] (w×h) bán kính [r], [passes] lượt. Trả mảng mới. */
  fun blurChannel(a: FloatArray, w: Int, h: Int, r: Int, passes: Int = 3): FloatArray {
    if (r <= 0) return a.copyOf()
    val src = a.copyOf()
    val tmp = FloatArray(a.size)
    repeat(passes) {
      boxH(src, tmp, w, h, r)
      boxV(tmp, src, w, h, r)
    }
    return src
  }

  private fun boxH(src: FloatArray, dst: FloatArray, w: Int, h: Int, r: Int) {
    val norm = 1f / (2 * r + 1)
    for (y in 0 until h) {
      val row = y * w
      var acc = 0f
      for (k in -r..r) acc += src[row + k.coerceIn(0, w - 1)]
      for (x in 0 until w) {
        dst[row + x] = acc * norm
        acc += src[row + min(w - 1, x + r + 1)] - src[row + max(0, x - r)]
      }
    }
  }

  private fun boxV(src: FloatArray, dst: FloatArray, w: Int, h: Int, r: Int) {
    val norm = 1f / (2 * r + 1)
    for (x in 0 until w) {
      var acc = 0f
      for (k in -r..r) acc += src[k.coerceIn(0, h - 1) * w + x]
      for (y in 0 until h) {
        dst[y * w + x] = acc * norm
        acc += src[min(h - 1, y + r + 1) * w + x] - src[max(0, y - r) * w + x]
      }
    }
  }

  /** Ảnh mờ mạnh (nền mờ): thu nhỏ 1/8, làm mờ, phóng lại. */
  fun blurred(src: Bitmap, strength: Float = 1f): Bitmap {
    val sw = max(8, src.width / 8)
    val sh = max(8, src.height / 8)
    val small = Bitmap.createScaledBitmap(src, sw, sh, true)
    val px = IntArray(sw * sh)
    small.getPixels(px, 0, sw, 0, 0, sw, sh)
    if (small !== src) small.recycle()
    val r = max(1, (max(sw, sh) * 0.02f * strength).roundToInt())
    val rr = FloatArray(px.size) { ((px[it] shr 16) and 0xff).toFloat() }
    val gg = FloatArray(px.size) { ((px[it] shr 8) and 0xff).toFloat() }
    val bb = FloatArray(px.size) { (px[it] and 0xff).toFloat() }
    val r2 = blurChannel(rr, sw, sh, r)
    val g2 = blurChannel(gg, sw, sh, r)
    val b2 = blurChannel(bb, sw, sh, r)
    for (i in px.indices) px[i] = Color.rgb(clamp255(r2[i]), clamp255(g2[i]), clamp255(b2[i]))
    val tiny = Bitmap.createBitmap(px, sw, sh, Bitmap.Config.ARGB_8888)
    val out = Bitmap.createScaledBitmap(tiny, src.width, src.height, true)
    if (out !== tiny) tiny.recycle()
    return out
  }

  /** Ảnh [bg] phủ kín khung w×h (cắt bớt phần thừa, giữa ảnh). */
  fun coverInto(bg: Bitmap, w: Int, h: Int): Bitmap {
    val s = max(w.toFloat() / bg.width, h.toFloat() / bg.height)
    val m = Matrix()
    m.postScale(s, s)
    m.postTranslate((w - bg.width * s) / 2f, (h - bg.height * s) / 2f)
    val out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    android.graphics.Canvas(out).drawBitmap(bg, m, android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG))
    return out
  }

  fun clamp255(v: Float): Int = if (v <= 0f) 0 else if (v >= 255f) 255 else (v + 0.5f).toInt()

  fun lum(c: Int): Int = (((c shr 16) and 0xff) * 77 + ((c shr 8) and 0xff) * 150 + (c and 0xff) * 29) shr 8
}
