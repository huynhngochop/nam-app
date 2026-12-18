package vn.namapp.editvideo.engine

import android.graphics.Color
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt

/**
 * Dự án đã chuẩn hoá (resolveForEngine trong src/engine/timeline.ts). JS điền sẵn mặc định và
 * tính sẵn thời điểm, nên ở đây chỉ đọc, không tự suy luận lại quy tắc.
 */
class EProject(
  val aspect: String,
  val background: EBackground,
  val fps: Int,
  val durationMs: Long,
  val fadeInMs: Long,
  val fadeOutMs: Long,
  val filter: EFilter?,
  val main: List<EClip>,
  val overlays: List<EOverlay>,
  val audio: List<EAudio>,
  /** Rãnh hiệu ứng (đợt 2), đã xếp theo startMs. */
  val effects: List<ETimedEffect> = emptyList(),
) {
  fun withFps(f: Int) =
    if (f == fps) this else EProject(aspect, background, f, durationMs, fadeInMs, fadeOutMs, filter, main, overlays, audio, effects)
}

class EBackground(val blur: Boolean, val color: Int, val amount: Float)

class EColorAdjust(
  val brightness: Float,
  val contrast: Float,
  val saturation: Float,
  val temperature: Float,
  val tint: Float,
  val hue: Float,
  val vignette: Float,
) {
  val isIdentity: Boolean
    get() = brightness == 0f && contrast == 0f && saturation == 0f && temperature == 0f && tint == 0f && hue == 0f
}

class EFilter(val adjust: EColorAdjust, val lut: String?, val intensity: Float) {
  /** Không có gì để làm thì bỏ hẳn lượt vẽ. */
  val isNoOp: Boolean
    get() = adjust.isIdentity && adjust.vignette == 0f && (lut == null || intensity <= 0f)
}

class EKeyframe(val atMs: Long, val scale: Float, val x: Float, val y: Float, val rotation: Float, val easing: String)

class ETransition(val type: String, val durationMs: Long)

/** Hiệu ứng hình (đợt 2). code: mã số trong shader (effectCode), luôn > 0 vì mã lạ đã bị bỏ khi đọc. */
class EEffect(val type: String, val code: Float, val intensity: Float, val speed: Float)

/** Hiệu ứng trên rãnh hiệu ứng của dự án, theo thời gian dự án. */
class ETimedEffect(val effect: EEffect, val startMs: Long, val endMs: Long)

/** Hoạt ảnh vào/ra của clip lớp chính. durationMs đã bị JS giới hạn ở nửa clip. */
class EClipAnim(val type: String, val durationMs: Long)

class EClip(
  val id: String,
  val isImage: Boolean,
  val uri: String,
  val startMs: Long,
  val durationMs: Long,
  val cover: Boolean,
  val keyframes: List<EKeyframe>,
  val filter: EFilter?,
  val transitionIn: ETransition?,
  val transitionOut: ETransition?,
  val background: EBackground,
  val trimInMs: Long,
  val trimOutMs: Long,
  val speed: Float,
  val keepPitch: Boolean,
  val volume: Float,
  val audioFadeInMs: Long,
  val audioFadeOutMs: Long,
  val decodeMaxPx: Int,
  val flipH: Boolean = false,
  val flipV: Boolean = false,
  /** Tối đa 3, theo thứ tự áp. */
  val effects: List<EEffect> = emptyList(),
  val animIn: EClipAnim? = null,
  val animOut: EClipAnim? = null,
) {
  val isStatic: Boolean
    get() = keyframes.size <= 1
}

class EAnimation(val type: String, val durationMs: Long)

class ETextStyle(
  val fontUri: String?,
  val size: Float,
  val color: Int,
  val bold: Boolean,
  val italic: Boolean,
  val align: String,
  val letterSpacing: Float,
  val lineHeight: Float,
  val strokeColor: Int,
  val strokeWidth: Float,
  val shadowColor: Int,
  val shadowBlur: Float,
  val shadowDx: Float,
  val shadowDy: Float,
  val hasShadow: Boolean,
  val boxColor: Int,
  val boxPadding: Float,
  val boxRadius: Float,
  val hasBox: Boolean,
  val maxWidth: Float,
)

class EOverlay(
  val id: String,
  val isText: Boolean,
  val startMs: Long,
  val endMs: Long,
  val x: Float,
  val y: Float,
  val scale: Float,
  val rotation: Float,
  val opacity: Float,
  val animIn: EAnimation,
  val animOut: EAnimation,
  val text: String,
  val style: ETextStyle?,
  val uri: String,
  val width: Float,
  /** Chuyển động theo keyframe (đợt 2), atMs tính từ startMs của lớp. Rỗng = đứng yên. */
  val keyframes: List<EKeyframe> = emptyList(),
)

