package vn.namapp.editvideo.engine

import android.content.Context
import android.graphics.Bitmap
import android.media.MediaMetadataRetriever
import android.opengl.GLES20
import android.os.Build
import android.util.LruCache
import android.util.Pair
import androidx.annotation.OptIn
import androidx.media3.common.OverlaySettings
import androidx.media3.common.VideoCompositorSettings
import androidx.media3.common.VideoFrameProcessingException
import androidx.media3.common.util.GlProgram
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BaseGlShaderProgram
import androidx.media3.effect.GlEffect
import androidx.media3.effect.GlShaderProgram
import org.json.JSONArray
import org.json.JSONObject
import java.io.Closeable
import java.io.File
import java.io.FileOutputStream
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.zip.DataFormatException
import java.util.zip.Inflater
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

// =============================================================================================
// Đợt 3 (engine 0.3.0): lớp video chồng, hoà trộn, mặt nạ, chuyển động lặp, rãnh mặt nạ (.evmask), rãnh mốc mặt (.evface).
// =============================================================================================

/** Giữ đúng thứ tự BLEND_MODES ở catalog.ts: vị trí là mã số trong shader của lượt ghép. */
val SUPPORTED_BLENDS: List<String> = listOf(
  "normal", "multiply", "screen", "overlay", "darken", "lighten", "add", "difference", "soft-light", "color-dodge",
)

/** 0 = thường (cả mã lạ). */
fun blendCode(mode: String): Float = SUPPORTED_BLENDS.indexOf(mode).let { if (it < 0) 0f else it.toFloat() }

/** Giữ đúng thứ tự MASK_SHAPES ở catalog.ts. Mã số = vị trí + 1 (0 = không có mặt nạ). */
val SUPPORTED_MASKS: List<String> = listOf("linear", "mirror", "circle", "rect", "heart", "star")

fun maskCode(shape: String): Float = (SUPPORTED_MASKS.indexOf(shape) + 1).toFloat()

val SUPPORTED_LOOPS: List<String> = listOf("bounce", "pulse", "spin", "wiggle", "float", "swing", "heartbeat", "blink")

// ---------------------------------------------------------------------------------------------
// Vị trí lớp theo thời gian: hoạt ảnh vào/ra, keyframe, chuyển động lặp. Dùng chung cho chữ/nhãn dán (OverlayEffect)
// và lớp trong lượt ghép, để hai đường vẽ giống hệt nhau. Không cấp phát bộ nhớ mỗi khung.

object OverlayPlacement {
  const val ALPHA = 0
  const val SCALE = 1
  const val X = 2
  const val Y = 3
  const val ROT = 4

  /**
   * out: [độ trong, phóng, tâm x, tâm y (tỉ lệ khung), xoay (độ, chiều kim đồng hồ)] ở thời điểm dự án tMs.
   * tmp: mảng tạm ít nhất 5 phần tử. Giống evalOverlayMotion() + evalOverlayLoop() ở timeline.ts/layers.ts.
   */
  fun eval(o: EPlaced, tMs: Float, out: FloatArray, tmp: FloatArray) {
    var alpha = o.opacity
    var scale = o.scale
    var dx = 0f
    var dy = 0f
    var rot = o.rotation
    animate(o.animIn.type, progress(tMs - o.startMs, o.animIn.durationMs), true, tmp)
    alpha *= tmp[0]; scale *= tmp[1]; dx += tmp[2]; dy += tmp[3]; rot += tmp[4]
    animate(o.animOut.type, progress(o.endMs - tMs, o.animOut.durationMs), false, tmp)
    alpha *= tmp[0]; scale *= tmp[1]; dx += tmp[2]; dy += tmp[3]; rot += tmp[4]
    // Chuyển động theo keyframe (đợt 2), atMs tính từ startMs của lớp.
    if (o.keyframes.isNotEmpty()) {
      evalKeyframes(o.keyframes, tMs - o.startMs, tmp)
      scale *= tmp[0]; dx += tmp[1]; dy += tmp[2]; rot += tmp[3]
    }
    // Chuyển động lặp (đợt 3), cộng thêm vào motion.
    val l = o.loop
    if (l != null) {
      loop(l, tMs - o.startMs, tmp)
      dx += tmp[0]; dy += tmp[1]; scale *= tmp[2]; rot += tmp[3]; alpha *= tmp[4]
    }
    out[ALPHA] = alpha.coerceIn(0f, 1f)
    out[SCALE] = max(0.001f, scale)
    out[X] = o.x + dx
    out[Y] = o.y + dy
    out[ROT] = rot
  }

  /** Phần đã chạy của hoạt ảnh vào/ra, 0..1 (1 = xong hoặc không có hoạt ảnh). */
  private fun progress(elapsedMs: Float, durationMs: Long): Float =
    if (durationMs <= 0) 1f else (elapsedMs / durationMs).coerceIn(0f, 1f)

  /** r: [alpha, scale, dx, dy, rotation] của một hoạt ảnh vào/ra (giống bản đợt 1–2 trong Overlays.kt). */
  fun animate(type: String, p: Float, entering: Boolean, r: FloatArray) {
    r[0] = 1f; r[1] = 1f; r[2] = 0f; r[3] = 0f; r[4] = 0f
    if (p >= 1f) return
    val e = ease(p, "ease-out")
    val k = 1f - e
    // Vào: đi từ phía ngược hướng tới chỗ; ra: đi tiếp theo hướng đó.
    val sign = if (entering) -1f else 1f
    val d = 0.08f
    when (type) {
      "fade" -> r[0] = e
      "slide-up" -> { r[0] = e; r[3] = sign * -d * k }
      "slide-down" -> { r[0] = e; r[3] = sign * d * k }
      "slide-left" -> { r[0] = e; r[2] = sign * -d * k }
      "slide-right" -> { r[0] = e; r[2] = sign * d * k }
      "zoom" -> { r[0] = e; r[1] = 0.4f + 0.6f * e }
      "pop" -> { r[0] = min(1f, p * 3f); r[1] = backOut(p) }
      "bounce" -> { r[0] = min(1f, p * 3f); r[3] = -abs(sin(p * PI.toFloat() * 2.5f)) * k * 0.06f }
      "blink" -> r[0] = 0.5f + 0.5f * cos(p * PI.toFloat() * 6f)
      "spin" -> { r[0] = e; r[4] = (if (entering) -1f else 1f) * 360f * k; r[1] = 0.5f + 0.5f * e }
      else -> {} // "typewriter" xử lý ở chỗ vẽ chữ
    }
  }

