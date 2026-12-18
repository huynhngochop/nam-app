package vn.namapp.editvideo.engine

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.util.Pair
import androidx.annotation.OptIn
import androidx.media3.common.OverlaySettings
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BitmapOverlay
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * Chữ và sticker vẽ bằng Canvas thành Bitmap một lần, rồi GPU đặt lên khung (vị trí, phóng, xoay,
 * mờ theo hoạt ảnh và chuyển động keyframe). Chỉ vẽ lại Bitmap khi nội dung đổi (hiệu ứng gõ chữ), nên rất nhẹ.
 */
@OptIn(UnstableApi::class)
abstract class LayerOverlay(protected val o: EOverlay) : BitmapOverlay() {
  protected var frameW = 0
  protected var frameH = 0
  private var settings = Settings()
  private val motion = FloatArray(4)

  override fun configure(videoSize: Size) {
    super.configure(videoSize)
    if (videoSize.width != frameW || videoSize.height != frameH) {
      frameW = videoSize.width
      frameH = videoSize.height
      onFrameSize()
    }
  }

  protected abstract fun onFrameSize()

  override fun getOverlaySettings(presentationTimeUs: Long): OverlaySettings {
    val t = presentationTimeUs / 1000f
    val s = Settings()
    if (t < o.startMs || t >= o.endMs || frameW == 0) {
      s.alpha = 0f
      settings = s
      return s
    }
    var alpha = o.opacity
    var scale = o.scale
    var dx = 0f
    var dy = 0f
    var rot = o.rotation
    val inP = progress(t - o.startMs, o.animIn.durationMs)
    val outP = progress(o.endMs - t, o.animOut.durationMs)
    val a = apply(o.animIn.type, inP, entering = true)
    val b = apply(o.animOut.type, outP, entering = false)
    alpha *= a[0] * b[0]
    scale *= a[1] * b[1]
    dx += a[2] + b[2]
    dy += a[3] + b[3]
    rot += a[4] + b[4]
    // Chuyển động theo keyframe (đợt 2), atMs tính từ startMs của lớp. Giống evalOverlayMotion() ở timeline.ts.
    if (o.keyframes.isNotEmpty()) {
      evalKeyframes(o.keyframes, t - o.startMs, motion)
      scale *= motion[0]
      dx += motion[1]
      dy += motion[2]
      rot += motion[3]
    }
    s.alpha = alpha.coerceIn(0f, 1f)
    s.scale = max(0.001f, scale)
    s.anchorX = (o.x + dx) * 2f - 1f
    s.anchorY = 1f - (o.y + dy) * 2f
    // OverlaySettings xoay ngược chiều kim đồng hồ; dự án tính theo chiều kim đồng hồ.
    s.rotation = -rot
    settings = s
    return s
  }

  /** Phần đã chạy của hoạt ảnh vào/ra, 0..1 (1 = xong hoặc không có hoạt ảnh). */
  private fun progress(elapsedMs: Float, durationMs: Long): Float =
    if (durationMs <= 0) 1f else (elapsedMs / durationMs).coerceIn(0f, 1f)

  /** [alpha, scale, dx, dy, rotation] cho một hoạt ảnh. */
  private fun apply(type: String, p: Float, entering: Boolean): FloatArray {
    val r = floatArrayOf(1f, 1f, 0f, 0f, 0f)
    if (p >= 1f) return r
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
      "typewriter" -> r[0] = 1f // xử lý ở chỗ vẽ chữ
      else -> {}
    }
    return r
  }

  private fun backOut(x: Float): Float {
    val c1 = 1.70158f
    val c3 = c1 + 1f
    val t = x - 1f
    return 1f + c3 * t * t * t + c1 * t * t
  }

  /** Số ký tự hiện của hiệu ứng gõ chữ tại thời điểm t (ms), hoặc -1 nếu hiện đủ. */
  protected fun typedChars(t: Float, total: Int): Int {
    var n = -1
    if (o.animIn.type == "typewriter" && o.animIn.durationMs > 0) {
      val p = ((t - o.startMs) / o.animIn.durationMs).coerceIn(0f, 1f)
      if (p < 1f) n = ceil(total * p).toInt()
    }
    if (o.animOut.type == "typewriter" && o.animOut.durationMs > 0) {
      val p = ((o.endMs - t) / o.animOut.durationMs).coerceIn(0f, 1f)
      if (p < 1f) n = if (n < 0) ceil(total * p).toInt() else min(n, ceil(total * p).toInt())
    }
    return n
  }

  private class Settings : OverlaySettings {
    var alpha = 1f
    var scale = 1f
    var anchorX = 0f
    var anchorY = 0f
    var rotation = 0f
    override fun getAlphaScale(): Float = alpha
    override fun getScale(): Pair<Float, Float> = Pair.create(scale, scale)
    override fun getBackgroundFrameAnchor(): Pair<Float, Float> = Pair.create(anchorX, anchorY)
    override fun getRotationDegrees(): Float = rotation
  }
}

