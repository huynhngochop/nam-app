package vn.namapp.editvideo.ai

import android.content.Context
import android.graphics.Bitmap
import android.util.Log
import android.graphics.Color
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.segmentation.subject.SubjectSegmentation
import com.google.mlkit.vision.segmentation.subject.SubjectSegmenter
import com.google.mlkit.vision.segmentation.subject.SubjectSegmenterOptions
import org.json.JSONObject
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Xoá phông bằng ML Kit Subject Segmentation (qua Google Play services): mặt nạ "độ tin là chủ thể" từng điểm ảnh.
 * Ảnh xử lý tối đa 1600 px cạnh dài; mặt nạ chạy trên bản thu nhỏ (cạnh dài ≤ 1280) cho nhanh và đỡ tốn bộ nhớ, phóng mặt nạ lại cỡ ảnh.
 */
class Segment {
  val client: SubjectSegmenter = SubjectSegmentation.getClient(
    SubjectSegmenterOptions.Builder().enableForegroundConfidenceMask().build(),
  )

  fun close() {
    try {
      client.close()
    } catch (_: Throwable) {
      // không sao
    }
  }

  /**
   * Độ phủ 0..1 (đã làm mềm mép) cho từng điểm ảnh của [bmp]. Dùng ML Kit (tách mọi chủ thể) khi máy đã có mô-đun;
   * máy chưa tải được mô-đun (không mạng, Play services tắt tải) thì dùng mô hình tách người gộp trong APK.
   */
  fun alpha(context: Context, bmp: Bitmap): FloatArray = try {
    mlkitAlpha(bmp)
  } catch (e: AiFailure) {
    if (e.code != "MODEL_NOT_READY") throw e
    Log.w("AiVision", "ML Kit tách chủ thể chưa tải, dùng mô hình tách người trong APK", e)
    selfieAlpha(context, bmp)
  } catch (t: Throwable) {
    Log.w("AiVision", "ML Kit tách chủ thể chưa sẵn sàng, dùng mô hình tách người trong APK", t)
    selfieAlpha(context, bmp)
  }

  /** Tách người bằng selfie_segmenter (MediaPipe, Apache 2.0) qua LiteRT trong APK. */
  private fun selfieAlpha(context: Context, bmp: Bitmap): FloatArray {
    val landscape = bmp.width > bmp.height * 1.2f
    val iw = 256
    val ih = if (landscape) 144 else 256
    val runner = Tflite.open(context, if (landscape) "selfie_segmenter_landscape.tflite" else "selfie_segmenter.tflite", false)
    try {
      val small = Bitmap.createScaledBitmap(bmp, iw, ih, true)
      val px = IntArray(iw * ih)
      small.getPixels(px, 0, iw, 0, 0, iw, ih)
      if (small !== bmp) small.recycle()
      val input = Tflite.floats(iw * ih * 3)
      for (c in px) {
        input.putFloat(((c shr 16) and 0xff) / 255f)
        input.putFloat(((c shr 8) and 0xff) / 255f)
        input.putFloat((c and 0xff) / 255f)
      }
      input.rewind()
      val output = Tflite.floats(iw * ih)
      runner.api.run(input, output)
      output.rewind()
      val conf = FloatArray(iw * ih)
      output.asFloatBuffer().get(conf)
      var any = false
      for (i in conf.indices) {
        conf[i] = smooth((conf[i] - 0.3f) / 0.4f)
        if (conf[i] > 0.5f) any = true
      }
      if (!any) throw AiFailure("NO_SUBJECT", "Không thấy người trong ảnh")
      return upscale(conf, iw, ih, bmp.width, bmp.height)
    } finally {
      runner.close()
    }
  }

