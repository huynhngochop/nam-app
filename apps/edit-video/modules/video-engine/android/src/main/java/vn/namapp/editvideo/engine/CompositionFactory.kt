package vn.namapp.editvideo.engine

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.SpeedParameters
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.SpeedProvider
import androidx.media3.common.util.ExperimentalApi
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.TextureOverlay
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** Một bản dựng sẵn để xem trước hoặc xuất. */
class BuiltComposition(val composition: Composition, val width: Int, val height: Int, val durationMs: Long)

/**
 * Dựng Composition của Media3 từ dự án. Dùng chung cho xem trước (CompositionPlayer) và xuất
 * (Transformer), nên hình xem trước và video xuất ra giống nhau, chỉ khác độ phân giải.
 *
 * Chuỗi 0: các clip lớp chính (hình + tiếng của clip, ảnh thì im lặng).
 * Chuỗi 1..n: mỗi đoạn nhạc/thu âm một chuỗi chỉ có tiếng, đệm khoảng lặng ở đầu tới đúng vị trí.
 * Chữ, sticker, bộ lọc chung và mờ đầu/cuối là hiệu ứng của cả composition.
 */
@OptIn(UnstableApi::class, ExperimentalApi::class)
object CompositionFactory {
  /** Cạnh dài tối đa khi giải mã ảnh, để máy yếu không hết bộ nhớ. */
  private const val MAX_IMAGE_PX = 4096
  private const val MAX_LOOPS = 200