class EAudio(
  val id: String,
  val uri: String,
  val startMs: Long,
  val trimInMs: Long,
  val trimOutMs: Long,
  val durationMs: Long,
  val volume: Float,
  val fadeInMs: Long,
  val fadeOutMs: Long,
  val loop: Boolean,
)

class InvalidProjectException(message: String) : Exception(message)

object ProjectParser {
  fun parse(json: String): EProject {
    val o = try {
      JSONObject(json)
    } catch (e: Exception) {
      throw InvalidProjectException("JSON hỏng: ${e.message}")
    }
    val schema = o.optInt("schemaVersion", 0)
    if (schema != SCHEMA_VERSION) throw InvalidProjectException("schemaVersion $schema, engine cần $SCHEMA_VERSION")
    val main = o.optJSONArray("main").objects().map(::clip)
    if (main.isEmpty()) throw InvalidProjectException("Chưa có clip nào")
    return EProject(
      aspect = o.optString("aspect", "9:16"),
      background = background(o.optJSONObject("background")),
      fps = o.optInt("fps", 30).coerceIn(1, 60),
      durationMs = o.optLong("durationMs", 0),
      fadeInMs = o.optLong("fadeInMs", 0),
      fadeOutMs = o.optLong("fadeOutMs", 0),
      filter = o.optJSONObject("filter")?.let(::filter),
      main = main,
      overlays = o.optJSONArray("overlays").objects().map(::overlay),
      audio = o.optJSONArray("audio").objects().map(::audio),
      effects = o.optJSONArray("effects").objects().mapNotNull(::timedEffect).sortedBy { it.startMs },
    )
  }

  private fun effect(e: JSONObject): EEffect? {
    val type = e.optString("type", "")
    val code = effectCode(type)
    if (code <= 0f) return null
    return EEffect(
      type,
      code,
      e.optDouble("intensity", 0.6).toFloat().coerceIn(0f, 1f),
      e.optDouble("speed", 1.0).toFloat().coerceIn(0.25f, 4f),
    )
  }

  private fun timedEffect(e: JSONObject): ETimedEffect? {
    val fx = effect(e) ?: return null
    val start = max(0L, e.optLong("startMs", 0))
    val end = e.optLong("endMs", 0)
    return if (end > start) ETimedEffect(fx, start, end) else null
  }

  private fun clipAnim(a: JSONObject?): EClipAnim? {
    if (a == null) return null
    val type = a.optString("type", "none")
    val d = a.optLong("durationMs", 0)
    return if (type == "none" || d <= 0) null else EClipAnim(type, d)
  }

  private fun keyframes(arr: JSONArray?): List<EKeyframe> = arr.objects().map {
    EKeyframe(
      it.optLong("atMs", 0),
      it.optDouble("scale", 1.0).toFloat(),
      it.optDouble("x", 0.0).toFloat(),
      it.optDouble("y", 0.0).toFloat(),
      it.optDouble("rotation", 0.0).toFloat(),
      it.optString("easing", "ease-in-out"),
    )
  }.sortedBy { it.atMs }

  private fun clip(c: JSONObject): EClip {
    val image = c.optString("type") == "image"
    val kfs = keyframes(c.optJSONArray("keyframes"))
    return EClip(
      id = c.optString("id"),
      isImage = image,
      uri = c.optString("uri"),
      startMs = c.optLong("startMs", 0),
      durationMs = max(1L, c.optLong("durationMs", 1)),
      cover = c.optString("fit", "cover") != "contain",
      keyframes = kfs.ifEmpty { listOf(EKeyframe(0, 1f, 0f, 0f, 0f, "linear")) },
      filter = c.optJSONObject("filter")?.let(::filter),
      transitionIn = c.optJSONObject("transitionIn")?.let(::transition),
      transitionOut = c.optJSONObject("transitionOut")?.let(::transition),
      background = background(c.optJSONObject("background")),
      trimInMs = max(0L, c.optLong("trimInMs", 0)),
      trimOutMs = c.optLong("trimOutMs", 0),
      speed = c.optDouble("speed", 1.0).toFloat().coerceIn(0.25f, 4f),
      keepPitch = c.optBoolean("keepPitch", true),
      volume = c.optDouble("volume", if (image) 0.0 else 1.0).toFloat().coerceIn(0f, 2f),
      audioFadeInMs = c.optLong("audioFadeInMs", 0),
      audioFadeOutMs = c.optLong("audioFadeOutMs", 0),
      decodeMaxPx = c.optInt("decodeMaxPx", 0),
      flipH = c.optBoolean("flipH", false),
      flipV = c.optBoolean("flipV", false),
      effects = c.optJSONArray("effects").objects().mapNotNull(::effect).take(MAX_CLIP_EFFECTS),
      animIn = clipAnim(c.optJSONObject("animationIn")),
      animOut = clipAnim(c.optJSONObject("animationOut")),
    )
  }