  private fun mlkitAlpha(bmp: Bitmap): FloatArray {
    val small = Images.shrink(bmp, SEG_SIDE)
    val sw = small.width
    val sh = small.height
    val result = Faces.await(client.process(InputImage.fromBitmap(small, 0)), 30)
    val buf = result.foregroundConfidenceMask ?: throw AiFailure("NO_SUBJECT", "Không tách được chủ thể")
    buf.rewind()
    if (buf.remaining() < sw * sh) throw AiFailure("NO_SUBJECT", "Mặt nạ không khớp cỡ ảnh")
    val conf = FloatArray(sw * sh)
    buf.get(conf)
    if (small !== bmp) small.recycle()
    // Ngưỡng mềm: < 0,3 là nền, > 0,7 là người.
    for (i in conf.indices) conf[i] = smooth((conf[i] - 0.3f) / 0.4f)
    return if (sw == bmp.width && sh == bmp.height) conf else upscale(conf, sw, sh, bmp.width, bmp.height)
  }

  fun run(context: Context, uri: String, optionsJson: String): Map<String, Any?> {
    val o = JSONObject(optionsJson)
    val mode = o.optString("mode", "transparent")
    // 1600 px: đủ nét cho video 1080p, mỗi mảng điểm ảnh ~10 MB (bộ nhớ Java có hạn).
    val bmp = Images.load(context, uri, MAX_SIDE)
    val w = bmp.width
    val h = bmp.height
    val a = alpha(context, bmp)

    // Khung chủ thể.
    var minX = w
    var minY = h
    var maxX = -1
    var maxY = -1
    var solid = 0
    for (y in 0 until h) {
      val row = y * w
      for (x in 0 until w) {
        if (a[row + x] > 0.5f) {
          solid++
          if (x < minX) minX = x
          if (x > maxX) maxX = x
          if (y < minY) minY = y
          if (y > maxY) maxY = y
        }
      }
    }
    if (solid < w * h / 200 || maxX < minX) {
      bmp.recycle()
      throw AiFailure("NO_SUBJECT", "Không thấy người hay vật nổi bật")
    }

    val px = IntArray(w * h)
    bmp.getPixels(px, 0, w, 0, 0, w, h)

    // PNG nền trong suốt, cùng cỡ ảnh.
    val cut = IntArray(w * h)
    for (i in px.indices) {
      val al = (a[i] * 255f + 0.5f).toInt()
      cut[i] = (al shl 24) or (px[i] and 0xffffff)
    }
    val cutBmp = Bitmap.createBitmap(cut, w, h, Bitmap.Config.ARGB_8888)
    val cutUri = Images.savePng(cutBmp, Images.newFile(context, "cutout", "png"))

    // PNG cắt sát chủ thể (nhãn dán).
    val m = (max(maxX - minX, maxY - minY) * 0.03f).roundToInt()
    val bx = max(0, minX - m)
    val by = max(0, minY - m)
    val bw = min(w, maxX + m + 1) - bx
    val bh = min(h, maxY + m + 1) - by
    val subjBmp = Bitmap.createBitmap(cutBmp, bx, by, bw, bh)
    val subjUri = Images.savePng(subjBmp, Images.newFile(context, "subject", "png"))
    if (subjBmp !== cutBmp) subjBmp.recycle()
    cutBmp.recycle()

    val resultUri: String = when (mode) {
      "color" -> {
        val col = parseColor(o.optString("color", "#FFFFFF")) ?: Color.WHITE
        composite(context, px, a, w, h) { col }
      }
      "blur" -> {
        val bg = Images.blurred(bmp, 1.2f)
        val bp = IntArray(w * h)
        bg.getPixels(bp, 0, w, 0, 0, w, h)
        bg.recycle()
        composite(context, px, a, w, h) { bp[it] }
      }
      "image" -> {
        val bgUri = o.optString("backgroundUri", "")
        if (bgUri.isEmpty()) throw AiFailure("BAD_IMAGE", "Chưa chọn ảnh nền")
        val src = Images.load(context, bgUri)
        val bg = Images.coverInto(src, w, h)
        src.recycle()
        val bp = IntArray(w * h)
        bg.getPixels(bp, 0, w, 0, 0, w, h)
        bg.recycle()
        composite(context, px, a, w, h) { bp[it] }
      }
      else -> cutUri
    }

    val plateUri = if (o.optBoolean("plate", false)) plate(context, bmp, px, a) else null
    bmp.recycle()

    return mapOf(
      "uri" to resultUri,
      "width" to w,
      "height" to h,
      "cutout" to cutUri,
      "subject" to mapOf("uri" to subjUri, "width" to bw, "height" to bh),
      "plate" to plateUri,
      "bounds" to mapOf(
        "x" to bx.toDouble() / w,
        "y" to by.toDouble() / h,
        "w" to bw.toDouble() / w,
        "h" to bh.toDouble() / h,
      ),
    )
  }