  fun build(context: Context, p: EProject, width: Int, height: Int, preview: Boolean): BuiltComposition {
    val longEdge = max(width, height)
    // Máy yếu xem trước: hiệu ứng nặng (nhoè, viền) lấy nửa số mẫu. Xuất luôn đủ mẫu.
    val lite = preview && DeviceInfo.isLowEnd(context)
    val lut: (String) -> Bitmap? = { uri ->
      try {
        UriIO.open(context, uri).use {
          BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inScaled = false })
        }
      } catch (_: Exception) {
        null
      }
    }

    val main = EditedMediaItemSequence.Builder(setOf(C.TRACK_TYPE_AUDIO, C.TRACK_TYPE_VIDEO))
    for (c in p.main) main.addItem(mainItem(context, p, c, width, height, longEdge, preview, lite, lut))

    val sequences = ArrayList<EditedMediaItemSequence>()
    sequences.add(main.build())
    for (a in p.audio) audioSequence(p, a)?.let(sequences::add)

    val effects = ArrayList<Effect>()
    // Lượt dùng chung: bộ lọc chung, rãnh hiệu ứng (sau bộ lọc), mờ đầu/cuối. Không có gì thì bỏ hẳn lượt vẽ.
    if ((p.filter != null && !p.filter.isNoOp) || p.fadeInMs > 0 || p.fadeOutMs > 0 || p.effects.isNotEmpty()) {
      effects.add(
        ClipEffect(
          ClipSpec(
            0, 0, null, p.filter, p.fadeInMs, p.fadeOutMs, p.durationMs, lut,
            timedEffects = p.effects,
            lite = lite,
          ),
        ),
      )
    }
    if (p.overlays.isNotEmpty()) {
      val layers = ArrayList<TextureOverlay>()
      for (o in p.overlays) {
        if (o.isText) {
          if (o.text.isNotBlank()) layers.add(TextLayer(o) { uri -> Fonts.load(context, uri) })
        } else if (o.uri.isNotBlank()) {
          layers.add(
            StickerLayer(o) { uri, w ->
              try {
                Images.decode(context, uri, max(64, w) * 2)
              } catch (_: Exception) {
                null
              }
            },
          )
        }
      }
      if (layers.isNotEmpty()) effects.add(OverlayEffect(layers))
    }

    val composition = Composition.Builder(sequences)
      .setEffects(Effects(emptyList(), effects))
      .setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL)
      .build()
    return BuiltComposition(composition, width, height, p.durationMs)
  }

  private fun mainItem(
    context: Context,
    p: EProject,
    c: EClip,
    width: Int,
    height: Int,
    longEdge: Int,
    preview: Boolean,
    lite: Boolean,
    lut: (String) -> Bitmap?,
  ): EditedMediaItem {
    val video: List<Effect> = listOf(ClipEffect(ClipSpec(width, height, c, c.filter, lutLoader = lut, lite = lite)))
    if (c.isImage) {
      val maxPx = when {
        c.decodeMaxPx > 0 -> min(c.decodeMaxPx, MAX_IMAGE_PX)
        preview -> (longEdge * 1.25f).roundToInt()
        else -> (longEdge * 1.5f).roundToInt()
      }.coerceIn(256, MAX_IMAGE_PX)
      if (!UriIO.exists(context, c.uri)) throw java.io.FileNotFoundException(c.uri)
      val file = Images.prepare(context, c.uri, maxPx)
      val item = MediaItem.Builder()
        .setUri(Uri.fromFile(file))
        .setMimeType(MimeTypes.IMAGE_JPEG)
        .setImageDurationMs(c.durationMs)
        .build()
      return EditedMediaItem.Builder(item)
        .setDurationUs(c.durationMs * 1000)
        .setFrameRate(p.fps)
        .setEffects(Effects(emptyList(), video))
        .build()
    }
    if (!UriIO.exists(context, c.uri)) throw java.io.FileNotFoundException(c.uri)
    val clipping = MediaItem.ClippingConfiguration.Builder()
      .setStartPositionMs(c.trimInMs)
      .apply { if (c.trimOutMs > c.trimInMs) setEndPositionMs(c.trimOutMs) }
      .build()
    val item = MediaItem.Builder().setUri(UriIO.parse(c.uri)).setClippingConfiguration(clipping).build()
    val audio = ArrayList<AudioProcessor>()
    if (c.volume > 0f &&
      GainFadeProcessor.needed(c.volume, c.audioFadeInMs, c.audioFadeOutMs, p.fadeInMs, p.fadeOutMs)
    ) {
      audio.add(
        GainFadeProcessor(
          c.volume, c.audioFadeInMs, c.audioFadeOutMs, c.durationMs,
          c.startMs, p.fadeInMs, p.fadeOutMs, p.durationMs,
        ),
      )
    }
    val b = EditedMediaItem.Builder(item)
      .setRemoveAudio(c.volume <= 0f)
      .setEffects(Effects(audio, video))
    if (c.speed != 1f) b.setSpeed(SpeedParameters(ConstantSpeed(c.speed), c.keepPitch))
    return b.build()
  }

  private fun audioSequence(p: EProject, a: EAudio): EditedMediaItemSequence? {
    val segment = a.trimOutMs - a.trimInMs
    if (segment <= 0 || a.durationMs <= 0 || a.startMs >= p.durationMs) return null
    val seq = EditedMediaItemSequence.Builder(setOf(C.TRACK_TYPE_AUDIO))
    if (a.startMs > 0) seq.addGap(a.startMs * 1000)
    var placed = 0L
    var loops = 0
    while (placed < a.durationMs && loops < MAX_LOOPS) {
      val take = min(segment, a.durationMs - placed)
      if (take < 20) break
      val first = placed == 0L
      val last = placed + take >= a.durationMs || !a.loop
      val clipping = MediaItem.ClippingConfiguration.Builder()
        .setStartPositionMs(a.trimInMs)
        .setEndPositionMs(a.trimInMs + take)
        .build()
      val item = MediaItem.Builder().setUri(UriIO.parse(a.uri)).setClippingConfiguration(clipping).build()
      val fadeIn = if (first) a.fadeInMs else 0L
      val fadeOut = if (last) a.fadeOutMs else 0L
      val procs = ArrayList<AudioProcessor>()
      if (GainFadeProcessor.needed(a.volume, fadeIn, fadeOut, p.fadeInMs, p.fadeOutMs)) {
        procs.add(
          GainFadeProcessor(a.volume, fadeIn, fadeOut, take, a.startMs + placed, p.fadeInMs, p.fadeOutMs, p.durationMs),
        )
      }
      seq.addItem(
        EditedMediaItem.Builder(item)
          .setRemoveVideo(true)
          .setEffects(Effects(procs, emptyList()))
          .build(),
      )
      placed += take
      loops++
      if (!a.loop) break
    }
    return seq.build()
  }

  /** Cạnh ngắn của khung xem trước: nhẹ hơn khung xuất nhiều mà trên màn điện thoại vẫn nét. */
  fun previewShortSide(lowEnd: Boolean) = if (lowEnd) 540 else 720
}

private class ConstantSpeed(private val speed: Float) : SpeedProvider {
  override fun getSpeed(timeUs: Long): Float = speed
  override fun getNextSpeedChangeTimeUs(timeUs: Long): Long = C.TIME_UNSET
}
