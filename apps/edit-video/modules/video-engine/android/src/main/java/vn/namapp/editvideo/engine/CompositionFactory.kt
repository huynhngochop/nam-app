package vn.namapp.editvideo.engine

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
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
import java.io.File
import java.io.FileOutputStream
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** Một bản dựng sẵn để xem trước hoặc xuất. */
/** multiVideo: có lớp video chồng (nhiều chuỗi hình qua bộ ghép), xem trước phải dùng đồ thị video nhiều đầu vào. */
class BuiltComposition(
  val composition: Composition,
  val width: Int,
  val height: Int,
  val durationMs: Long,
  val multiVideo: Boolean = false,
)

/**
 * Dựng Composition của Media3 từ dự án. Dùng chung cho xem trước (CompositionPlayer) và xuất
 * (Transformer), nên hình xem trước và video xuất ra giống nhau, chỉ khác độ phân giải.
 *
 * Chuỗi 0: các clip lớp chính (hình + tiếng của clip, ảnh thì im lặng).
 * Chuỗi 1..k (đợt 3): mỗi rãnh lớp video chồng một chuỗi, phủ kín từ 0 tới hết video (chỗ trống là ảnh đệm trong suốt).
 *   Bộ ghép (AtlasCompositorSettings) đặt các chuỗi vào ảnh ghép, lượt ghép (CompositeEffect) vẽ ra khung dự án.
 * Chuỗi sau đó: mỗi đoạn nhạc/thu âm một chuỗi chỉ có tiếng, đệm khoảng lặng ở đầu tới đúng vị trí.
 * Lượt ghép, bộ lọc chung, mờ đầu/cuối, chữ và sticker là hiệu ứng của cả composition (theo thứ tự đó).
 */
@OptIn(UnstableApi::class, ExperimentalApi::class)
object CompositionFactory {
  /** Cạnh dài tối đa khi giải mã ảnh, để máy yếu không hết bộ nhớ. */
  private const val MAX_IMAGE_PX = 4096
  private const val MAX_LOOPS = 200

  /** Đoạn lớp video ngắn hơn thì bỏ (bộ giải mã không kịp ra khung). */
  private const val MIN_LAYER_MS = 40L

  /** Lùi một chút khi chụp khung cuối, để chắc có khung (khung đúng điểm cuối có thể không tồn tại). */
  private const val FREEZE_BACK_MS = 30L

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

    val assets = EngineAssets(context)
    val main = EditedMediaItemSequence.Builder(setOf(C.TRACK_TYPE_AUDIO, C.TRACK_TYPE_VIDEO))
    for (c in p.main) main.addItem(mainItem(context, p, c, width, height, longEdge, preview, lite, lut, assets))

    val sequences = ArrayList<EditedMediaItemSequence>()
    sequences.add(main.build())
    // Đợt 3: lớp video chồng, mỗi rãnh một chuỗi (thứ tự rãnh = thứ tự trong ảnh ghép).
    val plan = if (p.videoLayers.isNotEmpty()) AtlasPlan.plan(context, p, width, height) else null
    if (plan != null) {
      for (tiles in plan.tracks) sequences.add(layerSequence(context, p, tiles, preview, lite, lut, assets))
    }
    for (a in p.audio) audioSequence(context, p, a)?.let(sequences::add)