  private inline fun composite(
    context: Context,
    px: IntArray,
    a: FloatArray,
    w: Int,
    h: Int,
    bg: (Int) -> Int,
  ): String {
    val out = IntArray(px.size)
    for (i in px.indices) {
      val al = a[i]
      val f = px[i]
      val b = bg(i)
      out[i] = Color.rgb(
        Images.clamp255(((f shr 16) and 0xff) * al + ((b shr 16) and 0xff) * (1 - al)),
        Images.clamp255(((f shr 8) and 0xff) * al + ((b shr 8) and 0xff) * (1 - al)),
        Images.clamp255((f and 0xff) * al + (b and 0xff) * (1 - al)),
      )
    }
    val bmp = Bitmap.createBitmap(out, w, h, Bitmap.Config.ARGB_8888)
    val uri = Images.saveJpeg(bmp, Images.newFile(context, "bg", "jpg"), 92)
    bmp.recycle()
    return uri
  }

  /**
   * Nền đã lấp chỗ chủ thể (cho ảnh động 3D): làm mờ có trọng số (chỉ lấy màu nền xung quanh) ở 1/4 cỡ ảnh, nới vùng
   * chủ thể ra một chút, rồi phủ màu lấp lên đúng vùng đó.
   */
  private fun plate(context: Context, bmp: Bitmap, px: IntArray, a: FloatArray): String {
    val w = bmp.width
    val h = bmp.height
    val sw = max(8, w / 4)
    val sh = max(8, h / 4)
    val sa = FloatArray(sw * sh)
    val sr = FloatArray(sw * sh)
    val sg = FloatArray(sw * sh)
    val sb = FloatArray(sw * sh)
    for (y in 0 until sh) {
      val yy = min(h - 1, y * h / sh)
      for (x in 0 until sw) {
        val xx = min(w - 1, x * w / sw)
        val i = yy * w + xx
        val j = y * sw + x
        sa[j] = a[i]
        sr[j] = ((px[i] shr 16) and 0xff).toFloat()
        sg[j] = ((px[i] shr 8) and 0xff).toFloat()
        sb[j] = (px[i] and 0xff).toFloat()
      }
    }
    // Nới vùng chủ thể: làm mờ mặt nạ rồi khuếch đại.
    val grow = Images.blurChannel(sa, sw, sh, max(2, max(sw, sh) / 100), 2)
    for (i in grow.indices) grow[i] = min(1f, max(sa[i], grow[i] * 2.5f))
    val wgt = FloatArray(sw * sh) { 1f - grow[it] }
    // Màu nhân trọng số nền: điểm thuộc chủ thể (đã nới) không góp màu.
    for (i in wgt.indices) {
      sr[i] *= wgt[i]
      sg[i] *= wgt[i]
      sb[i] *= wgt[i]
    }
    val r = max(3, max(sw, sh) / 14)
    val br = Images.blurChannel(sr, sw, sh, r)
    val bg = Images.blurChannel(sg, sw, sh, r)
    val bb = Images.blurChannel(sb, sw, sh, r)
    val bw = Images.blurChannel(wgt, sw, sh, r)
    // Màu nền trung bình khi chủ thể chiếm gần hết khung.
    var tr = 0.0
    var tg = 0.0
    var tb = 0.0
    var tw = 0.0
    for (i in wgt.indices) {
      tr += sr[i]; tg += sg[i]; tb += sb[i]; tw += wgt[i]
    }
    val mr = if (tw > 0) (tr / tw).toFloat() else 128f
    val mg = if (tw > 0) (tg / tw).toFloat() else 128f
    val mb = if (tw > 0) (tb / tw).toFloat() else 128f
    val fill = IntArray(sw * sh)
    for (i in fill.indices) {
      val ww = bw[i]
      val k = min(1f, ww * 8f)
      val fr = if (ww > 1e-4f) br[i] / ww else mr
      val fg = if (ww > 1e-4f) bg[i] / ww else mg
      val fb = if (ww > 1e-4f) bb[i] / ww else mb
      val al = (grow[i] * 255f + 0.5f).toInt().coerceIn(0, 255)
      fill[i] = Color.argb(
        al,
        Images.clamp255(fr * k + mr * (1 - k)),
        Images.clamp255(fg * k + mg * (1 - k)),
        Images.clamp255(fb * k + mb * (1 - k)),
      )
    }
    val small = Bitmap.createBitmap(fill, sw, sh, Bitmap.Config.ARGB_8888)
    val big = Bitmap.createScaledBitmap(small, w, h, true)
    if (big !== small) small.recycle()
    val fp = IntArray(w * h)
    big.getPixels(fp, 0, w, 0, 0, w, h)
    big.recycle()
    val out = IntArray(w * h)
    for (i in out.indices) {
      val f = fp[i]
      val al = max((f ushr 24) / 255f, a[i])
      val o = px[i]
      out[i] = Color.rgb(
        Images.clamp255(((o shr 16) and 0xff) * (1 - al) + ((f shr 16) and 0xff) * al),
        Images.clamp255(((o shr 8) and 0xff) * (1 - al) + ((f shr 8) and 0xff) * al),
        Images.clamp255((o and 0xff) * (1 - al) + (f and 0xff) * al),
      )
    }
    val ob = Bitmap.createBitmap(out, w, h, Bitmap.Config.ARGB_8888)
    val uri = Images.saveJpeg(ob, Images.newFile(context, "plate", "jpg"), 90)
    ob.recycle()
    return uri
  }

