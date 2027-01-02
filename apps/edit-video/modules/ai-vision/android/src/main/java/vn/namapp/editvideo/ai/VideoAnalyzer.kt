package vn.namapp.editvideo.ai

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.PointF
import android.graphics.Rect
import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.face.Face
import com.google.mlkit.vision.face.FaceContour
import com.google.mlkit.vision.face.FaceDetection
import com.google.mlkit.vision.face.FaceDetector
import com.google.mlkit.vision.face.FaceDetectorOptions
import com.google.mlkit.vision.face.FaceLandmark
import java.io.File
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.security.MessageDigest
import java.util.Locale
import java.util.concurrent.atomic.AtomicBoolean
import java.util.zip.Deflater
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * Phân tích video trước khi dựng (đợt 3): rãnh mặt nạ người (.evmask) và rãnh mốc khuôn mặt (.evface), định dạng ở
 * src/engine/types.ts (MaskTrack, FaceTrack). Thời gian ghi trong file là thời gian NGUỒN (ms từ đầu file gốc).
 *
 * - Mặt nạ: mô hình tách người MediaPipe (selfie_segmenter, Apache 2.0) chạy qua TensorFlow Lite của Play services,
 *   bản vuông 256×256 cho video dọc/vuông, bản ngang 256×144 cho video ngang. Làm mượt theo thời gian (như chế độ
 *   luồng của ML Kit) để mép không nhấp nháy.
 * - Mốc mặt: ML Kit tìm mặt (qua Play services). Mặt phụ không có đường viền thì chạy lại trên vùng cắt phóng to.
 *   Thứ tự mặt giữ ổn định giữa các mẫu (ghép theo tâm gần nhất) để bộ máy nội suy đúng mặt.
 *
 * File nằm ở `files/ai-tracks/` (thư mục document của app, không bị hệ điều hành dọn), tên theo băm của video + đoạn
 * cắt: phân tích lại cùng đoạn thì trả ngay file cũ.
 */
class VideoAnalyzer(private val context: Context, private val cancelled: AtomicBoolean) {

  private var maskRunner: Tflite.Runner? = null
  private var maskLandscape = false
  private var faceDetector: FaceDetector? = null
  private var blaze: BlazeFace? = null

  fun close() {
    maskRunner?.close()
    maskRunner = null
    try {
      faceDetector?.close()
    } catch (_: Throwable) {
      // không sao
    }
    faceDetector = null
    blaze?.close()
    blaze = null
  }