    val effects = ArrayList<Effect>()
    // Lượt ghép (đợt 3): lớp video và nhãn dán có hoà trộn/mặt nạ, xen theo thứ tự z. Nhãn dán thừa chỗ thì vẽ thường.
    val composited = HashSet<EOverlay>()
    val items = ArrayList<CompositeItem>()
    if (plan != null) {
      for (t in plan.tiles) {
        val l = t.layer
        items.add(
          CompositeItem(
            l.order, l, t.fitWidth, l.blend, l.mask, l.radius, l.borderWidth, l.borderColor, t, null,
          ),
        )
      }
    }
    for (o in p.overlays) {
      if (!o.needsCompositing || o.uri.isBlank() || composited.size >= CompositeEffect.MAX_STICKERS) continue
      composited.add(o)
      items.add(CompositeItem(o.order, o, o.width, o.blend, o.mask, 0f, 0f, 0, null, o.uri))
    }
    if (plan != null || items.isNotEmpty()) effects.add(CompositeEffect(width, height, plan, items, assets))
    // Lượt dùng chung: bộ lọc chung, rãnh hiệu ứng (sau bộ lọc), mờ đầu/cuối. Không có gì thì bỏ hẳn lượt vẽ.
    if ((p.filter != null && !p.filter.isNoOp) || p.fadeInMs > 0 || p.fadeOutMs > 0 || p.effects.isNotEmpty()) {
      effects.add(
        ClipEffect(
          ClipSpec(
            0, 0, null, p.filter, p.fadeInMs, p.fadeOutMs, p.durationMs, lut,
            timedEffects = p.effects,
            lite = lite,
            assets = assets,
          ),
        ),
      )
    }
    if (p.overlays.isNotEmpty()) {
      val layers = ArrayList<TextureOverlay>()
      for (o in p.overlays) {
        if (o in composited) continue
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

    val builder = Composition.Builder(sequences)
      .setEffects(Effects(emptyList(), effects))
      .setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL)
    if (plan != null) builder.setVideoCompositorSettings(AtlasCompositorSettings(plan))
    val composition = builder.build()
    return BuiltComposition(composition, width, height, p.durationMs, multiVideo = plan != null)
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
    assets: EngineAssets,
  ): EditedMediaItem {
    val video: List<Effect> =
      listOf(ClipEffect(ClipSpec(width, height, c, c.filter, lutLoader = lut, lite = lite, assets = assets)))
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
    // Phát ngược: dùng file đã nướng sẵn (cache), phát trọn file, không cắt thêm.
    val reversed = if (c.reverse && c.trimOutMs > c.trimInMs) {
      Reverser.ensure(context, c.uri, c.trimInMs, c.trimOutMs)
    } else {
      null
    }
    val srcUri = if (reversed != null) Uri.fromFile(reversed).toString() else c.uri
    val item = if (reversed != null) {
      MediaItem.Builder().setUri(Uri.fromFile(reversed)).build()
    } else {
      val clipping = MediaItem.ClippingConfiguration.Builder()
        .setStartPositionMs(c.trimInMs)
        .apply { if (c.trimOutMs > c.trimInMs) setEndPositionMs(c.trimOutMs) }
        .build()
      MediaItem.Builder().setUri(UriIO.parse(c.uri)).setClippingConfiguration(clipping).build()
    }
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
    // C10 chống rung: đo quỹ đạo của đúng đoạn đang phát (file đảo thì cả file), dịch bù trước các hiệu ứng của clip.
    val stab = if (c.stabilize > 0 && c.speedSteps.isEmpty()) {
      val (sIn, sOut) = if (reversed != null) 0L to (c.trimOutMs - c.trimInMs) else c.trimInMs to c.trimOutMs
      Stabilizer.track(context, srcUri, sIn, sOut)?.takeIf { !it.isEmpty }
        ?.let { Stabilizer.effect(it, c.stabilize, c.startMs, c.durationMs, c.speed) }
    } else {
      null
    }
    val b = EditedMediaItem.Builder(item)
      .setRemoveAudio(c.volume <= 0f)
      .setEffects(Effects(audio, smoothSlow(c, p, preview) + (if (stab != null) listOf<Effect>(stab) else emptyList()) + video))
    withDuration(context, b, srcUri)
    if (c.speedSteps.isNotEmpty()) {
      val srcUs = max(1L, (c.trimOutMs - c.trimInMs) * 1000)
      b.setSpeed(SpeedParameters(StepSpeed(c.speedSteps, srcUs), c.keepPitch))
    } else if (c.speed != 1f) {
      b.setSpeed(SpeedParameters(ConstantSpeed(c.speed), c.keepPitch))
    }
    return b.build()
  }

  /**
   * Quay chậm mượt: chèn khung hoà trộn khi đoạn có chỗ chạy dưới 1x (tốc độ đều hoặc đường cong). Chỉ khi xuất: khung
   * chèn nào cũng đi qua cả lượt vẽ của clip (hiệu ứng, chuyển cảnh), xem trước mà chèn thì GPU làm gấp đôi, gấp bốn
   * (máy ảo e2e 21 treo luồng giao diện vì vậy). Xem trước vẫn chạy chậm đúng tốc độ, chỉ ít khung hơn.
   */
  private fun smoothSlow(c: EClip, p: EProject, preview: Boolean): List<Effect> {
    if (!c.smoothSlow || preview) return emptyList()
    val slow = if (c.speedSteps.isNotEmpty()) c.speedSteps.any { it < 0.99f } else c.speed < 0.99f
    return if (slow) listOf(FrameBlendEffect(p.fps)) else emptyList()
  }

  // -------------------------------------------------------------------------------------------
  // Đợt 3: một rãnh lớp video chồng. Phủ kín 0..durationMs để bộ ghép luôn có khung của rãnh: chỗ không có lớp là ảnh đệm
  // (bộ ghép đặt độ trong 0). Lớp dài hơn đoạn nguồn thì đứng ở khung cuối (ảnh chụp khung cuối, FreezeFrames).