  companion object {
    private const val SEG_SIDE = 1280
    private const val MAX_SIDE = 1600

    private fun smooth(t: Float): Float {
      val x = t.coerceIn(0f, 1f)
      return x * x * (3f - 2f * x)
    }

    /** Phóng mặt nạ bằng nội suy song tuyến. */
    fun upscale(src: FloatArray, sw: Int, sh: Int, w: Int, h: Int): FloatArray {
      val out = FloatArray(w * h)
      val fx = (sw - 1).toFloat() / max(1, w - 1)
      val fy = (sh - 1).toFloat() / max(1, h - 1)
      for (y in 0 until h) {
        val gy = y * fy
        val y0 = gy.toInt().coerceIn(0, sh - 1)
        val y1 = min(sh - 1, y0 + 1)
        val ty = gy - y0
        for (x in 0 until w) {
          val gx = x * fx
          val x0 = gx.toInt().coerceIn(0, sw - 1)
          val x1 = min(sw - 1, x0 + 1)
          val tx = gx - x0
          val top = src[y0 * sw + x0] * (1 - tx) + src[y0 * sw + x1] * tx
          val bot = src[y1 * sw + x0] * (1 - tx) + src[y1 * sw + x1] * tx
          out[y * w + x] = top * (1 - ty) + bot * ty
        }
      }
      return out
    }

    fun parseColor(s: String?): Int? = try {
      if (s.isNullOrBlank()) null else Color.parseColor(s)
    } catch (_: Throwable) {
      null
    }
  }
}
