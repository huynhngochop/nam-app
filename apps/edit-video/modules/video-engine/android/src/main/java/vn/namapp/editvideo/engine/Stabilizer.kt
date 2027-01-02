package vn.namapp.editvideo.engine

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Matrix
import android.media.MediaMetadataRetriever
import android.os.Build
import androidx.annotation.OptIn
import androidx.annotation.RequiresApi
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.MatrixTransformation
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * C10 chống rung (offline, không mô hình). Hai bước:
 *  1. Đo: giải mã lần lượt các khung của đoạn [inMs, outMs] (getFramesAtIndex, giải mã tuần tự nên nhanh), thu nhỏ còn
 *     ~128 px xám, tìm độ dịch toàn khung giữa hai khung liền nhau bằng khớp khối (tổng sai khác tuyệt đối, ±8 px, tinh
 *     chỉnh dưới 1 px bằng parabol). Cộng dồn thành quỹ đạo máy quay, làm mượt bằng Gauss, phần lệch là rung.
 *  2. Áp: hiệu ứng ma trận phóng to nhẹ (giấu viền) và dịch ngược phần rung theo thời gian của khung.
 * Kết quả đo lưu ở cache/stabilize theo (nguồn, điểm vào, điểm ra), lần sau dùng lại ngay. Chỉ dịch ngang/dọc (rung tay
 * phổ biến nhất); xoay chưa bù.
 */
object Stabilizer {
  /** Đổi khi thuật toán đổi, để bỏ bản cache cũ. */
  private const val VERSION = 1

  /** Đoạn dài hơn thì bỏ qua: đo cần giải mã cả đoạn. */
  const val MAX_MS = 120_000L
  private const val ANALYZE_W = 128
  private const val SEARCH = 8
  private const val BATCH = 4

  /** Mức 1..3: phóng (giấu viền) và độ mượt (giây, độ lệch chuẩn của Gauss). */
  private val ZOOM = floatArrayOf(1f, 1.06f, 1.1f, 1.16f)
  private val SIGMA_S = floatArrayOf(0f, 0.25f, 0.5f, 1.0f)

  /** Quỹ đạo đã đo: độ dịch (tỉ lệ theo chiều rộng/cao khung) tại từng mốc thời gian nguồn (ms, tính từ inMs). */
  class Track(val timesMs: LongArray, val dx: FloatArray, val dy: FloatArray) {
    val isEmpty: Boolean get() = timesMs.size < 2
  }

  private fun cacheFile(context: Context, uri: String, inMs: Long, outMs: Long): File =
    File(UriIO.cacheDir(context, "stabilize"), "${UriIO.sha1("$uri|$inMs|$outMs|$VERSION")}.bin")