  private fun layerSequence(
    context: Context,
    p: EProject,
    tiles: List<LayerTile>,
    preview: Boolean,
    lite: Boolean,
    lut: (String) -> Bitmap?,
    assets: EngineAssets,
  ): EditedMediaItemSequence {
    val withAudio = tiles.any { !it.layer.isImage && it.layer.volume > 0f }
    val types = if (withAudio) setOf(C.TRACK_TYPE_AUDIO, C.TRACK_TYPE_VIDEO) else setOf(C.TRACK_TYPE_VIDEO)
    val seq = EditedMediaItemSequence.Builder(types)
    var cursor = 0L
    for (tile in tiles) {
      val l = tile.layer
      val start = max(l.startMs, cursor)
      val end = min(l.endMs, p.durationMs)
      if (end - start < MIN_LAYER_MS) continue
      if (start > cursor) seq.addItem(filler(context, p, start - cursor))
      for (item in layerItems(context, p, tile, start, end, withAudio, preview, lite, lut, assets)) seq.addItem(item)
      cursor = end
    }
    if (p.durationMs > cursor) seq.addItem(filler(context, p, p.durationMs - cursor))
    return seq.build()
  }

  private fun layerItems(
    context: Context,
    p: EProject,
    tile: LayerTile,
    start: Long,
    end: Long,
    withAudio: Boolean,
    preview: Boolean,
    lite: Boolean,
    lut: (String) -> Bitmap?,
    assets: EngineAssets,
  ): List<EditedMediaItem> {
    val l = tile.layer
    val dur = end - start
    if (!UriIO.exists(context, l.uri)) throw java.io.FileNotFoundException(l.uri)
    val maxPx = (max(tile.w, tile.h) * if (preview) 1.25f else 1.5f).roundToInt().coerceIn(256, MAX_IMAGE_PX)
    if (l.isImage) {
      val clip = layerClip(l, true, start, dur, 0L, 1f)
      return listOf(imageItem(context, p, l.uri, maxPx, dur, layerEffect(tile, clip, 0L, lut, lite, assets)))
    }
    // Đoạn nguồn: từ trimIn (cộng phần bị cắt đầu nếu rãnh trước chồng lên), dài đủ lớp hoặc tới trimOut/hết file.
    val speed = l.speed
    val trimIn = l.trimInMs + ((start - l.startMs) * speed).toLong()
    var trimOut = if (l.trimOutMs > trimIn) l.trimOutMs else Long.MAX_VALUE
    if (tile.sourceMs > 0) trimOut = min(trimOut, tile.sourceMs)
    val playSrc = max(0L, min((dur * speed).toLong(), trimOut - trimIn))
    var playMs = (playSrc / speed).toLong()
    if (playMs < MIN_LAYER_MS) playMs = 0L
    val out = ArrayList<EditedMediaItem>(2)
    if (playMs > 0) {
      val clip = layerClip(l, false, start, playMs, trimIn, speed)
      val clipping = MediaItem.ClippingConfiguration.Builder()
        .setStartPositionMs(trimIn)
        .setEndPositionMs(trimIn + playSrc)
        .build()
      val item = MediaItem.Builder().setUri(UriIO.parse(l.uri)).setClippingConfiguration(clipping).build()
      val audio = ArrayList<AudioProcessor>()
      val keepAudio = withAudio && l.volume > 0f
      if (keepAudio && GainFadeProcessor.needed(l.volume, 0, 0, p.fadeInMs, p.fadeOutMs)) {
        audio.add(GainFadeProcessor(l.volume, 0, 0, playMs, start, p.fadeInMs, p.fadeOutMs, p.durationMs))
      }
      val b = EditedMediaItem.Builder(item)
        .setRemoveAudio(!keepAudio)
        .setEffects(Effects(audio, listOf(layerEffect(tile, clip, 0L, lut, lite, assets))))
      withDuration(context, b, l.uri)
      if (speed != 1f) b.setSpeed(SpeedParameters(ConstantSpeed(speed), true))
      out.add(b.build())
    }
    val rest = dur - playMs
    if (rest > 0) {
      // Hết đoạn nguồn: đứng hình ở khung cuối đã phát.
      val lastMs = max(trimIn, trimIn + playSrc - FREEZE_BACK_MS)
      val frame = FreezeFrames.at(context, l.uri, lastMs, maxPx)
      if (frame == null) {
        out.add(filler(context, p, rest))
      } else {
        val clip = layerClip(l, true, start + playMs, rest, lastMs, 1f)
        out.add(
          imageItem(context, p, frame.absolutePath, maxPx, rest, layerEffect(tile, clip, playMs, lut, lite, assets)),
        )
      }
    }
    return out
  }