  fun run(
    uri: String,
    wantMask: Boolean,
    wantFace: Boolean,
    trimInMs: Long?,
    trimOutMs: Long?,
    onProgress: (Int) -> Unit,
  ): Map<String, Any?> {
    if (!wantMask && !wantFace) return emptyMap()
    val still = isImage(uri)
    // Ảnh tĩnh: một khung ở 0 ms. Video: đọc khung theo thời gian nguồn.
    val reader = if (still) null else FrameReader(context, uri, ANALYSIS_SIDE)
    val image = if (still) Images.load(context, uri, ANALYSIS_SIDE) else null
    try {
      val srcW = reader?.displayWidth ?: image!!.width
      val srcH = reader?.displayHeight ?: image!!.height
      val durMs = (reader?.durationUs ?: 0L) / 1000L
      val startMs = if (still) 0L else max(0L, trimInMs ?: 0L)
      val endMs = if (still) 1L else trimOutMs?.let { if (durMs > 0) min(it, durMs) else it } ?: durMs
      if (endMs <= startMs) throw AiFailure("BAD_VIDEO", "Đoạn video trống")
      // ~10 mẫu/giây; đoạn rất dài thì thưa hơn để file không quá lớn (tối đa ~3000 mẫu).
      val spanS = (endMs - startMs) / 1000.0
      val fps = when {
        still -> 1f
        spanS > MAX_SAMPLES / FPS -> (MAX_SAMPLES / spanS).toFloat()
        else -> FPS.toFloat()
      }
      val stepUs = (1_000_000.0 / fps).toLong()

      val key = key(uri, startMs, endMs)
      val dir = tracksDir(context)
      val maskFile = File(dir, "$key.evmask")
      val faceFile = File(dir, "$key.evface")
      val needMask = wantMask && !(maskFile.isFile && maskFile.length() > HEADER)
      val needFace = wantFace && !(faceFile.isFile && faceFile.length() > 10)
      val out = HashMap<String, Any?>()
      if (needMask || needFace) {
        if (needMask) openMask(srcW, srcH)
        if (needFace) openFaces()
        val mw: Int
        val mh: Int
        if (srcW >= srcH) {
          mw = MASK_SIDE
          mh = max(1, (MASK_SIDE.toFloat() * srcH / srcW).roundToInt())
        } else {
          mh = MASK_SIDE
          mw = max(1, (MASK_SIDE.toFloat() * srcW / srcH).roundToInt())
        }
        val maskTmp = File(dir, "$key.evmask.part")
        val faceTmp = File(dir, "$key.evface.part")
        val maskWriter = if (needMask) MaskWriter(maskTmp, mw, mh, fps) else null
        val faceWriter = if (needFace) FaceWriter(srcW, srcH) else null
        var prev: FloatArray? = null
        var lastPct = -1
        val onFrame: (Long, Bitmap) -> Boolean = { tUs, bmp ->
          if (cancelled.get()) throw AiFailure("CANCELLED", "Đã huỷ")
          val tMs = tUs / 1000L
          if (maskWriter != null) {
            val m = segment(bmp, mw, mh, prev)
            prev = m
            maskWriter.add(tMs, m)
          }
          faceWriter?.add(tMs, faces(bmp))
          val pct = (((tMs - startMs) * 100) / max(1L, endMs - startMs)).toInt().coerceIn(0, 99)
          if (pct != lastPct) {
            lastPct = pct
            onProgress(pct)
          }
          true
        }
        try {
          if (image != null) onFrame(0L, image) else reader!!.read(startMs * 1000L, endMs * 1000L, stepUs, onFrame)
          if (cancelled.get()) throw AiFailure("CANCELLED", "Đã huỷ")
          if (maskWriter != null) {
            maskWriter.finish()
            if (maskWriter.count == 0) throw AiFailure("BAD_VIDEO", "Không đọc được khung hình nào")
            maskWriter.close()
            if (!maskTmp.renameTo(maskFile)) throw AiFailure("UNKNOWN", "Không ghi được rãnh mặt nạ")
          }
          if (faceWriter != null) {
            if (faceWriter.count == 0) throw AiFailure("BAD_VIDEO", "Không đọc được khung hình nào")
            faceTmp.writeText(faceWriter.json())
            if (!faceTmp.renameTo(faceFile)) throw AiFailure("UNKNOWN", "Không ghi được rãnh khuôn mặt")
            out["faceCount"] = faceWriter.maxFaces
            // e2e 25 đọc dòng này để biết có tìm thấy mặt và bằng bộ dò nào khi không mạng.
            android.util.Log.i(
              "AiVision",
              "evface: " + faceWriter.maxFaces + " mặt, " + faceWriter.count + " khung, bộ dò " +
                (if (blaze != null) "BlazeFace" else "ML Kit"),
            )
          }
        } finally {
          maskWriter?.close()
          maskTmp.delete()
          faceTmp.delete()
        }
      }
      onProgress(100)
      if (wantMask) out["maskUri"] = Uri.fromFile(maskFile).toString()
      if (wantFace) out["faceUri"] = Uri.fromFile(faceFile).toString()
      out["width"] = srcW
      out["height"] = srcH
      return out
    } finally {
      image?.recycle()
    }
  }

  /** Tệp là ảnh (đọc được kích thước bằng BitmapFactory) chứ không phải video. */
  private fun isImage(uri: String): Boolean {
    val type = try {
      val u = if (uri.startsWith("/")) Uri.fromFile(File(uri)) else Uri.parse(uri)
      if (u.scheme == "content") context.contentResolver.getType(u) else null
    } catch (_: Throwable) {
      null
    }
    if (type != null) return type.startsWith("image/")
    val ext = uri.substringBefore('?').substringAfterLast('.', "").lowercase(Locale.US)
    if (ext in VIDEO_EXT) return false
    if (ext in IMAGE_EXT) return true
    return try {
      val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      Images.open(context, uri).use { BitmapFactory.decodeStream(it, null, o) }
      o.outWidth > 0 && o.outHeight > 0
    } catch (_: Throwable) {
      false
    }
  }

  // -------------------------------------------------------------------------------------------
  // Mặt nạ người