  private fun backOut(x: Float): Float {
    val c1 = 1.70158f
    val c3 = c1 + 1f
    val t = x - 1f
    return 1f + c3 * t * t * t + c1 * t * t
  }

  private fun heartPulse(x: Float): Float {
    val f = x - floor(x)
    val a = (f - 0.06f) * 22f
    val b = (f - 0.26f) * 22f
    return min(1f, exp(-a * a) + 0.6f * exp(-b * b))
  }

  /** r: [dx, dy, scale, rotation, alpha]. Giống evalOverlayLoop() ở layers.ts. */
  fun loop(l: ELoop, elapsedMs: Float, r: FloatArray) {
    r[0] = 0f; r[1] = 0f; r[2] = 1f; r[3] = 0f; r[4] = 1f
    val a = l.amount
    val t = max(0f, elapsedMs) / 1000f * l.speed
    val tau = 2f * PI.toFloat()
    when (l.type) {
      "bounce" -> r[1] = -0.08f * a * abs(sin(PI.toFloat() * t))
      "pulse" -> r[2] = 1f + 0.15f * a * (0.5f - 0.5f * cos(tau * t))
      "spin" -> r[3] = 720f * a * (t - floor(t))
      "wiggle" -> {
        r[3] = 10f * a * sin(tau * t * 2f)
        r[0] = 0.01f * a * sin(tau * t * 3f)
      }
      "float" -> {
        r[1] = 0.04f * a * sin(tau * t)
        r[0] = 0.015f * a * sin(PI.toFloat() * t)
      }
      "swing" -> r[3] = 25f * a * sin(tau * t)
      "heartbeat" -> r[2] = 1f + 0.25f * a * heartPulse(t)
      "blink" -> {
        // Đầu chu kỳ hiện đủ, tắt ở nửa chu kỳ (giống layers.ts).
        val s = 0.5f - 0.5f * cos(tau * t)
        val k = ((s - 0.3f) / 0.4f).coerceIn(0f, 1f)
        r[4] = 1f - a * k * k * (3f - 2f * k)
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Rãnh mặt nạ .evmask (định dạng ở types.ts, MaskTrack). Đọc bảng khung một lần, giải nén khung khi cần, giữ 4 khung
// gần nhất (LRU) để tua qua lại không giải nén lại.

class MaskTrack private constructor(
  private val file: RandomAccessFile,
  val width: Int,
  val height: Int,
  private val times: LongArray,
  private val offsets: LongArray,
  private val lengths: IntArray,
) : Closeable {
  private val inflater = Inflater()
  private var raw = Inflater(true)
  private var input = ByteArray(0)
  private val slotIndex = IntArray(CACHE) { -1 }
  private val slotData = Array(CACHE) { ByteArray(width * height) }
  private val slotUsed = LongArray(CACHE)
  private var tick = 0L

  val frameCount: Int
    get() = times.size

  /** Khung có thời điểm lớn nhất ≤ sourceMs; trước khung đầu thì khung đầu. Giống evmaskFrameAt() ở layers.ts. */
  fun indexAt(sourceMs: Long): Int {
    if (times.isEmpty()) return -1
    if (sourceMs < times[0]) return 0
    var lo = 0
    var hi = times.size - 1
    while (lo < hi) {
      val mid = (lo + hi + 1) ushr 1
      if (times[mid] <= sourceMs) lo = mid else hi = mid - 1
    }
    return lo
  }

  /** W×H byte xám (255 = người). null nếu khung hỏng. Mảng trả về thuộc bộ nhớ đệm: đọc xong trước lần gọi sau. */
  fun frame(index: Int): ByteArray? {
    if (index !in times.indices) return null
    tick++
    for (i in 0 until CACHE) {
      if (slotIndex[i] == index) {
        slotUsed[i] = tick
        return slotData[i]
      }
    }
    var victim = 0
    for (i in 1 until CACHE) if (slotUsed[i] < slotUsed[victim]) victim = i
    val len = lengths[index]
    if (input.size < len) input = ByteArray(len)
    return try {
      file.seek(offsets[index])
      file.readFully(input, 0, len)
      val out = slotData[victim]
      if (!inflate(inflater, len, out)) {
        // Phòng khi module AI ghi deflate trần (không có đầu zlib).
        raw.reset()
        if (!inflate(raw, len, out)) return null
      }
      slotIndex[victim] = index
      slotUsed[victim] = tick
      out
    } catch (_: Exception) {
      null
    }
  }

  private fun inflate(inf: Inflater, len: Int, out: ByteArray): Boolean = try {
    inf.reset()
    inf.setInput(input, 0, len)
    var n = 0
    while (n < out.size && !inf.finished()) {
      val got = inf.inflate(out, n, out.size - n)
      if (got == 0 && (inf.needsInput() || inf.needsDictionary())) break
      n += got
    }
    n == out.size
  } catch (_: DataFormatException) {
    false
  }

  override fun close() {
    inflater.end()
    raw.end()
    try {
      file.close()
    } catch (_: Exception) {
    }
  }

  companion object {
    private const val CACHE = 4
    private const val HEADER = 16

    fun open(f: File): MaskTrack? {
      val raf = RandomAccessFile(f, "r")
      try {
        val head = ByteArray(HEADER)
        raf.readFully(head)
        val bb = ByteBuffer.wrap(head).order(ByteOrder.LITTLE_ENDIAN)
        if (head[0] != 'E'.code.toByte() || head[1] != 'V'.code.toByte() ||
          head[2] != 'M'.code.toByte() || head[3] != 'K'.code.toByte()
        ) {
          raf.close()
          return null
        }
        val version = bb.getShort(4).toInt() and 0xFFFF
        val w = bb.getShort(6).toInt() and 0xFFFF
        val h = bb.getShort(8).toInt() and 0xFFFF
        val n = bb.getShort(10).toInt() and 0xFFFF
        if (version != 1 || w == 0 || h == 0 || n == 0 || w > 2048 || h > 2048) {
          raf.close()
          return null
        }
        val times = LongArray(n)
        val offsets = LongArray(n)
        val lengths = IntArray(n)
        val fh = ByteArray(8)
        val fb = ByteBuffer.wrap(fh).order(ByteOrder.LITTLE_ENDIAN)
        val total = raf.length()
        var pos = HEADER.toLong()
        var count = 0
        while (count < n && pos + 8 <= total) {
          raf.seek(pos)
          raf.readFully(fh)
          val t = fb.getInt(0).toLong() and 0xFFFFFFFFL
          val len = fb.getInt(4).toLong() and 0xFFFFFFFFL
          if (pos + 8 + len > total || len > Int.MAX_VALUE) break
          times[count] = t
          offsets[count] = pos + 8
          lengths[count] = len.toInt()
          count++
          pos += 8 + len
        }
        if (count == 0) {
          raf.close()
          return null
        }
        return MaskTrack(raf, w, h, times.copyOf(count), offsets.copyOf(count), lengths.copyOf(count))
      } catch (e: Exception) {
        raf.close()
        throw e
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Rãnh mốc mặt .evface (JSON, định dạng ở types.ts FaceTrack). Đọc một lần, giữ trong bộ nhớ đệm theo file.

class FaceTrack(private val times: LongArray, private val data: Array<FloatArray>, private val counts: IntArray) {
  /**
   * Nội suy theo thời gian nguồn. out: tối đa MAX_FACES mặt × STRIDE số: tâm x, tâm y, bán kính ngang, bán kính dọc
   * (theo khung nguồn 0..1), mắt trái x, y, mắt phải x, y, bán kính mắt (theo bề rộng nguồn). Trả số mặt.
   */
  fun sample(sourceMs: Long, out: FloatArray): Int {
    if (times.isEmpty()) return 0
    if (sourceMs <= times[0]) return copy(0, out)
    val last = times.size - 1
    if (sourceMs >= times[last]) return copy(last, out)
    var lo = 0
    var hi = last
    while (hi - lo > 1) {
      val mid = (lo + hi) ushr 1
      if (times[mid] <= sourceMs) lo = mid else hi = mid
    }
    val span = (times[hi] - times[lo]).toFloat()
    // Hai mẫu cách quá xa (mặt mất dấu giữa chừng) hoặc khác số mặt: lấy mẫu gần hơn, không nội suy.
    val f = if (span <= 0f) 0f else (sourceMs - times[lo]) / span
    if (counts[lo] != counts[hi] || span > MAX_GAP_MS) return copy(if (f < 0.5f) lo else hi, out)
    val n = counts[lo]
    val a = data[lo]
    val b = data[hi]
    for (i in 0 until n * STRIDE) out[i] = a[i] + (b[i] - a[i]) * f
    return n
  }

  private fun copy(i: Int, out: FloatArray): Int {
    val n = counts[i]
    System.arraycopy(data[i], 0, out, 0, n * STRIDE)
    return n
  }

  companion object {
    const val MAX_FACES = 3
    const val STRIDE = 9
    private const val MAX_GAP_MS = 400f

    fun parse(json: String): FaceTrack? {
      val o = JSONObject(json)
      if (o.optInt("v", 1) != 1) return null
      val samples = o.optJSONArray("samples") ?: return null
      val list = ArrayList<kotlin.Pair<Long, FloatArray>>()
      val cnt = ArrayList<Int>()
      for (i in 0 until samples.length()) {
        val s = samples.optJSONObject(i) ?: continue
        val faces = s.optJSONArray("faces") ?: JSONArray()
        val arr = FloatArray(MAX_FACES * STRIDE)
        var n = 0
        for (j in 0 until faces.length()) {
          if (n >= MAX_FACES) break
          val f = faces.optJSONObject(j) ?: continue
          if (face(f, arr, n * STRIDE)) n++
        }
        list.add(kotlin.Pair(s.optLong("t", 0), arr))
        cnt.add(n)
      }
      if (list.isEmpty()) return null
      val order = list.indices.sortedBy { list[it].first }
      return FaceTrack(
        LongArray(order.size) { list[order[it]].first },
        Array(order.size) { list[order[it]].second },
        IntArray(order.size) { cnt[order[it]] },
      )
    }

    /** Tâm và bán kính mặt lấy theo đường viền (oval), thiếu thì theo khung (box). */
    private fun face(f: JSONObject, out: FloatArray, at: Int): Boolean {
      val box = f.optJSONArray("box")
      val oval = f.optJSONArray("oval")
      var minX = Float.MAX_VALUE
      var minY = Float.MAX_VALUE
      var maxX = -Float.MAX_VALUE
      var maxY = -Float.MAX_VALUE
      var pts = 0
      if (oval != null) {
        for (i in 0 until oval.length()) {
          val p = oval.optJSONArray(i) ?: continue
          val x = p.optDouble(0, Double.NaN).toFloat()
          val y = p.optDouble(1, Double.NaN).toFloat()
          if (x.isNaN() || y.isNaN()) continue
          minX = min(minX, x); maxX = max(maxX, x); minY = min(minY, y); maxY = max(maxY, y)
          pts++
        }
      }
      if (pts < 3) {
        if (box == null || box.length() < 4) return false
        minX = box.optDouble(0).toFloat()
        minY = box.optDouble(1).toFloat()
        maxX = minX + box.optDouble(2).toFloat()
        maxY = minY + box.optDouble(3).toFloat()
      }
      val rx = (maxX - minX) / 2f
      val ry = (maxY - minY) / 2f
      if (rx <= 0f || ry <= 0f) return false
      out[at] = (minX + maxX) / 2f
      out[at + 1] = (minY + maxY) / 2f
      out[at + 2] = rx
      out[at + 3] = ry
      val le = f.optJSONArray("le")
      val re = f.optJSONArray("re")
      out[at + 4] = le?.optDouble(0, -1.0)?.toFloat() ?: -1f
      out[at + 5] = le?.optDouble(1, -1.0)?.toFloat() ?: -1f
      out[at + 6] = re?.optDouble(0, -1.0)?.toFloat() ?: -1f
      out[at + 7] = re?.optDouble(1, -1.0)?.toFloat() ?: -1f
      val lr = le?.optDouble(2, 0.0)?.toFloat() ?: 0f
      val rr = re?.optDouble(2, 0.0)?.toFloat() ?: 0f
      val er = if (lr > 0f && rr > 0f) (lr + rr) / 2f else max(lr, rr)
      // Thiếu bán kính mắt: ước theo bề ngang mặt.
      out[at + 8] = if (er > 0f) er else rx * 0.22f
      // Thiếu mắt: tắt phần to mắt của mặt này (bán kính 0).
      if (out[at + 4] < 0f || out[at + 6] < 0f) out[at + 8] = 0f
      return true
    }
  }
}

/** Đọc tài sản của lớp (rãnh mặt nạ, rãnh mặt, ảnh) theo URI. Lỗi thì trả null: tính năng đó tắt, không hỏng cả dự án. */
class EngineAssets(private val context: Context) {
  fun mask(uri: String): MaskTrack? = try {
    MaskTrack.open(UriIO.localFile(context, uri, "mask", ".evmask"))
  } catch (_: Exception) {
    null
  }

  fun face(uri: String): FaceTrack? = try {
    val f = UriIO.localFile(context, uri, "face", ".evface")
    val key = f.path + "|" + f.lastModified()
    synchronized(faces) {
      faces.get(key) ?: FaceTrack.parse(f.readText())?.also { faces.put(key, it) }
    }
  } catch (_: Exception) {
    null
  }

  fun bitmap(uri: String, maxPx: Int): Bitmap? = try {
    Images.decode(context, uri, maxPx.coerceIn(16, 4096))
  } catch (_: Exception) {
    null
  }

  companion object {
    /** Rãnh mặt dùng lại giữa các lần nạp xem trước (JSON đọc một lần). */
    private val faces = LruCache<String, FaceTrack>(4)
  }
}

/** Khung cuối của đoạn video (để lớp video đứng hình khi lớp dài hơn đoạn), lưu JPEG trong bộ nhớ đệm. */
object FreezeFrames {
  fun at(context: Context, uri: String, timeMs: Long, maxPx: Int): File? {
    val out = File(UriIO.cacheDir(context, "freeze"), UriIO.sha1("$uri|$timeMs|$maxPx") + ".jpg")
    if (out.exists() && out.length() > 0) return out
    val r = MediaMetadataRetriever()
    return try {
      Probe.setSource(context, r, uri)
      val us = max(0L, timeMs) * 1000
      val bmp = (
        if (Build.VERSION.SDK_INT >= 27) {
          val vw = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull() ?: 0
          val vh = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull() ?: 0
          val long = max(vw, vh)
          if (long > maxPx && vw > 0 && vh > 0) {
            val s = maxPx.toFloat() / long
            r.getScaledFrameAtTime(
              us, MediaMetadataRetriever.OPTION_CLOSEST,
              max(16, (vw * s).roundToInt()), max(16, (vh * s).roundToInt()),
            )
          } else {
            r.getFrameAtTime(us, MediaMetadataRetriever.OPTION_CLOSEST)
          }
        } else {
          r.getFrameAtTime(us, MediaMetadataRetriever.OPTION_CLOSEST)
        }
        ) ?: return null
      val tmp = File(out.parentFile, out.name + ".part")
      FileOutputStream(tmp).use { bmp.compress(Bitmap.CompressFormat.JPEG, 92, it) }
      bmp.recycle()
      tmp.renameTo(out)
      out
    } catch (_: Exception) {
      null
    } finally {
      r.release()
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Ảnh ghép (atlas). Bộ ghép của Media3 chỉ trộn kiểu "đè" (src-over), không có hoà trộn hay mặt nạ. Nên mỗi chuỗi được
// đặt vào một ô RIÊNG, không chồng nhau, của một khung lớn: lớp chính ở góc trái trên, mỗi rãnh lớp video một ô bên phải
// (nửa trái là màu, nửa phải là độ phủ). Lượt ghép (CompositeEffect) đọc các ô đó và tự vẽ lớp với hoà trộn, mặt nạ, bo
// góc, viền, vị trí theo thời gian, ra đúng khung dự án, trong MỘT lượt GPU. Vì các ô không chồng nhau, thứ tự vẽ của bộ
// ghép (chuỗi nào nằm trên) không ảnh hưởng kết quả.

/** Ô của một lớp video trong ảnh ghép (px, gốc trên-trái). w là bề rộng NỬA màu; nửa độ phủ nằm ở x + w. */
class LayerTile(
  val layer: EVideoLayer,
  val x: Int,
  val y: Int,
  val w: Int,
  val h: Int,
  /** Rộng/cao của nguồn (đã xoay). */
  val aspect: Float,
  /** Độ dài file video, ms (0 nếu ảnh hoặc không đọc được). */
  val sourceMs: Long,
  /** Bề rộng theo khung khi scale = 1, đã tính cả `fit` (cover/contain theo tỉ lệ nguồn). */
  val fitWidth: Float = layer.width,
)

class AtlasPlan(
  val width: Int,
  val height: Int,
  val canvasW: Int,
  val canvasH: Int,
  /** Theo thứ tự rãnh; mỗi rãnh là danh sách ô xếp theo startMs. */
  val tracks: List<List<LayerTile>>,
) {
  val tiles: List<LayerTile> = tracks.flatten()

  /** Ô của lớp đang hiện ở rãnh k tại thời điểm t (ms), hoặc null. */
  fun activeTile(k: Int, tMs: Float): LayerTile? {
    val list = tracks.getOrNull(k) ?: return null
    for (i in list.indices) {
      val l = list[i].layer
      if (tMs >= l.startMs && tMs < l.endMs) return list[i]
    }
    return null
  }

  companion object {
    private fun even(v: Float) = max(16, (v / 2f).roundToInt() * 2)

    fun plan(context: Context, p: EProject, canvasW: Int, canvasH: Int): AtlasPlan {
      val longSide = max(canvasW, canvasH)
      val raw = ArrayList<LayerTile>()
      for (l in p.videoLayers) {
        var aspect = 16f / 9f
        var durMs = 0L
        try {
          val info = Probe.run(context, l.uri)
          val w = (info["width"] as? Number)?.toFloat() ?: 0f
          val h = (info["height"] as? Number)?.toFloat() ?: 0f
          if (w > 0f && h > 0f) aspect = w / h
          durMs = (info["durationMs"] as? Number)?.toLong() ?: 0L
        } catch (_: Exception) {
          // Không đọc được: dựng vẫn chạy, Media3 báo lỗi file khi giải mã.
        }
        // Độ nét của ô theo cỡ lớn nhất lớp hiện trên khung (scale và keyframe), không quá cạnh dài của khung.
        var maxScale = abs(l.scale)
        for (k in l.keyframes) maxScale = max(maxScale, abs(l.scale * k.scale))
        if (l.loop != null) maxScale *= 1.25f
        // "cover"/"contain": vừa khung dự án như clip chính (lớp chồng của chuyển cảnh), width là hệ số nhân.
        val rel = aspect / (canvasW.toFloat() / canvasH)
        val fitW = when (l.fit) {
          "cover" -> l.width * max(1f, rel)
          "contain" -> l.width * min(1f, rel)
          else -> l.width
        }
        var tw = min(longSide.toFloat(), max(16f, fitW * maxScale * 1.1f * canvasW))
        var th = tw / aspect
        if (th > longSide) {
          th = longSide.toFloat()
          tw = th * aspect
        }
        raw.add(LayerTile(l, 0, 0, even(tw), even(th), aspect, durMs, fitW))
      }
      val byTrack = (0 until ProjectParser.MAX_VIDEO_TRACKS).map { k ->
        raw.filter { it.layer.track == k }.sortedBy { it.layer.startMs }
      }.filter { it.isNotEmpty() }
      val trackW = byTrack.map { t -> t.maxOf { it.w } * 2 }
      val trackH = byTrack.map { t -> t.maxOf { it.h } }
      // Giới hạn cạnh ảnh ghép theo kích thước texture GPU (4096 là mức tối thiểu của GLES 3.0; máy xuất ≥1440p có 8192).
      val limit = if (longSide > 2000) 8192 else 4096
      val maxW = trackW.maxOrNull() ?: 0
      val sumH = trackH.sum()
      var s = 1f
      if (maxW > 0 && canvasW + maxW > limit) s = min(s, (limit - canvasW).toFloat() / maxW)
      if (sumH > limit) s = min(s, limit.toFloat() / sumH)
      s = max(0.1f, s)
      val tracks = ArrayList<List<LayerTile>>()
      var y = 0
      for (t in byTrack) {
        var rowH = 0
        val out = ArrayList<LayerTile>()
        for (tile in t) {
          val w = if (s < 1f) even(tile.w * s) else tile.w
          val h = if (s < 1f) even(tile.h * s) else tile.h
          out.add(LayerTile(tile.layer, canvasW, y, w, h, tile.aspect, tile.sourceMs, tile.fitWidth))
          rowH = max(rowH, h)
        }
        tracks.add(out)
        y += rowH
      }
      val width = canvasW + (tracks.maxOfOrNull { t -> t.maxOf { it.w } * 2 } ?: 0)
      val height = max(canvasH, y)
      return AtlasPlan(width + (width and 1), height + (height and 1), canvasW, canvasH, tracks)
    }
  }
}

/**
 * Đặt mỗi chuỗi vào ô của nó trong ảnh ghép. inputId 0 là lớp chính, 1.. là các rãnh lớp video (cùng thứ tự chuỗi trong
 * Composition: CompositionFactory để chuỗi hình trước chuỗi chỉ có tiếng). Ở bộ ghép, khung hình đặt theo đúng cỡ pixel
 * của nó (scale 1) với tâm tại backgroundFrameAnchor (−1..1, y lên). Rãnh đang trống (khoảng lặng) thì độ trong 0.
 */
@OptIn(UnstableApi::class)
class AtlasCompositorSettings(private val plan: AtlasPlan) : VideoCompositorSettings {
  override fun getOutputSize(inputSizes: List<Size>): Size = Size(plan.width, plan.height)

  override fun getOverlaySettings(inputId: Int, presentationTimeUs: Long): OverlaySettings {
    if (inputId == 0) return Placed(anchorX(plan.canvasW / 2f), anchorY(plan.canvasH / 2f), 1f)
    val tile = plan.activeTile(inputId - 1, presentationTimeUs / 1000f) ?: return Placed(0f, 0f, 0f)
    return Placed(anchorX(tile.x + tile.w.toFloat()), anchorY(tile.y + tile.h / 2f), 1f)
  }

  private fun anchorX(px: Float) = px / plan.width * 2f - 1f
  private fun anchorY(py: Float) = 1f - py / plan.height * 2f

  private class Placed(private val ax: Float, private val ay: Float, private val alpha: Float) : OverlaySettings {
    override fun getAlphaScale(): Float = alpha
    override fun getScale(): Pair<Float, Float> = Pair.create(1f, 1f)
    override fun getBackgroundFrameAnchor(): Pair<Float, Float> = Pair.create(ax, ay)
    override fun getRotationDegrees(): Float = 0f
  }
}

// ---------------------------------------------------------------------------------------------
// Lượt ghép: lớp chính (từ ảnh ghép hoặc khung vào) + tối đa 4 lớp (lớp video, nhãn dán có hoà trộn/mặt nạ) mỗi khung.

/** Một lớp trong lượt ghép. order: vị trí trong danh sách lớp đã xếp theo z (JS), để lớp video và nhãn dán xen đúng. */
class CompositeItem(
  val order: Int,
  val placed: EPlaced,
  /** Bề rộng theo khung khi scale = 1. */
  val width: Float,
  val blend: Float,
  val mask: EMask?,
  val radius: Float,
  val borderWidth: Float,
  val borderColor: Int,
  /** Ô trong ảnh ghép (lớp video) hoặc null (nhãn dán, dùng uri). */
  val tile: LayerTile?,
  val stickerUri: String?,
)

@OptIn(UnstableApi::class)
class CompositeEffect(
  private val canvasW: Int,
  private val canvasH: Int,
  /** null: không có ảnh ghép (khung vào chính là khung dự án). */
  private val plan: AtlasPlan?,
  private val items: List<CompositeItem>,
  private val assets: EngineAssets,
) : GlEffect {
  override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram =
    try {
      CompositeProgram(canvasW, canvasH, plan, items.sortedBy { it.order }, assets)
    } catch (e: GlUtil.GlException) {
      throw VideoFrameProcessingException(e)
    }

  /** Số lớp vẽ cùng lúc (MAX_LAYER_SLOTS ở catalog.ts). */
  companion object {
    const val SLOTS = 4
    const val MAX_STICKERS = 8
  }
}

@OptIn(UnstableApi::class)
private class CompositeProgram(
  private val canvasW: Int,
  private val canvasH: Int,
  private val plan: AtlasPlan?,
  private val items: List<CompositeItem>,
  assets: EngineAssets,
) : BaseGlShaderProgram(/* useHighPrecisionColorComponents= */ false, /* texturePoolCapacity= */ 1) {
  private val program = GlProgram(VERTEX, FRAGMENT)
  private var inW = 1
  private var inH = 1
  private val stickerTex = IntArray(items.size) { -1 }
  private val stickerAspect = FloatArray(items.size) { 1f }
  private val active = IntArray(items.size)
  private val pl = FloatArray(5)
  private val tmp = FloatArray(5)
  private val v = FloatArray(4)

  init {
    program.setBufferAttribute(
      "aFramePosition",
      GlUtil.getNormalizedCoordinateBounds(),
      GlUtil.HOMOGENEOUS_COORDINATE_VECTOR_SIZE,
    )
    var loaded = 0
    for (i in items.indices) {
      val uri = items[i].stickerUri ?: continue
      if (loaded >= CompositeEffect.MAX_STICKERS) break
      val px = max(64, (items[i].width * canvasW).roundToInt()) * 2
      val bmp = assets.bitmap(uri, px) ?: continue
      stickerAspect[i] = bmp.width.toFloat() / max(1, bmp.height)
      stickerTex[i] = GlUtil.createTexture(bmp)
      bmp.recycle()
      loaded++
    }
  }

  override fun configure(inputWidth: Int, inputHeight: Int): Size {
    inW = max(1, inputWidth)
    inH = max(1, inputHeight)
    return Size(canvasW, canvasH)
  }

  override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
    try {
      program.use()
      program.setSamplerTexIdUniform("uTexSampler", inputTexId, 0)
      set("uCanvas", canvasW.toFloat(), canvasH.toFloat())
      set("uAtlas", inW.toFloat(), inH.toFloat())
      if (plan != null) {
        set("uMain", 0f, 0f, plan.canvasW.toFloat() / inW, plan.canvasH.toFloat() / inH)
      } else {
        set("uMain", 0f, 0f, 1f, 1f)
      }
      val t = presentationTimeUs / 1000f
      var n = 0
      for (i in items.indices) {
        val it = items[i]
        if (t < it.placed.startMs || t >= it.placed.endMs) continue
        if (it.tile == null && stickerTex[i] < 0) continue
        active[n++] = i
      }
      // Quá số ô: giữ các lớp trên cùng.
      val from = max(0, n - CompositeEffect.SLOTS)
      for (s in 0 until CompositeEffect.SLOTS) {
        val idx = from + s
        if (idx < n) slot(s, active[idx], t, inputTexId) else off(s, inputTexId)
      }
      program.bindAttributesAndUniforms()
      GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
      GlUtil.checkGlError()
    } catch (e: GlUtil.GlException) {
      throw VideoFrameProcessingException(e, presentationTimeUs)
    }
  }

  private fun off(s: Int, inputTexId: Int) {
    v.fill(0f)
    set(B[s], *v)
    program.setSamplerTexIdUniform(ST[s], inputTexId, 1 + s)
  }

  private fun slot(s: Int, i: Int, t: Float, inputTexId: Int) {
    val it = items[i]
    OverlayPlacement.eval(it.placed, t, pl, tmp)
    val tile = it.tile
    val aspect = tile?.aspect ?: stickerAspect[i]
    val wPx = it.width * pl[OverlayPlacement.SCALE] * canvasW
    val hPx = wPx / max(0.01f, aspect)
    set(A[s], pl[OverlayPlacement.X] * canvasW, pl[OverlayPlacement.Y] * canvasH, wPx / 2f, hPx / 2f)
    set(
      B[s],
      (pl[OverlayPlacement.ROT] * PI / 180.0).toFloat(),
      pl[OverlayPlacement.ALPHA],
      it.blend,
      if (tile != null) 1f else 2f,
    )
    if (tile != null) {
      set(C[s], tile.x.toFloat() / inW, tile.y.toFloat() / inH, tile.w.toFloat() / inW, tile.h.toFloat() / inH)
      program.setSamplerTexIdUniform(ST[s], inputTexId, 1 + s)
    } else {
      v.fill(0f)
      set(C[s], *v)
      program.setSamplerTexIdUniform(ST[s], stickerTex[i], 1 + s)
    }
    val m = it.mask
    if (m != null) {
      set(M[s], m.cx, m.cy, m.w, m.h)
      set(N[s], m.shape, m.feather, if (m.invert) 1f else 0f, (m.rotation * PI / 180.0).toFloat())
    } else {
      v.fill(0f)
      set(M[s], *v)
      set(N[s], *v)
    }
    val rgb = (it.borderColor and 0xFFFFFF).toFloat()
    set(R[s], it.radius, it.borderWidth, rgb, 0f)
  }

  private fun set(name: String, vararg value: Float) = program.setFloatsUniformIfPresent(name, value)

  override fun release() {
    super.release()
    try {
      program.delete()
      for (tex in stickerTex) if (tex >= 0) GlUtil.deleteTexture(tex)
    } catch (e: GlUtil.GlException) {
      throw VideoFrameProcessingException(e)
    }
  }

  companion object {
    private val A = arrayOf("uA0", "uA1", "uA2", "uA3")
    private val B = arrayOf("uB0", "uB1", "uB2", "uB3")
    private val C = arrayOf("uC0", "uC1", "uC2", "uC3")
    private val M = arrayOf("uM0", "uM1", "uM2", "uM3")
    private val N = arrayOf("uN0", "uN1", "uN2", "uN3")
    private val R = arrayOf("uR0", "uR1", "uR2", "uR3")
    private val ST = arrayOf("uSt0", "uSt1", "uSt2", "uSt3")

    private const val VERTEX = """
attribute vec4 aFramePosition;
varying vec2 vTexSamplingCoord;
void main() {
  gl_Position = aFramePosition;
  vTexSamplingCoord = aFramePosition.xy * 0.5 + 0.5;
}
"""

    // p: toạ độ khung 0..1, gốc trên-trái (y xuống). Ảnh ghép (uTexSampler) là texture GL: đọc ở (x, 1 − y).
    // Ảnh nhãn dán tải bằng GlUtil.createTexture (dòng đầu ở t = 0, màu đã nhân alpha): đọc thẳng (x, y) rồi chia alpha.
    private const val FRAGMENT = """
precision highp float;
uniform sampler2D uTexSampler;
uniform sampler2D uSt0;
uniform sampler2D uSt1;
uniform sampler2D uSt2;
uniform sampler2D uSt3;
uniform vec2 uCanvas;
uniform vec2 uAtlas;
uniform vec4 uMain;
uniform vec4 uA0;
uniform vec4 uA1;
uniform vec4 uA2;
uniform vec4 uA3;
uniform vec4 uB0;
uniform vec4 uB1;
uniform vec4 uB2;
uniform vec4 uB3;
uniform vec4 uC0;
uniform vec4 uC1;
uniform vec4 uC2;
uniform vec4 uC3;
uniform vec4 uM0;
uniform vec4 uM1;
uniform vec4 uM2;
uniform vec4 uM3;
uniform vec4 uN0;
uniform vec4 uN1;
uniform vec4 uN2;
uniform vec4 uN3;
uniform vec4 uR0;
uniform vec4 uR1;
uniform vec4 uR2;
uniform vec4 uR3;
varying vec2 vTexSamplingCoord;

// uA: tâm lớp (px khung, y xuống), nửa rộng, nửa cao (px). uB: xoay (rad, chiều kim đồng hồ), độ trong, mã hoà trộn,
// loại (0 tắt, 1 lớp video trong ảnh ghép, 2 nhãn dán). uC: ô màu trong ảnh ghép (x, y, rộng, cao theo 0..1, y xuống),
// ô độ phủ nằm ngay bên phải. uM: mặt nạ tâm, rộng, cao (theo lớp). uN: hình (0 không có), làm mềm, đảo, xoay (rad).
// uR: bo góc, bề dày viền (theo bề rộng lớp), màu viền 0xRRGGBB.

vec4 slotA(int i) { if (i == 0) return uA0; if (i == 1) return uA1; if (i == 2) return uA2; return uA3; }
vec4 slotB(int i) { if (i == 0) return uB0; if (i == 1) return uB1; if (i == 2) return uB2; return uB3; }
vec4 slotC(int i) { if (i == 0) return uC0; if (i == 1) return uC1; if (i == 2) return uC2; return uC3; }
vec4 slotM(int i) { if (i == 0) return uM0; if (i == 1) return uM1; if (i == 2) return uM2; return uM3; }
vec4 slotN(int i) { if (i == 0) return uN0; if (i == 1) return uN1; if (i == 2) return uN2; return uN3; }
vec4 slotR(int i) { if (i == 0) return uR0; if (i == 1) return uR1; if (i == 2) return uR2; return uR3; }

vec3 atlas(vec2 a) { return texture2D(uTexSampler, vec2(a.x, 1.0 - a.y)).rgb; }

vec4 sticker(int i, vec2 uv) {
  vec4 s;
  if (i == 0) {
    s = texture2D(uSt0, uv);
  } else if (i == 1) {
    s = texture2D(uSt1, uv);
  } else if (i == 2) {
    s = texture2D(uSt2, uv);
  } else {
    s = texture2D(uSt3, uv);
  }
  return vec4(s.rgb / max(s.a, 0.0001), s.a);
}

// Màu (thẳng, chưa nhân alpha) và độ phủ của lớp tại uv (toạ độ lớp 0..1).
vec4 layerColor(int i, float kind, vec2 uv) {
  if (kind > 1.5) return sticker(i, uv);
  vec4 c = slotC(i);
  vec2 h = 0.5 / max(c.zw * uAtlas, vec2(1.0));
  vec2 q = clamp(uv, h, vec2(1.0) - h);
  vec2 a = c.xy + q * c.zw;
  return vec4(atlas(a), atlas(a + vec2(c.z, 0.0)).r);
}

float sdBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + vec2(r);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float dot2(vec2 v) { return dot(v, v); }

// Hàm khoảng cách hình tim và sao năm cánh (theo Inigo Quilez), trục y hướng lên.
float sdHeart(vec2 p) {
  p.x = abs(p.x);
  if (p.y + p.x > 1.0) return sqrt(dot2(p - vec2(0.25, 0.75))) - 0.35355339;
  return sqrt(min(dot2(p - vec2(0.0, 1.0)), dot2(p - 0.5 * max(p.x + p.y, 0.0)))) * sign(p.x - p.y);
}

float sdStar(vec2 p, float r, float rf) {
  vec2 k1 = vec2(0.809016994, -0.587785252);
  vec2 k2 = vec2(-k1.x, k1.y);
  p.x = abs(p.x);
  p -= 2.0 * max(dot(k1, p), 0.0) * k1;
  p -= 2.0 * max(dot(k2, p), 0.0) * k2;
  p.x = abs(p.x);
  p.y -= r;
  vec2 ba = rf * vec2(-k1.y, k1.x) - vec2(0.0, 1.0);
  float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
  return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
}

// Mặt nạ hình học tại uv (toạ độ lớp). hs: nửa cỡ lớp (px), để xoay giữ đúng tỉ lệ. 1 = giữ, 0 = bỏ.
float shapeMask(vec2 uv, vec4 m, vec4 n, vec2 hs) {
  float ar = hs.x / max(hs.y, 0.001);
  vec2 d = (uv - m.xy) * vec2(ar, 1.0);
  float c = cos(n.w);
  float s = sin(n.w);
  d = vec2(c * d.x + s * d.y, -s * d.x + c * d.y);
  vec2 sz = max(m.zw * vec2(ar, 1.0) * 0.5, vec2(0.001));
  float sd;
  if (n.x < 1.5) {
    // Đường thẳng: giữ phía trên đường đi qua tâm.
    sd = d.y;
  } else if (n.x < 2.5) {
    // Dải gương: dải dày h quanh đường qua tâm.
    sd = abs(d.y) - sz.y;
  } else if (n.x < 3.5) {
    sd = (length(d / sz) - 1.0) * min(sz.x, sz.y);
  } else if (n.x < 4.5) {
    vec2 q = abs(d) - sz;
    sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  } else if (n.x < 5.5) {
    vec2 hp = vec2(d.x / sz.x * 0.62, (1.0 - d.y / sz.y) * 0.53);
    sd = sdHeart(hp) * sz.y / 0.53;
  } else {
    sd = sdStar(vec2(d.x, -d.y) / sz, 1.0, 0.45) * min(sz.x, sz.y);
  }
  float f = 0.004 + 0.15 * n.y;
  float k = 1.0 - smoothstep(-f, f, sd);
  return n.z > 0.5 ? 1.0 - k : k;
}

// Chế độ hoà trộn (thứ tự như BLEND_MODES ở catalog.ts). b: lớp dưới, t: lớp trên.
vec3 blendMode(vec3 b, vec3 t, float m) {
  if (m < 0.5) return t;
  if (m < 1.5) return b * t;
  if (m < 2.5) return vec3(1.0) - (vec3(1.0) - b) * (vec3(1.0) - t);
  if (m < 3.5) return mix(2.0 * b * t, vec3(1.0) - 2.0 * (vec3(1.0) - b) * (vec3(1.0) - t), step(0.5, b));
  if (m < 4.5) return min(b, t);
  if (m < 5.5) return max(b, t);
  if (m < 6.5) return min(b + t, vec3(1.0));
  if (m < 7.5) return abs(b - t);
  if (m < 8.5) {
    vec3 d = mix(((16.0 * b - 12.0) * b + 4.0) * b, sqrt(b), step(0.25, b));
    return mix(b - (vec3(1.0) - 2.0 * t) * b * (vec3(1.0) - b), b + (2.0 * t - vec3(1.0)) * (d - b), step(0.5, t));
  }
  return mix(min(vec3(1.0), b / max(vec3(1.0) - t, vec3(0.0001))), vec3(1.0), step(0.9999, t));
}

vec3 unpackRgb(float v) {
  float r = floor(v / 65536.0);
  float g = floor((v - r * 65536.0) / 256.0);
  float b = v - r * 65536.0 - g * 256.0;
  return vec3(r, g, b) / 255.0;
}

void main() {
  vec2 p = vec2(vTexSamplingCoord.x, 1.0 - vTexSamplingCoord.y);
  vec2 hm = 0.5 / max(uMain.zw * uAtlas, vec2(1.0));
  vec3 col = atlas(uMain.xy + clamp(p, hm, vec2(1.0) - hm) * uMain.zw);
  vec2 px = p * uCanvas;
  for (int i = 0; i < 4; i++) {
    vec4 b = slotB(i);
    if (b.w < 0.5) continue;
    vec4 a = slotA(i);
    vec2 d = px - a.xy;
    float c = cos(b.x);
    float s = sin(b.x);
    vec2 l = vec2(c * d.x + s * d.y, -s * d.x + c * d.y);
    vec4 r = slotR(i);
    float w2 = a.z * 2.0;
    float rad = min(r.x * w2, min(a.z, a.w));
    float sd = sdBox(l, a.zw, rad);
    if (sd > 1.0) continue;
    vec2 uv = l / max(a.zw * 2.0, vec2(0.001)) + 0.5;
    vec4 t = layerColor(i, b.w, uv);
    float al = t.a;
    float bw = r.y * w2;
    if (bw > 0.0) {
      float bm = smoothstep(-bw - 1.0, -bw + 1.0, sd);
      t.rgb = mix(t.rgb, unpackRgb(r.z), bm);
      al = max(al, bm);
    }
    al *= (1.0 - smoothstep(-1.0, 1.0, sd)) * b.y;
    vec4 n = slotN(i);
    if (n.x > 0.5) al *= shapeMask(uv, slotM(i), n, a.zw);
    col = mix(col, blendMode(col, t.rgb, b.z), clamp(al, 0.0, 1.0));
  }
  gl_FragColor = vec4(col, 1.0);
}
"""
  }
}