  private fun transition(t: JSONObject): ETransition? {
    val type = t.optString("type", "none")
    val d = t.optLong("durationMs", 0)
    return if (type == "none" || d <= 0) null else ETransition(type, d)
  }

  private fun background(b: JSONObject?): EBackground {
    if (b == null) return EBackground(false, Color.BLACK, 0f)
    return if (b.optString("type") == "blur") {
      EBackground(true, Color.BLACK, b.optDouble("amount", 0.5).toFloat().coerceIn(0f, 1f))
    } else {
      EBackground(false, parseColor(b.optString("color", "#000000"), Color.BLACK), 0f)
    }
  }

  private fun filter(f: JSONObject): EFilter {
    val a = f.optJSONObject("adjust") ?: JSONObject()
    fun v(k: String) = a.optDouble(k, 0.0).toFloat()
    val lut = f.optString("lut", "").ifBlank { null }
    return EFilter(
      EColorAdjust(v("brightness"), v("contrast"), v("saturation"), v("temperature"), v("tint"), v("hue"), v("vignette")),
      lut,
      f.optDouble("intensity", 1.0).toFloat().coerceIn(0f, 1f),
    )
  }

  private fun overlay(o: JSONObject): EOverlay {
    val pos = o.optJSONObject("position")
    val text = o.optString("type") == "text"
    return EOverlay(
      id = o.optString("id"),
      isText = text,
      startMs = o.optLong("startMs", 0),
      endMs = o.optLong("endMs", 0),
      x = pos?.optDouble("x", 0.5)?.toFloat() ?: 0.5f,
      y = pos?.optDouble("y", 0.5)?.toFloat() ?: 0.5f,
      scale = o.optDouble("scale", 1.0).toFloat(),
      rotation = o.optDouble("rotation", 0.0).toFloat(),
      opacity = o.optDouble("opacity", 1.0).toFloat().coerceIn(0f, 1f),
      animIn = animation(o.optJSONObject("animationIn")),
      animOut = animation(o.optJSONObject("animationOut")),
      text = o.optString("text", ""),
      style = if (text) style(o.optJSONObject("style") ?: JSONObject()) else null,
      uri = o.optString("uri", ""),
      width = o.optDouble("width", 0.3).toFloat(),
      keyframes = keyframes(o.optJSONArray("keyframes")),
    )
  }

  private fun animation(a: JSONObject?): EAnimation =
    EAnimation(a?.optString("type", "none") ?: "none", a?.optLong("durationMs", 400) ?: 400)

  private fun style(s: JSONObject): ETextStyle {
    val stroke = s.optJSONObject("stroke")
    val shadow = s.optJSONObject("shadow")
    val box = s.optJSONObject("box")
    return ETextStyle(
      fontUri = s.optString("fontUri", "").ifBlank { null },
      size = s.optDouble("size", 0.06).toFloat().coerceIn(0.005f, 1f),
      color = parseColor(s.optString("color", "#FFFFFF"), Color.WHITE),
      bold = s.optBoolean("bold", false),
      italic = s.optBoolean("italic", false),
      align = s.optString("align", "center"),
      letterSpacing = s.optDouble("letterSpacing", 0.0).toFloat(),
      lineHeight = s.optDouble("lineHeight", 1.15).toFloat().coerceIn(0.5f, 4f),
      strokeColor = parseColor(stroke?.optString("color", "#000000") ?: "#000000", Color.BLACK),
      strokeWidth = stroke?.optDouble("width", 0.0)?.toFloat() ?: 0f,
      shadowColor = parseColor(shadow?.optString("color", "#000000") ?: "#000000", Color.BLACK),
      shadowBlur = shadow?.optDouble("blur", 0.1)?.toFloat() ?: 0f,
      shadowDx = shadow?.optDouble("dx", 0.0)?.toFloat() ?: 0f,
      shadowDy = shadow?.optDouble("dy", 0.05)?.toFloat() ?: 0f,
      hasShadow = shadow != null,
      boxColor = parseColor(box?.optString("color", "#00000080") ?: "#00000080", 0x80000000.toInt()),
      boxPadding = box?.optDouble("padding", 0.3)?.toFloat() ?: 0f,
      boxRadius = box?.optDouble("radius", 0.2)?.toFloat() ?: 0f,
      hasBox = box != null,
      maxWidth = s.optDouble("maxWidth", 0.9).toFloat().coerceIn(0.05f, 1f),
    )
  }