@OptIn(UnstableApi::class)
class TextLayer(o: EOverlay, private val fonts: (String) -> Typeface?) : LayerOverlay(o) {
  private val style = o.style!!
  private var bitmap: Bitmap? = null
  private var canvas: Canvas? = null
  private var shown = -2
  private var pad = 0f
  private var layoutW = 0
  private val paint = TextPaint(Paint.ANTI_ALIAS_FLAG)
  private val boxPaint = Paint(Paint.ANTI_ALIAS_FLAG)

  override fun onFrameSize() {
    bitmap?.recycle()
    val px = style.size * frameH
    var tf = style.fontUri?.let(fonts) ?: Typeface.SANS_SERIF
    val flags = (if (style.bold) Typeface.BOLD else 0) or (if (style.italic) Typeface.ITALIC else 0)
    if (flags != 0) tf = Typeface.create(tf, flags)
    paint.typeface = tf
    paint.textSize = px
    paint.letterSpacing = style.letterSpacing
    paint.color = style.color
    val maxW = max(1, (style.maxWidth * frameW).roundToInt())
    val full = layout(o.text, maxW)
    var w = 0f
    for (i in 0 until full.lineCount) w = max(w, full.getLineWidth(i))
    layoutW = max(1, ceil(w).toInt())
    val stroke = style.strokeWidth * px
    val shadow = if (style.hasShadow) (style.shadowBlur + max(abs(style.shadowDx), abs(style.shadowDy))) * px else 0f
    val box = if (style.hasBox) style.boxPadding * px else 0f
    pad = ceil(max(stroke, max(shadow, box)) + 2f)
    val bw = min(frameW * 2, layoutW + (pad * 2).toInt())
    val bh = min(frameH * 2, full.height + (pad * 2).toInt())
    bitmap = Bitmap.createBitmap(max(1, bw), max(1, bh), Bitmap.Config.ARGB_8888)
    canvas = Canvas(bitmap!!)
    shown = -2
  }

  private fun layout(text: CharSequence, width: Int): StaticLayout {
    val align = when (style.align) {
      "left" -> Layout.Alignment.ALIGN_NORMAL
      "right" -> Layout.Alignment.ALIGN_OPPOSITE
      else -> Layout.Alignment.ALIGN_CENTER
    }
    return StaticLayout.Builder.obtain(text, 0, text.length, paint, width)
      .setAlignment(align)
      .setLineSpacing(0f, style.lineHeight)
      .setIncludePad(false)
      .build()
  }

  override fun getBitmap(presentationTimeUs: Long): Bitmap {
    val bmp = bitmap ?: Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888).also { bitmap = it }
    val c = canvas ?: return bmp
    val n = typedChars(presentationTimeUs / 1000f, o.text.length)
    if (n != shown) {
      shown = n
      draw(c, bmp, if (n < 0) o.text else o.text.substring(0, n.coerceIn(0, o.text.length)))
    }
    return bmp
  }

  private fun draw(c: Canvas, bmp: Bitmap, text: String) {
    bmp.eraseColor(Color.TRANSPARENT)
    val px = paint.textSize
    if (style.hasBox && text.isNotEmpty()) {
      boxPaint.color = style.boxColor
      val r = style.boxRadius * px
      c.drawRoundRect(RectF(0f, 0f, bmp.width.toFloat(), bmp.height.toFloat()), r, r, boxPaint)
    }
    // Bố cục theo cả câu để chữ đang gõ không bị nhảy chỗ.
    val l = layout(text, layoutW)
    c.save()
    c.translate(pad, pad)
    if (style.strokeWidth > 0f) {
      paint.style = Paint.Style.STROKE
      paint.strokeWidth = style.strokeWidth * px * 2f
      paint.strokeJoin = Paint.Join.ROUND
      paint.color = style.strokeColor
      if (style.hasShadow) {
        paint.setShadowLayer(max(0.5f, style.shadowBlur * px), style.shadowDx * px, style.shadowDy * px, style.shadowColor)
      }
      l.draw(c)
      paint.clearShadowLayer()
    } else if (style.hasShadow) {
      paint.setShadowLayer(max(0.5f, style.shadowBlur * px), style.shadowDx * px, style.shadowDy * px, style.shadowColor)
    }
    paint.style = Paint.Style.FILL
    paint.color = style.color
    l.draw(c)
    paint.clearShadowLayer()
    c.restore()
  }

  override fun release() {
    super.release()
    bitmap?.recycle()
    bitmap = null
  }
}

@OptIn(UnstableApi::class)
class StickerLayer(o: EOverlay, private val loader: (String, Int) -> Bitmap?) : LayerOverlay(o) {
  private var bitmap: Bitmap? = null

  override fun onFrameSize() {
    bitmap?.recycle()
    val targetW = max(8, (o.width * frameW).roundToInt())
    val src = loader(o.uri, targetW)
    bitmap = if (src == null) {
      null
    } else if (src.width == targetW) {
      src
    } else {
      val h = max(1, (src.height.toFloat() * targetW / src.width).roundToInt())
      Bitmap.createScaledBitmap(src, targetW, h, true).also { if (it !== src) src.recycle() }
    }
  }

  override fun getBitmap(presentationTimeUs: Long): Bitmap =
    bitmap ?: Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888).also { bitmap = it }

  override fun release() {
    super.release()
    bitmap?.recycle()
    bitmap = null
  }
}