  private fun openMask(w: Int, h: Int) {
    val landscape = w > h * 1.3f
    if (maskRunner != null && maskLandscape == landscape) return
    maskRunner?.close()
    // CPU: mô hình nhỏ (~5–15 ms/khung), tránh giành ngữ cảnh OpenGL với bộ đọc khung trên cùng luồng.
    maskRunner = Tflite.open(
      context,
      if (landscape) "selfie_segmenter_landscape.tflite" else "selfie_segmenter.tflite",
      preferGpu = false,
      threads = 2,
    )
    maskLandscape = landscape
  }

  private var segInput: ByteBuffer? = null
  private var segOutput: ByteBuffer? = null

  /** Độ tin "là người" 0..1 cỡ mw×mh, đã làm mượt theo thời gian với khung trước [prev]. */
  private fun segment(frame: Bitmap, mw: Int, mh: Int, prev: FloatArray?): FloatArray {
    val runner = maskRunner ?: throw AiFailure("MODEL_NOT_READY", "Chưa mở mô hình tách người")
    val iw = 256
    val ih = if (maskLandscape) 144 else 256
    val small = Bitmap.createScaledBitmap(frame, iw, ih, true)
    val px = IntArray(iw * ih)
    small.getPixels(px, 0, iw, 0, 0, iw, ih)
    if (small !== frame) small.recycle()
    val input = segInput?.takeIf { it.capacity() == iw * ih * 12 } ?: Tflite.floats(iw * ih * 3).also { segInput = it }
    input.rewind()
    for (c in px) {
      input.putFloat(((c shr 16) and 0xff) / 255f)
      input.putFloat(((c shr 8) and 0xff) / 255f)
      input.putFloat((c and 0xff) / 255f)
    }
    input.rewind()
    val output = segOutput?.takeIf { it.capacity() == iw * ih * 4 } ?: Tflite.floats(iw * ih).also { segOutput = it }
    output.rewind()
    runner.api.run(input, output)
    output.rewind()
    val raw = FloatArray(iw * ih)
    output.asFloatBuffer().get(raw)
    // Kéo giãn (song tuyến) về cỡ rãnh mặt nạ.
    val m = Segment.upscale(raw, iw, ih, mw, mh)
    for (i in m.indices) {
      var v = m[i]
      // Làm chắc mép: 0,2 → 0, 0,8 → 1.
      v = ((v - 0.2f) / 0.6f).coerceIn(0f, 1f)
      v = v * v * (3f - 2f * v)
      if (prev != null) {
        // Mượt theo thời gian nhưng bám nhanh khi đổi nhiều (người chuyển động), tránh bóng ma.
        val d = v - prev[i]
        val k = if (d > 0.4f || d < -0.4f) 0.85f else 0.65f
        v = prev[i] + d * k
      }
      m[i] = v
    }
    return m
  }

  /**
   * Ghi .evmask (little-endian): "EVMK", u16 phiên bản 1, u16 W, u16 H, u16 N, f32 fps, rồi từng khung
   * u32 thời điểm (ms nguồn), u32 độ dài, dữ liệu zlib của W×H byte xám (255 = người).
   */
  private class MaskWriter(file: File, val w: Int, val h: Int, val fps: Float) : AutoCloseable {
    private val raf = RandomAccessFile(file, "rw")
    private val deflater = Deflater(6)
    private val bytes = ByteArray(w * h)
    private val zbuf = ByteArray(w * h + 1024)
    var count = 0
      private set

    init {
      raf.setLength(0)
      raf.write(header(0))
    }

    private fun header(n: Int): ByteArray {
      val b = ByteBuffer.allocate(HEADER).order(ByteOrder.LITTLE_ENDIAN)
      b.put('E'.code.toByte()).put('V'.code.toByte()).put('M'.code.toByte()).put('K'.code.toByte())
      b.putShort(1).putShort(w.toShort()).putShort(h.toShort()).putShort(n.toShort()).putFloat(fps)
      return b.array()
    }

