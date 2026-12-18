package vn.namapp.editvideo.ai

import android.content.Context
import android.graphics.Bitmap
import org.json.JSONObject
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Phong cách tranh cho ảnh: mạng chuyển phong cách tuỳ ý của Magenta (Apache 2.0), bản TFLite float16 đã dựng lại
 * để nhận ảnh cỡ bất kỳ (modules/ai-vision/tools/rebuild_style.py, nguồn trong ROUND3.md). Véc-tơ phong cách (100 số) của từng mẫu đã tính sẵn từ tranh
 * (assets/ai-vision/styles.json), nên trên máy chỉ chạy mạng chuyển (~0,4 MB), không cần mạng dự đoán (~4,7 MB).
 *
 * Chạy CPU (XNNPACK) với cỡ đầu vào đổi theo ảnh: cạnh dài 960 px mất khoảng 1–2 giây trên máy tầm trung.
 */
object StyleTransfer {
  private const val SIDE = 960
  private var cache: Map<String, FloatArray>? = null

  fun styles(context: Context): Map<String, FloatArray> {
    cache?.let { return it }
    val text = context.assets.open("${Tflite.DIR}/styles.json").use { it.readBytes().toString(Charsets.UTF_8) }
    val root = JSONObject(text).getJSONObject("styles")
    val out = HashMap<String, FloatArray>()
    for (id in root.keys()) {
      val arr = root.getJSONArray(id)
      out[id] = FloatArray(arr.length()) { arr.getDouble(it).toFloat() }
    }
    cache = out
    return out
  }

  fun run(context: Context, uri: String, styleId: String, strength: Float): Map<String, Any?> {
    val vec = styles(context)[styleId] ?: throw AiFailure("BAD_STYLE", "Không có kiểu tranh $styleId")
    Images.prune(context)
    val src = Images.load(context, uri, Images.MAX_SIDE)
    // Cạnh là bội số của 4 (mạng thu nhỏ hai lần rồi phóng lại).
    val k = if (max(src.width, src.height) > SIDE) SIDE.toFloat() / max(src.width, src.height) else 1f
    val w = max(16, ((src.width * k).roundToInt() / 4) * 4)
    val h = max(16, ((src.height * k).roundToInt() / 4) * 4)
    val small = Bitmap.createScaledBitmap(src, w, h, true)
    if (small !== src) src.recycle()
    val px = IntArray(w * h)
    small.getPixels(px, 0, w, 0, 0, w, h)
    small.recycle()

    val runner = Tflite.open(context, "style_transfer.tflite", preferGpu = false)
    try {
      val api = runner.api
      var contentIdx = 0
      var styleIdx = 1
      for (i in 0 until api.inputTensorCount) {
        val sig = api.getInputTensor(i).shapeSignature()
        if (sig.isNotEmpty() && sig[sig.size - 1] == vec.size) styleIdx = i else contentIdx = i
      }
      api.resizeInput(contentIdx, intArrayOf(1, h, w, 3))
      api.allocateTensors()
      val content = Tflite.floats(w * h * 3)
      for (c in px) {
        content.putFloat(((c shr 16) and 0xff) / 255f)
        content.putFloat(((c shr 8) and 0xff) / 255f)
        content.putFloat((c and 0xff) / 255f)
      }
      content.rewind()
      val style = Tflite.floats(vec.size)
      for (v in vec) style.putFloat(v)
      style.rewind()
      val inputs = arrayOfNulls<Any>(api.inputTensorCount)
      inputs[contentIdx] = content
      inputs[styleIdx] = style
      val output = Tflite.floats(w * h * 3)
      api.runForMultipleInputsOutputs(inputs, mapOf<Int, Any>(0 to output))
      output.rewind()
      val fb = output.asFloatBuffer()
      val s = strength.coerceIn(0f, 1f)
      val out = IntArray(w * h)
      for (i in 0 until w * h) {
        val o = px[i]
        val r = fb.get() * 255f
        val g = fb.get() * 255f
        val b = fb.get() * 255f
        out[i] = (0xff shl 24) or
          (Images.clamp255(r * s + ((o shr 16) and 0xff) * (1 - s)) shl 16) or
          (Images.clamp255(g * s + ((o shr 8) and 0xff) * (1 - s)) shl 8) or
          Images.clamp255(b * s + (o and 0xff) * (1 - s))
      }
      val bmp = Bitmap.createBitmap(out, w, h, Bitmap.Config.ARGB_8888)
      val result = Images.saveJpeg(bmp, Images.newFile(context, "style", "jpg"), 93)
      bmp.recycle()
      return mapOf("uri" to result, "width" to w, "height" to h)
    } finally {
      runner.close()
    }
  }
}
