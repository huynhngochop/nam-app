package vn.namapp.editvideo.engine

import android.app.ActivityManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.graphics.Typeface
import android.media.ExifInterface
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import java.io.File
import java.io.FileNotFoundException
import java.io.FileOutputStream
import java.io.InputStream
import java.nio.ByteOrder
import java.security.MessageDigest
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** Đọc file theo URI: file://, content://, đường dẫn trần, asset:/ (tài sản đóng trong app). */
object UriIO {
  /**
   * Bản release của Expo đóng ảnh, phông, nhạc trong APK thành tài nguyên Android: Asset.localUri chỉ là tên (vd.
   * "assets_demo_lake"), không phải file. Tên trơn như vậy đổi thành android.resource://<gói>/<loại>/<tên>, dạng mà
   * ContentResolver, MediaMetadataRetriever và Media3 (DefaultDataSource) đều đọc được.
   */
  private val RES_NAME = Regex("^[a-z0-9_]+$")

  @Volatile
  var app: Context? = null

  fun parse(uri: String): Uri {
    if (uri.startsWith("/")) return Uri.fromFile(File(uri))
    if (RES_NAME.matches(uri)) {
      val c = app
      if (c != null) {
        for (type in arrayOf("raw", "drawable")) {
          if (c.resources.getIdentifier(uri, type, c.packageName) != 0) {
            return Uri.parse("android.resource://${c.packageName}/$type/$uri")
          }
        }
      }
    }
    return Uri.parse(uri)
  }

  fun open(context: Context, uri: String): InputStream {
    val u = parse(uri)
    return when (u.scheme) {
      "asset" -> context.assets.open(u.path!!.trimStart('/'))
      "file", null -> File(u.path ?: uri).inputStream()
      else -> context.contentResolver.openInputStream(u) ?: throw FileNotFoundException(uri)
    }
  }

  fun exists(context: Context, uri: String): Boolean = try {
    open(context, uri).close()
    true
  } catch (_: Exception) {
    false
  }

  /**
   * Độ dài cả file (µs), có bộ nhớ đệm. CompositionPlayer của Media3 bắt mọi EditedMediaItem khai độ dài
   * (thiếu thì setComposition ném IllegalStateException và xem trước không chạy).
   */
  private val durations = java.util.concurrent.ConcurrentHashMap<String, Long>()

  fun durationUs(context: Context, uri: String): Long {
    durations[uri]?.let { return it }
    val r = MediaMetadataRetriever()
    val us = try {
      Probe.setSource(context, r, uri)
      (r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L) * 1000
    } catch (_: Exception) {
      0L
    } finally {
      try {
        r.release()
      } catch (_: Exception) {
      }
    }
    if (us > 0) durations[uri] = us
    return us
  }

  /** Đường dẫn file thật (font cần file). content:// thì chép vào bộ nhớ đệm một lần. */
  fun localFile(context: Context, uri: String, dir: String, ext: String): File {
    val u = parse(uri)
    if (u.scheme == "file" || u.scheme == null) return File(u.path ?: uri)
    val out = File(cacheDir(context, dir), sha1(uri) + ext)
    if (!out.exists()) {
      open(context, uri).use { input -> FileOutputStream(out).use { input.copyTo(it) } }
    }
    return out
  }

  fun cacheDir(context: Context, name: String): File =
    File(context.cacheDir, "video-engine/$name").apply { mkdirs() }

  fun sha1(s: String): String =
    MessageDigest.getInstance("SHA-1").digest(s.toByteArray()).joinToString("") { "%02x".format(it) }.take(24)
}

object DeviceInfo {
  fun isLowEnd(context: Context): Boolean {
    val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    val mem = ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }
    return am.isLowRamDevice || mem.totalMem < 3L * 1024 * 1024 * 1024 || Runtime.getRuntime().availableProcessors() <= 4
  }
}

/** Giải mã ảnh có giới hạn cạnh dài và xoay theo EXIF, lưu JPEG vào bộ nhớ đệm để Media3 đọc nhẹ. */
object Images {
  fun orientationDegrees(context: Context, uri: String): Int = try {
    val o = UriIO.open(context, uri).use {
      ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
    }
    when (o) {
      ExifInterface.ORIENTATION_ROTATE_90, ExifInterface.ORIENTATION_TRANSPOSE -> 90
      ExifInterface.ORIENTATION_ROTATE_180, ExifInterface.ORIENTATION_FLIP_VERTICAL -> 180
      ExifInterface.ORIENTATION_ROTATE_270, ExifInterface.ORIENTATION_TRANSVERSE -> 270
      else -> 0
    }
  } catch (_: Exception) {
    0
  }