  private fun audio(a: JSONObject): EAudio = EAudio(
    id = a.optString("id"),
    uri = a.optString("uri"),
    startMs = max(0L, a.optLong("startMs", 0)),
    trimInMs = max(0L, a.optLong("trimInMs", 0)),
    trimOutMs = a.optLong("trimOutMs", 0),
    durationMs = max(1L, a.optLong("durationMs", 1)),
    volume = a.optDouble("volume", 1.0).toFloat().coerceIn(0f, 2f),
    fadeInMs = a.optLong("fadeInMs", 0),
    fadeOutMs = a.optLong("fadeOutMs", 0),
    loop = a.optBoolean("loop", false),
  )

  private fun JSONArray?.objects(): List<JSONObject> {
    if (this == null) return emptyList()
    return (0 until length()).mapNotNull { optJSONObject(it) }
  }

  const val SCHEMA_VERSION = 1
  const val MAX_CLIP_EFFECTS = 3
}

/** '#RGB', '#RRGGBB' hoặc '#RRGGBBAA' (thứ tự CSS, alpha ở cuối). */
fun parseColor(s: String, fallback: Int): Int {
  val h = s.trim().removePrefix("#")
  return try {
    when (h.length) {
      3 -> Color.rgb(
        (h[0].toString().repeat(2)).toInt(16),
        (h[1].toString().repeat(2)).toInt(16),
        (h[2].toString().repeat(2)).toInt(16),
      )
      6 -> (0xFF000000 or h.toLong(16)).toInt()
      8 -> {
        val rgb = h.substring(0, 6).toLong(16)
        val a = h.substring(6, 8).toLong(16)
        ((a shl 24) or rgb).toInt()
      }
      else -> fallback
    }
  } catch (_: NumberFormatException) {
    fallback
  }
}

/** Kích thước khung theo tỉ lệ và cạnh ngắn, luôn chẵn (giống canvasSize trong timeline.ts). */
fun canvasSize(aspect: String, shortSide: Int): Pair<Int, Int> {
  val parts = aspect.split(":")
  val aw = parts.getOrNull(0)?.toIntOrNull() ?: 9
  val ah = parts.getOrNull(1)?.toIntOrNull() ?: 16
  fun even(v: Double) = max(2, (v / 2).roundToInt() * 2)
  return if (aw <= ah) {
    Pair(even(shortSide.toDouble()), even(shortSide.toDouble() * ah / aw))
  } else {
    Pair(even(shortSide.toDouble() * aw / ah), even(shortSide.toDouble()))
  }
}

/** Giống ease() trong timeline.ts. */
fun ease(t: Float, e: String): Float {
  val x = t.coerceIn(0f, 1f)
  return when (e) {
    "linear" -> x
    "ease-in" -> x * x
    "ease-out" -> 1 - (1 - x) * (1 - x)
    else -> if (x < 0.5f) 2 * x * x else 1 - (-2 * x + 2).pow(2) / 2
  }
}

/** Kết quả nội suy: scale, x, y, rotation. Giống evalKeyframes() trong timeline.ts. */
fun evalKeyframes(ks: List<EKeyframe>, tMs: Float, out: FloatArray) {
  fun put(k: EKeyframe) {
    out[0] = k.scale; out[1] = k.x; out[2] = k.y; out[3] = k.rotation
  }
  if (ks.isEmpty()) {
    out[0] = 1f; out[1] = 0f; out[2] = 0f; out[3] = 0f
    return
  }
  if (tMs <= ks[0].atMs) return put(ks[0])
  val last = ks[ks.size - 1]
  if (tMs >= last.atMs) return put(last)
  for (i in 0 until ks.size - 1) {
    val a = ks[i]
    val b = ks[i + 1]
    if (tMs >= a.atMs && tMs <= b.atMs) {
      val span = (b.atMs - a.atMs).toFloat()
      val p = if (span <= 0f) 1f else ease((tMs - a.atMs) / span, a.easing)
      out[0] = a.scale + (b.scale - a.scale) * p
      out[1] = a.x + (b.x - a.x) * p
      out[2] = a.y + (b.y - a.y) * p
      out[3] = a.rotation + (b.rotation - a.rotation) * p
      return
    }
  }
  put(last)
}

internal fun minOf3(a: Float, b: Float, c: Float) = min(a, min(b, c))