    fun add(tMs: Long, m: FloatArray) {
      if (count >= 65535) return
      for (i in bytes.indices) bytes[i] = (m[i] * 255f + 0.5f).toInt().coerceIn(0, 255).toByte()
      deflater.reset()
      deflater.setInput(bytes)
      deflater.finish()
      var len = 0
      while (!deflater.finished()) {
        len += deflater.deflate(zbuf, len, zbuf.size - len)
        if (len >= zbuf.size) throw IllegalStateException("zlib tràn bộ đệm")
      }
      val head = ByteBuffer.allocate(8).order(ByteOrder.LITTLE_ENDIAN)
      head.putInt(tMs.coerceIn(0L, 0xFFFFFFFFL).toInt()).putInt(len)
      raf.write(head.array())
      raf.write(zbuf, 0, len)
      count++
    }

    fun finish() {
      raf.seek(0)
      raf.write(header(count))
      raf.fd.sync()
    }

    private var closed = false

    override fun close() {
      if (closed) return
      closed = true
      deflater.end()
      try {
        raf.close()
      } catch (_: Throwable) {
        // không sao
      }
    }
  }

  // -------------------------------------------------------------------------------------------
  // Mốc khuôn mặt

  private fun openFaces() {
    if (faceDetector != null || blaze != null) return
    val det = FaceDetection.getClient(
      FaceDetectorOptions.Builder()
        .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_FAST)
        .setLandmarkMode(FaceDetectorOptions.LANDMARK_MODE_ALL)
        .setContourMode(FaceDetectorOptions.CONTOUR_MODE_ALL)
        .setMinFaceSize(0.08f)
        .build(),
    )
    // Mô-đun ML Kit chưa có trên máy (chưa từng có mạng): dùng BlazeFace trong APK ngay, không chờ ML Kit tải.
    if (Models.status(context, mapOf("face" to det))["face"] == "missing") {
      det.close()
      useBlaze("mô-đun tìm mặt ML Kit chưa tải")
    } else {
      faceDetector = det
    }
  }

  private fun useBlaze(why: String): BlazeFace {
    blaze?.let { return it }
    android.util.Log.w("AiVision", "Tìm mặt bằng BlazeFace trong APK: " + why)
    try {
      faceDetector?.close()
    } catch (_: Throwable) {
      // không sao
    }
    faceDetector = null
    return BlazeFace(context).also { blaze = it }
  }

  /** Một mặt, toạ độ chuẩn hoá 0..1 theo khung. Bán kính mắt chuẩn hoá theo BỀ RỘNG khung. */
  class FaceSample(
    val box: FloatArray,
    val oval: FloatArray,
    val le: FloatArray,
    val re: FloatArray,
    val nose: FloatArray,
    val mouth: FloatArray,
  ) {
    val cx: Float
      get() = box[0] + box[2] / 2f
    val cy: Float
      get() = box[1] + box[3] / 2f
  }

  private fun faces(frame: Bitmap): List<FaceSample> {
    blaze?.let { return blazeFaces(it, frame) }
    val det = faceDetector ?: return emptyList()
    val w = frame.width.toFloat()
    val h = frame.height.toFloat()
    val all = try {
      Faces.await(det.process(InputImage.fromBitmap(frame, 0)), 20)
    } catch (e: AiFailure) {
      if (e.code == "CANCELLED") throw e
      return blazeFaces(useBlaze("ML Kit báo chưa sẵn sàng (" + e.code + ")"), frame)
    } catch (e: java.util.concurrent.TimeoutException) {
      return blazeFaces(useBlaze("ML Kit không trả lời"), frame)
    } catch (e: InterruptedException) {
      throw e
    } catch (e: Exception) {
      // Không mạng, mô-đun Play services hỏng hay đang tải dở: ML Kit ném đủ loại lỗi (lượt e2e 53270234081 ở chế độ
      // máy bay không ra rãnh mặt nào). Bộ dò trong APK luôn chạy được nên chuyển sang nó, không báo lỗi cho người dùng.
      android.util.Log.w("AiVision", "ML Kit tìm mặt lỗi", e)
      return blazeFaces(useBlaze("ML Kit lỗi: " + e.javaClass.simpleName), frame)
    }
    val found = all
      .sortedByDescending { it.boundingBox.width() * it.boundingBox.height() }
      .take(MAX_FACES)
    return found.map { f ->
      var oval = contour(f, FaceContour.FACE)
      var leftEye = contour(f, FaceContour.LEFT_EYE)
      var rightEye = contour(f, FaceContour.RIGHT_EYE)
      var nose = contour(f, FaceContour.NOSE_BOTTOM)
      var lipA = contour(f, FaceContour.UPPER_LIP_BOTTOM)
      var lipB = contour(f, FaceContour.LOWER_LIP_TOP)
      if (oval == null && f.boundingBox.width() >= frame.width * 0.04f) {
        // Mặt phụ: ML Kit chỉ trả đường viền cho mặt nổi bật nhất, chạy lại trên vùng cắt quanh mặt này.
        recontour(det, frame, f.boundingBox)?.let { c ->
          oval = c[FaceContour.FACE]
          leftEye = c[FaceContour.LEFT_EYE]
          rightEye = c[FaceContour.RIGHT_EYE]
          nose = c[FaceContour.NOSE_BOTTOM]
          lipA = c[FaceContour.UPPER_LIP_BOTTOM]
          lipB = c[FaceContour.LOWER_LIP_TOP]
        }
      }
      val b = f.boundingBox
      val bx = max(0f, b.left.toFloat())
      val by = max(0f, b.top.toFloat())
      val bw = min(w, b.right.toFloat()) - bx
      val bh = min(h, b.bottom.toFloat()) - by
      val box = floatArrayOf(bx / w, by / h, max(0f, bw) / w, max(0f, bh) / h)

      val ovalN = FloatArray(OVAL * 2)
      val o = oval
      if (o != null && o.size >= OVAL * 2) {
        for (i in 0 until OVAL) {
          ovalN[i * 2] = o[i * 2] / w
          ovalN[i * 2 + 1] = o[i * 2 + 1] / h
        }
      } else {
        ovalFromBox(box, ovalN)
      }
      val le = eye(leftEye, f.getLandmark(FaceLandmark.LEFT_EYE)?.position, b, w, h, isLeft = true)
      val re = eye(rightEye, f.getLandmark(FaceLandmark.RIGHT_EYE)?.position, b, w, h, isLeft = false)
      val noseN = nose?.let { mid(it, w, h) }
        ?: f.getLandmark(FaceLandmark.NOSE_BASE)?.position?.let { floatArrayOf(it.x / w, it.y / h) }
        ?: floatArrayOf(box[0] + box[2] * 0.5f, box[1] + box[3] * 0.6f)
      val mouthN = if (lipA != null && lipB != null) {
        val a = mean(lipA)
        val c = mean(lipB)
        floatArrayOf((a.x + c.x) / 2f / w, (a.y + c.y) / 2f / h)
      } else {
        f.getLandmark(FaceLandmark.MOUTH_BOTTOM)?.position?.let { floatArrayOf(it.x / w, (it.y / h) - box[3] * 0.04f) }
          ?: floatArrayOf(box[0] + box[2] * 0.5f, box[1] + box[3] * 0.8f)
      }
      FaceSample(box, ovalN, le, re, noseN, mouthN)
    }
  }

  /** Không có viền: elip trong khung mặt, bắt đầu ở đỉnh, đi theo chiều kim đồng hồ như ML Kit. */
  private fun ovalFromBox(box: FloatArray, out: FloatArray) {
    for (i in 0 until OVAL) {
      val a = -PI / 2 + 2 * PI * i / OVAL
      out[i * 2] = (box[0] + box[2] * (0.5f + 0.5f * cos(a).toFloat()))
      out[i * 2 + 1] = (box[1] + box[3] * (0.52f + 0.52f * sin(a).toFloat())).coerceAtMost(1f)
    }
  }

  /**
   * Mặt từ BlazeFace: khung và 4 điểm mốc (mắt, mũi, miệng), viền là elip trong khung. Bán kính mắt theo bề rộng
   * khung như nhánh ML Kit không có viền mắt. Mắt trái của người (le) nằm bên phải ảnh.
   */
  private fun blazeFaces(bf: BlazeFace, frame: Bitmap): List<FaceSample> {
    val w = frame.width.toFloat()
    val h = frame.height.toFloat()
    return bf.detect(frame, MAX_FACES)
      .filter { it.box.width() >= frame.width * 0.03f }
      .sortedByDescending { it.box.width() * it.box.height() }
      .map { d ->
        val b = d.box
        val bx = max(0f, b.left)
        val by = max(0f, b.top)
        val bw = min(w, b.right) - bx
        val bh = min(h, b.bottom) - by
        val box = floatArrayOf(bx / w, by / h, max(0f, bw) / w, max(0f, bh) / h)
        val oval = FloatArray(OVAL * 2)
        ovalFromBox(box, oval)
        val p = d.points
        val r = b.width() * 0.09f / w
        fun pt(i: Int) = floatArrayOf((p[i * 2] / w).coerceIn(0f, 1f), (p[i * 2 + 1] / h).coerceIn(0f, 1f))
        val le = pt(BlazeFace.LEFT_EYE).let { floatArrayOf(it[0], it[1], r) }
        val re = pt(BlazeFace.RIGHT_EYE).let { floatArrayOf(it[0], it[1], r) }
        FaceSample(box, oval, le, re, pt(BlazeFace.NOSE), pt(BlazeFace.MOUTH))
      }
  }

  private fun contour(f: Face, type: Int): FloatArray? {
    val pts: List<PointF> = f.getContour(type)?.points ?: return null
    if (pts.isEmpty()) return null
    val a = FloatArray(pts.size * 2)
    pts.forEachIndexed { i, p ->
      a[i * 2] = p.x
      a[i * 2 + 1] = p.y
    }
    return a
  }

  /** Chạy lại bộ dò trên vùng cắt quanh [b] (phóng tới ~240 px), trả các đường viền theo toạ độ khung. */
  private fun recontour(det: FaceDetector, frame: Bitmap, b: Rect): Map<Int, FloatArray>? {
    val mx = b.width() * 0.5f
    val my = b.height() * 0.6f
    val left = max(0, (b.left - mx).roundToInt())
    val top = max(0, (b.top - my).roundToInt())
    val right = min(frame.width, (b.right + mx).roundToInt())
    val bottom = min(frame.height, (b.bottom + my * 0.7f).roundToInt())
    if (right - left < 16 || bottom - top < 16) return null
    val scale = (240f / max(1, b.width())).coerceIn(1f, 4f)
    val crop = Bitmap.createBitmap(frame, left, top, right - left, bottom - top)
    val input = if (scale > 1.05f) {
      Bitmap.createScaledBitmap(crop, ((right - left) * scale).roundToInt(), ((bottom - top) * scale).roundToInt(), true)
    } else {
      crop
    }
    val k = (right - left).toFloat() / input.width
    try {
      val best = Faces.await(det.process(InputImage.fromBitmap(input, 0)))
        .maxByOrNull { it.boundingBox.width() * it.boundingBox.height() } ?: return null
      val out = HashMap<Int, FloatArray>()
      for (type in intArrayOf(
        FaceContour.FACE, FaceContour.LEFT_EYE, FaceContour.RIGHT_EYE, FaceContour.NOSE_BOTTOM,
        FaceContour.UPPER_LIP_BOTTOM, FaceContour.LOWER_LIP_TOP,
      )) {
        val c = contour(best, type) ?: continue
        for (i in c.indices step 2) {
          c[i] = left + c[i] * k
          c[i + 1] = top + c[i + 1] * k
        }
        out[type] = c
      }
      return if (out.containsKey(FaceContour.FACE)) out else null
    } finally {
      if (input !== crop) input.recycle()
      if (crop !== frame) crop.recycle()
    }
  }

  private fun mean(a: FloatArray): PointF {
    var x = 0f
    var y = 0f
    val n = a.size / 2
    for (i in 0 until n) {
      x += a[i * 2]
      y += a[i * 2 + 1]
    }
    return PointF(x / max(1, n), y / max(1, n))
  }

  private fun mid(a: FloatArray, w: Float, h: Float): FloatArray {
    val n = a.size / 2
    val i = n / 2
    return floatArrayOf(a[i * 2] / w, a[i * 2 + 1] / h)
  }

  /** [x, y, r]: tâm mắt và bán kính (khoảng xa nhất từ tâm tới viền mắt), r chuẩn hoá theo bề rộng khung. */
  private fun eye(c: FloatArray?, lm: PointF?, b: Rect, w: Float, h: Float, isLeft: Boolean): FloatArray {
    if (c != null && c.size >= 4) {
      val m = mean(c)
      var r = 0f
      for (i in 0 until c.size / 2) r = max(r, hypot(c[i * 2] - m.x, c[i * 2 + 1] - m.y))
      return floatArrayOf(m.x / w, m.y / h, r / w)
    }
    val r = b.width() * 0.09f / w
    if (lm != null) return floatArrayOf(lm.x / w, lm.y / h, r)
    // Mắt trái của người nằm bên phải ảnh.
    val fx = if (isLeft) 0.68f else 0.32f
    return floatArrayOf((b.left + b.width() * fx) / w, (b.top + b.height() * 0.4f) / h, r)
  }

  /** Gom mẫu, giữ thứ tự mặt ổn định (ghép theo tâm gần nhất với mẫu trước), ghi JSON gọn. */
  private class FaceWriter(val w: Int, val h: Int) {
    private val sb = StringBuilder(64 * 1024)
    private var prev: List<FaceSample> = emptyList()
    private var first = true
    var maxFaces = 0
      private set
    var count = 0
      private set

    init {
      sb.append("{\"v\":1,\"w\":").append(w).append(",\"h\":").append(h).append(",\"samples\":[")
    }

    fun add(tMs: Long, faces: List<FaceSample>) {
      val ordered = order(faces)
      prev = ordered
      count++
      maxFaces = max(maxFaces, ordered.size)
      if (!first) sb.append(',')
      first = false
      sb.append("{\"t\":").append(tMs).append(",\"faces\":[")
      ordered.forEachIndexed { i, f ->
        if (i > 0) sb.append(',')
        sb.append("{\"box\":")
        arr(f.box)
        sb.append(",\"oval\":[")
        for (k in 0 until OVAL) {
          if (k > 0) sb.append(',')
          sb.append('[').append(n(f.oval[k * 2])).append(',').append(n(f.oval[k * 2 + 1])).append(']')
        }
        sb.append("],\"le\":")
        arr(f.le)
        sb.append(",\"re\":")
        arr(f.re)
        sb.append(",\"nose\":")
        arr(f.nose)
        sb.append(",\"mouth\":")
        arr(f.mouth)
        sb.append('}')
      }
      sb.append("]}")
    }

    /** Mặt nào gần tâm mặt cũ nhất thì giữ vị trí cũ; mặt mới xếp sau. */
    private fun order(faces: List<FaceSample>): List<FaceSample> {
      if (prev.isEmpty() || faces.size <= 1) return faces
      val left = faces.toMutableList()
      val out = ArrayList<FaceSample>()
      for (p in prev) {
        val best = left.minByOrNull { hypot(it.cx - p.cx, it.cy - p.cy) } ?: break
        if (hypot(best.cx - p.cx, best.cy - p.cy) > max(p.box[2], p.box[3]) * 1.5f) continue
        out.add(best)
        left.remove(best)
      }
      out.addAll(left)
      return out
    }

    private fun arr(a: FloatArray) {
      sb.append('[')
      a.forEachIndexed { i, v ->
        if (i > 0) sb.append(',')
        sb.append(n(v))
      }
      sb.append(']')
    }

    private fun n(v: Float): String = String.format(Locale.US, "%.4f", v.coerceIn(-1f, 2f)).trimEnd('0').trimEnd('.')
      .let { if (it.isEmpty() || it == "-") "0" else it }

    fun json(): String = sb.toString() + "]}"
  }

  companion object {
    const val HEADER = 16
    const val MASK_SIDE = 256
    const val ANALYSIS_SIDE = 640
    const val FPS = 10.0
    const val MAX_SAMPLES = 3000.0
    const val MAX_FACES = 3
    const val OVAL = 36
    private val IMAGE_EXT = setOf("jpg", "jpeg", "png", "webp", "heic", "heif", "bmp", "gif")
    private val VIDEO_EXT = setOf("mp4", "m4v", "mov", "3gp", "3g2", "webm", "mkv", "ts")

    /** Thư mục rãnh phân tích: files/ai-tracks (không bị hệ điều hành dọn như cache, dự án còn dùng lâu dài). */
    fun tracksDir(context: Context): File = File(context.filesDir, "ai-tracks").apply { mkdirs() }

    /** Tên file theo băm của video + đoạn cắt + phiên bản cách phân tích. */
    fun key(uri: String, startMs: Long, endMs: Long): String {
      val md = MessageDigest.getInstance("SHA-1")
      val bytes = md.digest("v1|$uri|$startMs|$endMs".toByteArray())
      return bytes.joinToString("") { String.format(Locale.US, "%02x", it) }.take(24)
    }
  }
}