  /** Kích thước gốc (chưa xoay). */
  fun bounds(context: Context, uri: String): Pair<Int, Int> {
    val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    UriIO.open(context, uri).use { BitmapFactory.decodeStream(it, null, o) }
    if (o.outWidth <= 0 || o.outHeight <= 0) throw UnsupportedFormatException("Không đọc được ảnh")
    return Pair(o.outWidth, o.outHeight)
  }

  /** Bitmap có cạnh dài ≤ maxPx, đã xoay đúng chiều. */
  fun decode(context: Context, uri: String, maxPx: Int, config: Bitmap.Config = Bitmap.Config.ARGB_8888): Bitmap {
    val (w, h) = bounds(context, uri)
    var sample = 1
    while (max(w, h) / (sample * 2) >= maxPx) sample *= 2
    val opts = BitmapFactory.Options().apply {
      inSampleSize = sample
      inPreferredConfig = config
    }
    var bmp = UriIO.open(context, uri).use { BitmapFactory.decodeStream(it, null, opts) }
      ?: throw UnsupportedFormatException("Không giải mã được ảnh")
    val rot = orientationDegrees(context, uri)
    val long = max(bmp.width, bmp.height)
    val scale = if (long > maxPx) maxPx.toFloat() / long else 1f
    if (rot != 0 || scale < 1f) {
      val m = Matrix().apply {
        postScale(scale, scale)
        postRotate(rot.toFloat())
      }
      val out = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
      if (out !== bmp) bmp.recycle()
      bmp = out
    }
    return bmp
  }

  /** Ảnh cho clip: JPEG đã thu nhỏ trong bộ nhớ đệm. Gọi lại với cùng tham số thì dùng lại file cũ. */
  fun prepare(context: Context, uri: String, maxPx: Int): File {
    val dir = UriIO.cacheDir(context, "img")
    val out = File(dir, UriIO.sha1("$uri|$maxPx|${stamp(uri)}") + ".jpg")
    if (out.exists() && out.length() > 0) return out
    val bmp = decode(context, uri, maxPx)
    try {
      val tmp = File(dir, out.name + ".part")
      FileOutputStream(tmp).use { bmp.compress(Bitmap.CompressFormat.JPEG, 92, it) }
      tmp.renameTo(out)
    } finally {
      bmp.recycle()
    }
    return out
  }

  /** Thay đổi khi file gốc đổi (cùng đường dẫn, nội dung mới). */
  private fun stamp(uri: String): Long {
    val u = UriIO.parse(uri)
    return if (u.scheme == "file" || u.scheme == null) File(u.path ?: uri).lastModified() else 0L
  }

  fun isImage(context: Context, uri: String): Boolean {
    val lower = uri.lowercase()
    if (IMAGE_EXT.any { lower.endsWith(it) }) return true
    if (uri.startsWith("content:")) {
      val type = context.contentResolver.getType(Uri.parse(uri)) ?: return false
      return type.startsWith("image/")
    }
    return false
  }

  private val IMAGE_EXT = listOf(".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".bmp", ".gif", ".avif")
}

class UnsupportedFormatException(message: String) : Exception(message)

object Fonts {
  private val cache = HashMap<String, Typeface?>()

