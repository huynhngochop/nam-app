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
import android.text.SpannableString
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Chữ và sticker vẽ bằng Canvas thành Bitmap một lần, rồi GPU đặt lên khung (vị trí, phóng, xoay,
 * mờ theo hoạt ảnh và chuyển động keyframe). Chỉ vẽ lại Bitmap khi nội dung đổi (hiệu ứng gõ chữ), nên rất nhẹ.
 */
@OptIn(UnstableApi::class)
abstract class LayerOverlay(protected val o: EOverlay) : BitmapOverlay() {
  protected var frameW = 0
  protected var frameH = 0
  private val settings = Settings()
  private val placed = FloatArray(5)
  private val tmp = FloatArray(5)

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
    // Dùng lại một đối tượng: Media3 đọc ngay trong lượt vẽ của khung này.
    val s = settings
    if (t < o.startMs || t >= o.endMs || frameW == 0) {
      s.alpha = 0f
      return s
    }
    // Hoạt ảnh vào/ra, keyframe (đợt 2) và chuyển động lặp (đợt 3): cùng công thức với lượt ghép (Layers.kt).
    OverlayPlacement.eval(o, t, placed, tmp)
    s.alpha = placed[OverlayPlacement.ALPHA]
    s.scale = placed[OverlayPlacement.SCALE]
    s.anchorX = placed[OverlayPlacement.X] * 2f - 1f
    s.anchorY = 1f - placed[OverlayPlacement.Y] * 2f
    // OverlaySettings xoay ngược chiều kim đồng hồ; dự án tính theo chiều kim đồng hồ.
    s.rotation = -placed[OverlayPlacement.ROT]
    return s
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
  private var shownWord = -2
  private var pad = 0f
  private val words = o.words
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
    // Chữ đang đọc phóng to (đợt 3): chừa chỗ để chữ ở mép không bị cắt.
    if (words.isNotEmpty()) pad += ceil(px * (style.activeScale - 1f) + stroke)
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
    val t = presentationTimeUs / 1000f
    val n = typedChars(t, o.text.length)
    val w = activeWord(t)
    if (n != shown || w != shownWord) {
      shown = n
      shownWord = w
      draw(c, bmp, if (n < 0) o.text else o.text.substring(0, n.coerceIn(0, o.text.length)), w)
    }
    return bmp
  }

  /** Chữ đang đọc của phụ đề (đợt 3): chữ đầu tiên có startMs ≤ t < endMs, -1 nếu không có. Không cấp phát. */
  private fun activeWord(t: Float): Int {
    for (i in words.indices) {
      val w = words[i]
      if (t < w.startMs) return -1
      if (t < w.endMs) return i
    }
    return -1
  }

  private fun draw(c: Canvas, bmp: Bitmap, text: String, wordIndex: Int) {
    bmp.eraseColor(Color.TRANSPARENT)
    val px = paint.textSize
    if (style.hasBox && text.isNotEmpty()) {
      boxPaint.color = style.boxColor
      val r = style.boxRadius * px
      c.drawRoundRect(RectF(0f, 0f, bmp.width.toFloat(), bmp.height.toFloat()), r, r, boxPaint)
    }
    // Chữ đang đọc: ẩn trong lượt vẽ cả câu (bố cục không đổi), rồi vẽ riêng bằng màu nổi và phóng to tại chỗ.
    val word = words.getOrNull(wordIndex)?.takeIf { it.to <= text.length }
    val body: CharSequence = if (word == null) {
      text
    } else {
      SpannableString(text).apply {
        setSpan(ForegroundColorSpan(Color.TRANSPARENT), word.from, word.to, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
      }
    }
    // Bố cục theo cả câu để chữ đang gõ không bị nhảy chỗ.
    val l = layout(body, layoutW)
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
    if (word != null) drawActiveWord(c, l, text, word.from, word.to, px)
    c.restore()
  }

  private fun drawActiveWord(c: Canvas, l: StaticLayout, text: String, from: Int, to: Int, px: Float) {
    val line = l.getLineForOffset(from)
    val x = l.getPrimaryHorizontal(from)
    val baseline = l.getLineBaseline(line).toFloat()
    val w = paint.measureText(text, from, to)
    c.save()
    c.scale(style.activeScale, style.activeScale, x + w / 2f, baseline - px * 0.35f)
    if (style.strokeWidth > 0f) {
      paint.style = Paint.Style.STROKE
      paint.strokeWidth = style.strokeWidth * px * 2f
      paint.strokeJoin = Paint.Join.ROUND
      paint.color = style.strokeColor
      c.drawText(text, from, to, x, baseline, paint)
    }
    paint.style = Paint.Style.FILL
    paint.color = style.activeColor
    c.drawText(text, from, to, x, baseline, paint)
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