  /** Clip ảo của lớp video để dùng lại lượt GPU của clip (ClipEffect ở chế độ ô ảnh ghép). */
  private fun layerClip(l: EVideoLayer, image: Boolean, start: Long, dur: Long, trimIn: Long, speed: Float) = EClip(
    id = l.id,
    isImage = image,
    uri = l.uri,
    startMs = start,
    durationMs = max(1L, dur),
    cover = true,
    keyframes = listOf(EKeyframe(0, 1f, 0f, 0f, 0f, "linear")),
    filter = l.filter,
    transitionIn = null,
    transitionOut = null,
    background = EBackground(false, Color.BLACK, 0f),
    trimInMs = trimIn,
    trimOutMs = 0,
    speed = speed,
    keepPitch = true,
    volume = l.volume,
    audioFadeInMs = 0,
    audioFadeOutMs = 0,
    decodeMaxPx = 0,
    flipH = l.flipH,
    flipV = l.flipV,
    effects = l.effects,
    cutout = l.cutout,
    beauty = l.beauty,
    chroma = l.chroma,
  )

  private fun layerEffect(
    tile: LayerTile,
    clip: EClip,
    effectOffsetMs: Long,
    lut: (String) -> Bitmap?,
    lite: Boolean,
    assets: EngineAssets,
  ): Effect = ClipEffect(
    ClipSpec(
      tile.w, tile.h, clip, clip.filter,
      lutLoader = lut, lite = lite, assets = assets, layerTile = true, effectOffsetMs = effectOffsetMs,
    ),
  )

  private fun imageItem(context: Context, p: EProject, uri: String, maxPx: Int, durMs: Long, effect: Effect): EditedMediaItem {
    val file = Images.prepare(context, uri, maxPx)
    val item = MediaItem.Builder()
      .setUri(Uri.fromFile(file))
      .setMimeType(MimeTypes.IMAGE_JPEG)
      .setImageDurationMs(durMs)
      .build()
    return EditedMediaItem.Builder(item)
      .setDurationUs(durMs * 1000)
      .setFrameRate(p.fps)
      .setEffects(Effects(emptyList(), listOf(effect)))
      .build()
  }

  /** Ảnh đệm 16×16 cho chỗ trống của rãnh lớp video. Bộ ghép đặt độ trong 0 nên không thấy. */
  private fun filler(context: Context, p: EProject, durMs: Long): EditedMediaItem {
    val file = File(UriIO.cacheDir(context, "layers"), "blank.jpg")
    if (!file.exists() || file.length() == 0L) {
      val bmp = Bitmap.createBitmap(16, 16, Bitmap.Config.ARGB_8888)
      bmp.eraseColor(Color.BLACK)
      val tmp = File(file.parentFile, "blank.part")
      FileOutputStream(tmp).use { bmp.compress(Bitmap.CompressFormat.JPEG, 80, it) }
      bmp.recycle()
      tmp.renameTo(file)
    }
    val item = MediaItem.Builder()
      .setUri(Uri.fromFile(file))
      .setMimeType(MimeTypes.IMAGE_JPEG)
      .setImageDurationMs(durMs)
      .build()
    return EditedMediaItem.Builder(item)
      .setDurationUs(durMs * 1000)
      .setFrameRate(p.fps)
      .build()
  }