  @Synchronized
  fun load(context: Context, uri: String): Typeface? = cache.getOrPut(uri) {
    try {
      Typeface.createFromFile(UriIO.localFile(context, uri, "font", ".ttf"))
    } catch (_: Exception) {
      null
    }
  }
}

object Probe {
  fun run(context: Context, uri: String): Map<String, Any?> {
    if (!UriIO.exists(context, uri)) throw FileNotFoundException(uri)
    if (Images.isImage(context, uri)) {
      val (w, h) = Images.bounds(context, uri)
      val rot = Images.orientationDegrees(context, uri)
      val swap = rot == 90 || rot == 270
      return mapOf(
        "kind" to "image",
        "width" to if (swap) h else w,
        "height" to if (swap) w else h,
        "durationMs" to 0,
        "hasAudio" to false,
        "fps" to 0,
        "rotation" to rot,
        "mimeType" to null,
      )
    }
    val r = MediaMetadataRetriever()
    try {
      setSource(context, r, uri)
      val hasVideo = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_VIDEO) == "yes"
      val hasAudio = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO) == "yes"
      if (!hasVideo && !hasAudio) throw UnsupportedFormatException("File không có hình hay tiếng")
      val w = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull() ?: 0
      val h = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull() ?: 0
      val rot = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toIntOrNull() ?: 0
      val dur = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
      val fps = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_CAPTURE_FRAMERATE)?.toFloatOrNull()
        ?: frameRate(context, uri)
      val swap = rot == 90 || rot == 270
      return mapOf(
        "kind" to if (hasVideo) "video" else "audio",
        "width" to if (swap) h else w,
        "height" to if (swap) w else h,
        "durationMs" to dur,
        "hasAudio" to hasAudio,
        "fps" to fps,
        "rotation" to rot,
        "mimeType" to r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_MIMETYPE),
      )
    } catch (e: RuntimeException) {
      throw UnsupportedFormatException(e.message ?: "Không đọc được file")
    } finally {
      r.release()
    }
  }

  private fun frameRate(context: Context, uri: String): Float {
    val ex = MediaExtractor()
    return try {
      setSource(context, ex, uri)
      for (i in 0 until ex.trackCount) {
        val f = ex.getTrackFormat(i)
        if (f.getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true && f.containsKey(MediaFormat.KEY_FRAME_RATE)) {
          return f.getInteger(MediaFormat.KEY_FRAME_RATE).toFloat()
        }
      }
      0f
    } catch (_: Exception) {
      0f
    } finally {
      ex.release()
    }
  }

  fun setSource(context: Context, r: MediaMetadataRetriever, uri: String) {
    val u = UriIO.parse(uri)
    if (u.scheme == "file" || u.scheme == null) r.setDataSource(u.path) else r.setDataSource(context, u)
  }

  fun setSource(context: Context, ex: MediaExtractor, uri: String) {
    val u = UriIO.parse(uri)
    if (u.scheme == "file" || u.scheme == null) ex.setDataSource(u.path!!) else ex.setDataSource(context, u, null)
  }
}

/** Ảnh nhỏ cho dải phim trên timeline. Lưu đĩa, lần sau lấy lại ngay. */
object Thumbnails {
  fun run(context: Context, uri: String, timesMs: List<Long>, height: Int): List<Map<String, Any>> {
    val h = height.coerceIn(32, 720)
    val dir = UriIO.cacheDir(context, "thumb")
    val key = UriIO.sha1(uri)
    if (Images.isImage(context, uri)) {
      val out = File(dir, "$key-img-$h.jpg")
      if (!out.exists()) {
        val bmp = Images.decode(context, uri, h * 3)
        val s = scaleToHeight(bmp, h)
        save(s, out)
        if (s !== bmp) bmp.recycle()
        s.recycle()
      }
      val (w, hh) = jpegSize(out)
      return timesMs.map { mapOf("timeMs" to it, "uri" to Uri.fromFile(out).toString(), "width" to w, "height" to hh) }
    }
    val r = MediaMetadataRetriever()
    try {
      Probe.setSource(context, r, uri)
      val result = ArrayList<Map<String, Any>>(timesMs.size)
      for (t in timesMs) {
        val out = File(dir, "$key-$t-$h.jpg")
        if (!out.exists()) {
          val frame = frameAt(r, t, h) ?: continue
          val s = scaleToHeight(frame, h)
          save(s, out)
          if (s !== frame) frame.recycle()
          s.recycle()
        }
        val (w, hh) = jpegSize(out)
        result.add(mapOf("timeMs" to t, "uri" to Uri.fromFile(out).toString(), "width" to w, "height" to hh))
      }
      return result
    } catch (e: RuntimeException) {
      throw UnsupportedFormatException(e.message ?: "Không lấy được ảnh nhỏ")
    } finally {
      r.release()
    }
  }