  /** Quỹ đạo rung của đoạn; đo mới nếu chưa có. Chặn luồng gọi, gọi ở luồng nền. null nếu máy không đo được. */
  @Synchronized
  fun track(context: Context, uri: String, inMs: Long, outMs: Long): Track? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return null
    if (outMs <= inMs || outMs - inMs > MAX_MS) return null
    val f = cacheFile(context, uri, inMs, outMs)
    if (f.exists() && f.length() > 0) runCatching { return read(f) }
    val t = try {
      measure(context, uri, inMs, outMs)
    } catch (e: Throwable) {
      android.util.Log.w("VideoEngine", "stabilize measure failed", e)
      return null
    } ?: return null
    val tmp = File(f.parentFile, f.name + ".tmp")
    runCatching {
      write(tmp, t)
      tmp.renameTo(f)
    }
    tmp.delete()
    return t
  }

  /**
   * Hiệu ứng bù rung cho một clip. `startMs`/`durationMs` là chỗ của clip trên timeline (thời gian khung có thể tính từ
   * đầu dự án hoặc từ đầu clip, như ClipEffect); `speed` đổi thời gian timeline sang thời gian nguồn.
   */
  @OptIn(UnstableApi::class)
  fun effect(track: Track, level: Int, startMs: Long, durationMs: Long, speed: Float): MatrixTransformation {
    val lv = level.coerceIn(1, 3)
    val zoom = ZOOM[lv]
    val corr = corrections(track, SIGMA_S[lv], zoom)
    val startUs = startMs * 1000
    val durUs = max(1L, durationMs * 1000)
    val m = Matrix()
    return MatrixTransformation { pts ->
      val r = pts - startUs
      val relUs = when {
        r in -TOLERANCE_US..(durUs + TOLERANCE_US) -> r.coerceIn(0, durUs)
        pts in 0..(durUs + TOLERANCE_US) -> pts.coerceIn(0, durUs)
        else -> r.coerceIn(0, durUs)
      }
      val srcMs = (relUs / 1000.0 * speed).toLong()
      val i = indexAt(track.timesMs, srcMs)
      // Phóng zoom lần rồi dịch phần rung bù lại (toạ độ chuẩn −1..1). Dấu của phép dịch đo trên máy ảo (e2e 22,
      // tools/qc/stabilize-check.py, 02/01/2027): dịch theo +corr (x) / −corr (y) thì video xuất rung gấp ~2,2 lần nguồn,
      // chuyển động cùng chiều với rung gốc (tương quan +0,42 / +0,68 ở cùng khung), tức ma trận của Media3 áp theo
      // chiều ngược với toạ độ đo: đổi dấu cả hai trục.
      m.reset()
      m.setScale(zoom, zoom)
      m.postTranslate(-corr[0][i] * 2f * zoom, corr[1][i] * 2f * zoom)
      m
    }
  }

  /** Phần bù (mượt − thô), đã kẹp trong biên mà độ phóng che được. [0] = x, [1] = y (tỉ lệ khung). */
  private fun corrections(t: Track, sigmaS: Float, zoom: Float): Array<FloatArray> {
    val n = t.timesMs.size
    val stepMs = if (n > 1) max(1L, (t.timesMs[n - 1] - t.timesMs[0]) / (n - 1)) else 33L
    val sigma = max(1f, sigmaS * 1000f / stepMs)
    val radius = (sigma * 3f).roundToInt()
    val w = FloatArray(radius * 2 + 1) { k -> exp(-((k - radius) * (k - radius)) / (2f * sigma * sigma)) }
    // Biên che được: khung phóng zoom lần thì mỗi phía dư (zoom−1)/2 khung.
    val margin = (zoom - 1f) / (2f * zoom) * 0.95f
    val out = Array(2) { FloatArray(n) }
    for ((axis, raw) in listOf(t.dx, t.dy).withIndex()) {
      for (i in 0 until n) {
        var s = 0f
        var ws = 0f
        for (k in -radius..radius) {
          val j = (i + k).coerceIn(0, n - 1)
          s += raw[j] * w[k + radius]
          ws += w[k + radius]
        }
        out[axis][i] = (s / ws - raw[i]).coerceIn(-margin, margin)
      }
    }
    return out
  }

  private fun indexAt(times: LongArray, ms: Long): Int {
    var lo = 0
    var hi = times.size - 1
    while (lo < hi) {
      val mid = (lo + hi + 1) ushr 1
      if (times[mid] <= ms) lo = mid else hi = mid - 1
    }
    return lo
  }

  // -------------------------------------------------------------------------------------------
  // Đo

  @RequiresApi(Build.VERSION_CODES.P)
  private fun measure(context: Context, uri: String, inMs: Long, outMs: Long): Track? {
    val r = MediaMetadataRetriever()
    try {
      Probe.setSource(context, r, uri)
      val count = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_FRAME_COUNT)?.toIntOrNull() ?: return null
      val durMs = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: return null
      if (count < 2 || durMs <= 0) return null
      val first = ((inMs.toDouble() / durMs) * count).toInt().coerceIn(0, count - 1)
      val last = ((min(outMs, durMs).toDouble() / durMs) * count).toInt().coerceIn(first, count - 1)
      if (last - first < 1) return null
      // Khung của getFramesAtIndex có thể chưa xoay theo siêu dữ liệu, còn khung Media3 đưa vào hiệu ứng đã xoay:
      // đổi độ dịch đo được sang hướng hiển thị.
      val rot = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toIntOrNull()?.let { ((it % 360) + 360) % 360 } ?: 0
      val rawW = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull() ?: 0
      val rawH = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull() ?: 0
      var unrotated: Boolean? = null
      val frameMs = durMs.toDouble() / count
      val times = ArrayList<Long>(last - first + 1)
      val xs = ArrayList<Float>(last - first + 1)
      val ys = ArrayList<Float>(last - first + 1)
      var prev: Gray? = null
      var x = 0f
      var y = 0f
      var idx = first
      while (idx <= last) {
        val n = min(BATCH, last - idx + 1)
        val frames = r.getFramesAtIndex(idx, n)
        for ((k, bmp) in frames.withIndex()) {
          if (unrotated == null) {
            // Khung xoay 90/270 mà vẫn đúng chiều rộng/cao gốc là khung chưa xoay.
            unrotated = rot != 0 && (rot == 180 || (rawW != rawH && bmp.width == rawW && bmp.height == rawH))
          }
          val g = Gray.of(bmp)
          bmp.recycle()
          val p = prev
          if (p != null) {
            val (sx, sy) = shift(p, g)
            val fx = sx / g.w
            val fy = sy / g.h
            if (unrotated == true) {
              when (rot) {
                90 -> { x -= fy; y += fx }
                180 -> { x -= fx; y -= fy }
                270 -> { x += fy; y -= fx }
                else -> { x += fx; y += fy }
              }
            } else {
              x += fx
              y += fy
            }
          }
          prev = g
          times.add(((idx + k) * frameMs - inMs).toLong().coerceAtLeast(0L))
          xs.add(x)
          ys.add(y)
        }
        idx += n
      }
      return Track(times.toLongArray(), xs.toFloatArray(), ys.toFloatArray())
    } finally {
      runCatching { r.release() }
    }
  }

  /** Khung xám thu nhỏ. */
  private class Gray(val w: Int, val h: Int, val px: IntArray) {
    companion object {
      fun of(src: Bitmap): Gray {
        val w = ANALYZE_W
        val h = max(16, (src.height.toFloat() / src.width * w).roundToInt())
        val small = Bitmap.createScaledBitmap(src, w, h, true)
        val argb = IntArray(w * h)
        small.getPixels(argb, 0, w, 0, 0, w, h)
        if (small !== src) small.recycle()
        val g = IntArray(w * h)
        for (i in argb.indices) {
          val c = argb[i]
          g[i] = (((c shr 16) and 0xff) * 77 + ((c shr 8) and 0xff) * 150 + (c and 0xff) * 29) shr 8
        }
        return Gray(w, h, g)
      }
    }
  }

  /** Độ dịch (px của khung thu nhỏ) của khung b so với a: nội dung a ở (x, y) nằm ở (x + sx, y + sy) trong b. */
  private fun shift(a: Gray, b: Gray): Pair<Float, Float> {
    val w = a.w
    val h = a.h
    val m = SEARCH
    val sad = Array(2 * m + 1) { LongArray(2 * m + 1) }
    var best = Long.MAX_VALUE
    var bx = 0
    var by = 0
    // Chỉ so vùng giữa (bỏ viền SEARCH px), lấy mẫu cách 2 px cho nhanh.
    for (dy in -m..m) {
      for (dx in -m..m) {
        var s = 0L
        var y = m
        while (y < h - m) {
          val ra = y * w
          val rb = (y + dy) * w
          var xx = m
          while (xx < w - m) {
            s += abs(a.px[ra + xx] - b.px[rb + xx + dx])
            xx += 2
          }
          y += 2
        }
        sad[dy + m][dx + m] = s
        if (s < best) {
          best = s
          bx = dx
          by = dy
        }
      }
    }
    fun sub(l: Long, c: Long, r: Long): Float {
      val d = (l - 2 * c + r).toFloat()
      return if (d <= 0f) 0f else ((l - r) / (2f * d)).coerceIn(-0.5f, 0.5f)
    }
    val fx = if (bx > -m && bx < m) sub(sad[by + m][bx + m - 1], best, sad[by + m][bx + m + 1]) else 0f
    val fy = if (by > -m && by < m) sub(sad[by + m - 1][bx + m], best, sad[by + m + 1][bx + m]) else 0f
    return Pair(bx + fx, by + fy)
  }

  // -------------------------------------------------------------------------------------------
  // Cache

  private fun write(f: File, t: Track) {
    DataOutputStream(f.outputStream().buffered()).use { o ->
      o.writeInt(t.timesMs.size)
      for (i in t.timesMs.indices) {
        o.writeLong(t.timesMs[i])
        o.writeFloat(t.dx[i])
        o.writeFloat(t.dy[i])
      }
    }
  }

  private fun read(f: File): Track {
    DataInputStream(f.inputStream().buffered()).use { s ->
      val n = s.readInt()
      require(n in 0..1_000_000)
      val ts = LongArray(n)
      val xs = FloatArray(n)
      val ys = FloatArray(n)
      for (i in 0 until n) {
        ts[i] = s.readLong()
        xs[i] = s.readFloat()
        ys[i] = s.readFloat()
      }
      return Track(ts, xs, ys)
    }
  }

  private const val TOLERANCE_US = 40_000L
}