  private fun audioSequence(context: Context, p: EProject, a: EAudio): EditedMediaItemSequence? {
    // Điểm cắt không được vượt độ dài thật của file (Media3 ném IllegalArgumentException ở getClippedDuration). Bản
    // thu giọng hay file nhạc có thể ngắn hơn số JS ghi vài chục ms (bộ thu báo cả độ trễ, AAC có đệm đầu).
    val fileMs = UriIO.durationUs(context, a.uri) / 1000
    val trimOut = if (fileMs > 0) min(a.trimOutMs, fileMs) else a.trimOutMs
    val segment = trimOut - a.trimInMs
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
      // E6: hiệu ứng giọng trước, rồi mới âm lượng và mờ âm.
      procs.addAll(VoiceFxProcessor.processorsFor(a.voiceFx))
      if (GainFadeProcessor.needed(a.volume, fadeIn, fadeOut, p.fadeInMs, p.fadeOutMs)) {
        procs.add(
          GainFadeProcessor(a.volume, fadeIn, fadeOut, take, a.startMs + placed, p.fadeInMs, p.fadeOutMs, p.durationMs),
        )
      }
      seq.addItem(
        EditedMediaItem.Builder(item)
          .setRemoveVideo(true)
          .setEffects(Effects(procs, emptyList()))
          .also { withDuration(context, it, a.uri) }
          .build(),
      )
      placed += take
      loops++
      if (!a.loop) break
    }
    if (placed <= 0L) return null
    // Rãnh âm thanh ngắn hơn video (giọng thu, hiệu ứng âm thanh) thì đệm lặng tới hết video: thiếu đoạn đệm thì
    // CompositionPlayer đứng hình đúng lúc rãnh hết (lượt e2e 53270234081 đứng ở 1462 ms, đúng độ dài bản thu) và
    // Transformer không báo tiến độ.
    val end = a.startMs + placed
    if (end < p.durationMs) seq.addGap((p.durationMs - end) * 1000)
    return seq.build()
  }

  /** Khai độ dài cả file cho Media3 (CompositionPlayer bắt buộc; Transformer cũng dùng để báo tiến độ chính xác). */
  private fun withDuration(context: Context, b: EditedMediaItem.Builder, uri: String) {
    val us = UriIO.durationUs(context, uri)
    if (us > 0) b.setDurationUs(us)
  }

  /** Cạnh ngắn của khung xem trước: nhẹ hơn khung xuất nhiều mà trên màn điện thoại vẫn nét. */
  fun previewShortSide(lowEnd: Boolean) = if (lowEnd) 540 else 720

  /**
   * Cạnh ngắn nhỏ nhất khi dựng xem trước theo cỡ khung trên màn. Chỉ màn rất nhỏ mới chạm mức này (điện thoại thường
   * ra 600 px trở lên). 240 thay vì 360: máy ảo 320 px của e2e vẫn ANR khi GPU phần mềm vừa dựng khung xem trước vừa vẽ
   * giao diện (lượt 53270234081 còn 6 lần, từ 9).
   */
  const val PREVIEW_MIN_SHORT = 240

  /**
   * Cạnh ngắn để dựng xem trước theo ô xem trước trên màn (boxW × boxH px): gấp 1,5 lần cạnh ngắn của hình hiện ra
   * cho nét, trong [PREVIEW_MIN_SHORT, cap]. Chưa biết cỡ ô thì dùng cap.
   * Ô xem trước trên điện thoại màn 720p chỉ khoảng 340 px: dựng 540p là vẽ gấp ~2,5 lần số điểm ảnh cần, mọi hiệu ứng
   * GPU chạy trên số điểm ảnh đó (máy yếu giật, máy ảo GPU phần mềm làm luồng vẽ chờ quá 5 giây rồi ANR, lượt 288474e).
   */
  fun previewShortFor(aspect: String, boxW: Int, boxH: Int, cap: Int): Int {
    if (boxW <= 0 || boxH <= 0) return cap
    val parts = aspect.split(":")
    val aw = parts.getOrNull(0)?.toIntOrNull()?.takeIf { it > 0 } ?: 9
    val ah = parts.getOrNull(1)?.toIntOrNull()?.takeIf { it > 0 } ?: 16
    val scale = min(boxW.toFloat() / aw, boxH.toFloat() / ah)
    val shown = min(aw, ah) * scale
    return (shown * 1.5f).roundToInt().coerceIn(min(PREVIEW_MIN_SHORT, cap), cap)
  }
}

/**
 * B9 đường cong tốc độ dạng bậc thang. Media3 tính thời điểm của SpeedProvider từ đầu đoạn đã cắt (0..srcUs), giống
 * SpeedProviderUtil.getDurationAfterSpeedProviderApplied, nên chia đều [0, srcUs] thành steps.size bậc.
 */
private class StepSpeed(private val steps: FloatArray, private val srcUs: Long) : SpeedProvider {
  private val stepUs = max(1L, srcUs / steps.size)

  private fun index(timeUs: Long): Int = (max(0L, timeUs) / stepUs).toInt().coerceIn(0, steps.size - 1)

  override fun getSpeed(timeUs: Long): Float = steps[index(timeUs)]

  override fun getNextSpeedChangeTimeUs(timeUs: Long): Long {
    val i = index(timeUs)
    return if (i >= steps.size - 1) C.TIME_UNSET else (i + 1) * stepUs
  }
}

private class ConstantSpeed(private val speed: Float) : SpeedProvider {
  override fun getSpeed(timeUs: Long): Float = speed
  override fun getNextSpeedChangeTimeUs(timeUs: Long): Long = C.TIME_UNSET
}