  private fun frameAt(r: MediaMetadataRetriever, tMs: Long, h: Int): Bitmap? {
    val us = tMs * 1000
    return if (Build.VERSION.SDK_INT >= 27) {
      val vw = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull() ?: 0
      val vh = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull() ?: 0
      if (vw > 0 && vh > 0) {
        // Giải mã thẳng ở cỡ nhỏ: nhanh và ít bộ nhớ hơn lấy khung đầy đủ rồi thu nhỏ.
        val target = h * 2
        val scale = target.toFloat() / min(vw, vh)
        r.getScaledFrameAtTime(
          us,
          MediaMetadataRetriever.OPTION_CLOSEST_SYNC,
          max(16, (vw * scale).roundToInt()),
          max(16, (vh * scale).roundToInt()),
        )
      } else {
        r.getFrameAtTime(us, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
      }
    } else {
      r.getFrameAtTime(us, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
    }
  }

  private fun scaleToHeight(b: Bitmap, h: Int): Bitmap {
    if (b.height == h) return b
    val w = max(1, (b.width.toFloat() * h / b.height).roundToInt())
    return Bitmap.createScaledBitmap(b, w, h, true)
  }

  private fun save(b: Bitmap, out: File) {
    val tmp = File(out.parentFile, out.name + ".part")
    FileOutputStream(tmp).use { b.compress(Bitmap.CompressFormat.JPEG, 80, it) }
    tmp.renameTo(out)
  }

  private fun jpegSize(f: File): Pair<Int, Int> {
    val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(f.path, o)
    return Pair(o.outWidth, o.outHeight)
  }
}

/** Dạng sóng: đỉnh biên độ mỗi cột, giải mã tiếng bằng MediaCodec (phần cứng, không thư viện ngoài). */
object Waveforms {
  fun run(context: Context, uri: String, trimInMs: Long, trimOutMs: Long, buckets: Int): List<Float> {
    val n = buckets.coerceIn(1, 4000)
    val cacheFile = File(UriIO.cacheDir(context, "wave"), UriIO.sha1("$uri|$trimInMs|$trimOutMs|$n") + ".bin")
    if (cacheFile.exists() && cacheFile.length() == n.toLong()) {
      return cacheFile.readBytes().map { (it.toInt() and 0xFF) / 255f }
    }
    val ex = MediaExtractor()
    var codec: MediaCodec? = null
    try {
      Probe.setSource(context, ex, uri)
      var track = -1
      for (i in 0 until ex.trackCount) {
        if (ex.getTrackFormat(i).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true) {
          track = i
          break
        }
      }
      if (track < 0) return List(n) { 0f }
      ex.selectTrack(track)
      val format = ex.getTrackFormat(track)
      val durUs = if (format.containsKey(MediaFormat.KEY_DURATION)) format.getLong(MediaFormat.KEY_DURATION) else 0L
      val startUs = trimInMs * 1000
      val endUs = if (trimOutMs > 0) trimOutMs * 1000 else durUs
      if (endUs <= startUs) return List(n) { 0f }
      ex.seekTo(startUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
      val c = MediaCodec.createDecoderByType(format.getString(MediaFormat.KEY_MIME)!!)
      codec = c
      c.configure(format, null, null, 0)
      c.start()
      val peaks = FloatArray(n)
      val info = MediaCodec.BufferInfo()
      val span = (endUs - startUs).toDouble()
      var inputDone = false
      var outputDone = false
      while (!outputDone) {
        if (!inputDone) {
          val ii = c.dequeueInputBuffer(10_000)
          if (ii >= 0) {
            val buf = c.getInputBuffer(ii)!!
            val size = ex.readSampleData(buf, 0)
            if (size < 0 || ex.sampleTime > endUs) {
              c.queueInputBuffer(ii, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              inputDone = true
            } else {
              c.queueInputBuffer(ii, 0, size, ex.sampleTime, 0)
              ex.advance()
            }
          }
        }
        val oi = c.dequeueOutputBuffer(info, 10_000)
        if (oi >= 0) {
          if (info.size > 0 && info.presentationTimeUs >= startUs) {
            val buf = c.getOutputBuffer(oi)!!.order(ByteOrder.nativeOrder())
            buf.position(info.offset)
            buf.limit(info.offset + info.size)
            val shorts = buf.asShortBuffer()
            // Mỗi gói lấy mẫu thưa (khoảng 64 điểm) là đủ cho hình sóng, đỡ tốn CPU.
            val count = shorts.remaining()
            val step = max(1, count / 64)
            val b = (((info.presentationTimeUs - startUs) / span) * n).toInt()
            if (b in 0 until n) {
              var peak = peaks[b]
              var i = 0
              while (i < count) {
                val v = abs(shorts.get(i).toInt()) / 32768f
                if (v > peak) peak = v
                i += step
              }
              peaks[b] = peak
            }
          }
          c.releaseOutputBuffer(oi, false)
          if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) outputDone = true
        }
      }
      // Cột trống (gói thưa) lấy theo cột trước cho liền nét.
      for (i in 1 until n) if (peaks[i] == 0f) peaks[i] = peaks[i - 1] * 0.9f
      cacheFile.writeBytes(ByteArray(n) { (peaks[it].coerceIn(0f, 1f) * 255).roundToInt().toByte() })
      return peaks.toList()
    } catch (e: Exception) {
      throw UnsupportedFormatException(e.message ?: "Không đọc được tiếng")
    } finally {
      try {
        codec?.stop()
      } catch (_: Exception) {
      }
      codec?.release()
      ex.release()
    }
  }
}
