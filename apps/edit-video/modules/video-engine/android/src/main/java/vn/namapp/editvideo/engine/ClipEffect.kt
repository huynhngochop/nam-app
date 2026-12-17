package vn.namapp.editvideo.engine

import android.content.Context
import android.graphics.Bitmap
import android.opengl.GLES20
import androidx.annotation.OptIn
import androidx.media3.common.VideoFrameProcessingException
import androidx.media3.common.util.GlProgram
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BaseGlShaderProgram
import androidx.media3.effect.GlEffect
import androidx.media3.effect.GlShaderProgram
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * Mọi thứ của một clip gói vào MỘT lượt vẽ GPU: đặt clip vào khung (cover/contain), chuyển động
 * pan/zoom/xoay theo keyframe, nền màu hoặc nền mờ, chỉnh màu + LUT, tối góc, chuyển cảnh vào/ra.
 * Gộp như vậy rẻ hơn nhiều so với xâu 5–6 hiệu ứng có sẵn của Media3 (mỗi cái một lượt đọc/ghi
 * cả khung hình), quan trọng trên máy yếu.
 *
 * Bản dùng chung (clip = null) chỉ chỉnh màu toàn video và mờ dần đầu/cuối, giữ nguyên kích thước.
 */
@OptIn(UnstableApi::class)
class ClipEffect(val spec: ClipSpec) : GlEffect {
  override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram =
    try {
      ClipShaderProgram(spec)
    } catch (e: GlUtil.GlException) {
      throw VideoFrameProcessingException(e)
    }
}

class ClipSpec(
  /** Kích thước khung ra (px). 0 cho bản dùng chung (giữ kích thước vào). */
  val canvasW: Int,
  val canvasH: Int,
  val clip: EClip?,
  val filter: EFilter?,
  /** Chỉ cho bản dùng chung: mờ từ đen ở đầu và về đen ở cuối video. */
  val fadeInMs: Long = 0,
  val fadeOutMs: Long = 0,
  val totalMs: Long = 0,
  /** Đổi file LUT (uri) thành Bitmap; trả null nếu không đọc được. */
  val lutLoader: (String) -> Bitmap? = { null },
)

@OptIn(UnstableApi::class)
private class ClipShaderProgram(private val spec: ClipSpec) :
  BaseGlShaderProgram(/* useHighPrecisionColorComponents= */ false, /* texturePoolCapacity= */ 1) {

  private val program = GlProgram(VERTEX, FRAGMENT)
  private var lutTex = -1
  private var lutSize = 0f
  private var outW = 0
  private var outH = 0
  private val disp = FloatArray(2)
  private val coverDisp = FloatArray(2)
  private val xf = FloatArray(4)
  private val kf = FloatArray(4)
  private val colorMat = FloatArray(9)
  private val colorOff = FloatArray(3)
  private val clip = spec.clip
  private val startUs = (clip?.startMs ?: 0L) * 1000
  private val durUs = (clip?.durationMs ?: spec.totalMs) * 1000

  init {
    program.setBufferAttribute(
      "aFramePosition",
      GlUtil.getNormalizedCoordinateBounds(),
      GlUtil.HOMOGENEOUS_COORDINATE_VECTOR_SIZE,
    )
    val f = spec.filter
    if (f != null) {
      ColorMath.matrix(f.adjust, colorMat, colorOff)
      val lut = f.lut?.let { spec.lutLoader(it) }
      if (lut != null && f.intensity > 0f) {
        lutSize = lut.height.toFloat()
        lutTex = GlUtil.createTexture(lut)
        lut.recycle()
      }
    } else {
      ColorMath.identity(colorMat, colorOff)
    }
  }

  override fun configure(inputWidth: Int, inputHeight: Int): Size {
    if (clip == null || spec.canvasW <= 0) {
      outW = inputWidth
      outH = inputHeight
      return Size(inputWidth, inputHeight)
    }
    outW = spec.canvasW
    outH = spec.canvasH
    val srcAspect = inputWidth.toFloat() / max(1, inputHeight)
    val canvasAspect = outW.toFloat() / outH
    val r = srcAspect / canvasAspect
    if (clip.cover) {
      disp[0] = max(1f, r); disp[1] = max(1f, 1f / r)
    } else {
      disp[0] = min(1f, r); disp[1] = min(1f, 1f / r)
    }
    coverDisp[0] = max(1f, r); coverDisp[1] = max(1f, 1f / r)
    return Size(outW, outH)
  }

  override fun drawFrame(inputTexId: Int, presentationTimeUs: Long) {
    try {
      program.use()
      program.setSamplerTexIdUniform("uTexSampler", inputTexId, 0)
      program.setSamplerTexIdUniform("uLut", if (lutTex >= 0) lutTex else inputTexId, 1)
      set("uCanvas", outW.toFloat(), outH.toFloat())
      val f = spec.filter
      set("uColorMat", *colorMat)
      set("uColorOff", *colorOff)
      set("uColorOn", if (f != null && !f.adjust.isIdentity) 1f else 0f)
      set("uLutInfo", if (lutTex >= 0) lutSize else 0f, f?.intensity ?: 0f)
      set("uVignette", f?.adjust?.vignette ?: 0f)

      val c = clip
      if (c == null || spec.canvasW <= 0) {
        set("uPassThrough", 1f)
        set("uDisp", 1f, 1f)
        set("uCoverDisp", 1f, 1f)
        set("uXform", 1f, 0f, 0f, 0f)
        set("uBg", 0f, 0f, 0f, 0f)
        set("uBlur", 0f)
        set("uTr", 0f, 1f, 1f, 0f)
        set("uFade", globalFade(presentationTimeUs))
      } else {
        val relUs = relativeUs(presentationTimeUs)
        val relMs = relUs / 1000f
        evalKeyframes(c.keyframes, relMs, kf)
        set("uPassThrough", 0f)
        set("uDisp", disp[0], disp[1])
        set("uCoverDisp", coverDisp[0], coverDisp[1])
        xf[0] = max(0.01f, kf[0]); xf[1] = kf[1]; xf[2] = kf[2]; xf[3] = (kf[3] * PI / 180.0).toFloat()
        set("uXform", *xf)
        val bg = c.background
        set(
          "uBg",
          ((bg.color shr 16) and 0xFF) / 255f,
          ((bg.color shr 8) and 0xFF) / 255f,
          (bg.color and 0xFF) / 255f,
          if (bg.blur) 1f else 0f,
        )
        set("uBlur", 0.01f + 0.06f * bg.amount)
        transitionUniform(c, relMs)
        set("uFade", 1f)
      }
      GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
      GlUtil.checkGlError()
    } catch (e: GlUtil.GlException) {
      throw VideoFrameProcessingException(e, presentationTimeUs)
    }
  }

  /**
   * Media3 cộng sẵn vị trí của clip trong chuỗi vào thời điểm khung hình, nên thường là thời điểm
   * trên timeline. Phòng khi một đường xem trước đưa thời điểm tính từ đầu clip thì cũng nhận.
   */
  private fun relativeUs(pts: Long): Long {
    val r = pts - startUs
    if (r >= -TOLERANCE_US && r <= durUs + TOLERANCE_US) return r.coerceIn(0, durUs)
    if (pts in 0..(durUs + TOLERANCE_US)) return pts.coerceIn(0, durUs)
    return r.coerceIn(0, durUs)
  }

  private fun globalFade(pts: Long): Float {
    val t = pts / 1000f
    var a = 1f
    if (spec.fadeInMs > 0) a = min(a, t / spec.fadeInMs)
    if (spec.fadeOutMs > 0 && spec.totalMs > 0) a = min(a, (spec.totalMs - t) / spec.fadeOutMs)
    return a.coerceIn(0f, 1f)
  }

  private fun transitionUniform(c: EClip, relMs: Float) {
    var type = 0f
    var q = 1f
    var dir = 1f
    val tin = c.transitionIn
    if (tin != null && relMs < tin.durationMs) {
      type = transitionCode(tin.type)
      q = relMs / tin.durationMs
      dir = 1f
    }
    val tout = c.transitionOut
    if (tout != null) {
      val left = c.durationMs - relMs
      if (left < tout.durationMs) {
        val q2 = left / tout.durationMs
        if (q2 < q) {
          type = transitionCode(tout.type)
          q = q2
          dir = -1f
        }
      }
    }
    set("uTr", type, q.coerceIn(0f, 1f), dir, (relMs / 50f).toInt().toFloat())
  }

  private fun set(name: String, vararg v: Float) = program.setFloatsUniformIfPresent(name, v)

  override fun release() {
    super.release()
    try {
      program.delete()
      if (lutTex >= 0) GlUtil.deleteTexture(lutTex)
    } catch (e: GlUtil.GlException) {
      throw VideoFrameProcessingException(e)
    }
  }

  companion object {
    private const val TOLERANCE_US = 100_000L

    private const val VERTEX = """
attribute vec4 aFramePosition;
varying vec2 vTexSamplingCoord;
void main() {
  gl_Position = aFramePosition;
  vTexSamplingCoord = aFramePosition.xy * 0.5 + 0.5;
}
"""

    // p: toạ độ khung 0..1, gốc trên-trái (y đi xuống) cho khớp quy ước của timeline.ts.
    private const val FRAGMENT = """
precision highp float;
uniform sampler2D uTexSampler;
uniform sampler2D uLut;
uniform vec2 uCanvas;
uniform vec2 uDisp;
uniform vec2 uCoverDisp;
uniform vec4 uXform;
uniform float uPassThrough;
uniform vec4 uBg;
uniform float uBlur;
uniform mat3 uColorMat;
uniform vec3 uColorOff;
uniform float uColorOn;
uniform vec2 uLutInfo;
uniform float uVignette;
uniform vec4 uTr;
uniform float uFade;
varying vec2 vTexSamplingCoord;

float aspect() { return uCanvas.x / max(uCanvas.y, 1.0); }

vec3 src(vec2 uv) { return texture2D(uTexSampler, vec2(uv.x, 1.0 - uv.y)).rgb; }

bool inside(vec2 uv) { return uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0; }

vec2 rot(vec2 d, float a) {
  float ar = aspect();
  d.x *= ar;
  float c = cos(a);
  float s = sin(a);
  d = vec2(c * d.x - s * d.y, s * d.x + c * d.y);
  d.x /= ar;
  return d;
}

vec3 background(vec2 p) {
  if (uBg.w < 0.5) return uBg.rgb;
  vec2 uv = vec2(0.5) + (p - vec2(0.5)) / uCoverDisp;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    float r = sqrt((fi + 0.5) / 12.0) * uBlur;
    float a = fi * 2.39996;
    acc += src(clamp(uv + vec2(cos(a), sin(a)) * r, 0.0, 1.0));
  }
  return acc / 12.0 * 0.85;
}

vec3 grade(vec3 c) {
  if (uColorOn > 0.5) c = clamp(uColorMat * c + uColorOff, 0.0, 1.0);
  if (uLutInfo.x > 1.5) {
    float n = uLutInfo.x;
    vec3 s = clamp(c, 0.0, 1.0) * (n - 1.0);
    float b0 = floor(s.b);
    float b1 = min(b0 + 1.0, n - 1.0);
    float y = (s.g + 0.5) / n;
    vec3 l0 = texture2D(uLut, vec2((b0 * n + s.r + 0.5) / (n * n), y)).rgb;
    vec3 l1 = texture2D(uLut, vec2((b1 * n + s.r + 0.5) / (n * n), y)).rgb;
    c = mix(c, mix(l0, l1, s.b - b0), uLutInfo.y);
  }
  return c;
}

vec3 shade(vec2 p) {
  if (uPassThrough > 0.5) return grade(src(p));
  vec2 c = vec2(0.5) + uXform.yz;
  vec2 uv = vec2(0.5) + rot(p - c, -uXform.w) / (uDisp * uXform.x);
  if (inside(uv)) return grade(src(uv));
  return grade(background(p));
}

vec3 shadeOrBlack(vec2 p) { return inside(p) ? shade(p) : vec3(0.0); }

float hash(vec2 v) { return fract(sin(dot(v, vec2(12.9898, 78.233))) * 43758.5453); }

bool isT(float n) { return abs(uTr.x - n) < 0.5; }

float reveal(float u, float e) {
  float s = 0.02;
  float thr = mix(-s, 1.0 + s, e);
  return 1.0 - smoothstep(thr - s, thr + s, u);
}

void main() {
  vec2 p = vec2(vTexSamplingCoord.x, 1.0 - vTexSamplingCoord.y);
  float q = clamp(uTr.y, 0.0, 1.0);
  float e = q * q * (3.0 - 2.0 * q);
  float k = 1.0 - e;
  float dir = uTr.z;
  vec3 col;
  if (uTr.x < 0.5 || q >= 1.0) {
    col = shade(p);
  } else if (isT(1.0) || isT(2.0)) {
    col = shade(p) * e;
  } else if (isT(3.0)) {
    col = mix(vec3(1.0), shade(p), e);
  } else if (isT(4.0)) {
    float f = smoothstep(0.0, 0.6, q);
    col = mix(vec3(1.0), min(shade(p) * (1.0 + k), vec3(1.0)), f);
  } else if (isT(5.0)) {
    col = shade(vec2(0.5) + (p - vec2(0.5)) / (1.0 + 0.6 * k)) * smoothstep(0.0, 0.3, q);
  } else if (isT(6.0)) {
    col = shadeOrBlack(vec2(0.5) + (p - vec2(0.5)) / max(0.3, 1.0 - 0.5 * k)) * smoothstep(0.0, 0.3, q);
  } else if (isT(7.0)) {
    col = shadeOrBlack(p - vec2(dir * k, 0.0));
  } else if (isT(8.0)) {
    col = shadeOrBlack(p + vec2(dir * k, 0.0));
  } else if (isT(9.0)) {
    col = shadeOrBlack(p - vec2(0.0, dir * k));
  } else if (isT(10.0)) {
    col = shadeOrBlack(p + vec2(0.0, dir * k));
  } else if (isT(11.0)) {
    col = shade(p) * reveal(dir > 0.0 ? 1.0 - p.x : p.x, e);
  } else if (isT(12.0)) {
    col = shade(p) * reveal(dir > 0.0 ? p.x : 1.0 - p.x, e);
  } else if (isT(13.0)) {
    col = shade(p) * reveal(dir > 0.0 ? 1.0 - p.y : p.y, e);
  } else if (isT(14.0)) {
    col = shade(p) * reveal(dir > 0.0 ? p.y : 1.0 - p.y, e);
  } else if (isT(15.0)) {
    vec2 ar = vec2(aspect(), 1.0);
    float r = length((p - vec2(0.5)) * ar) / length(ar * 0.5);
    col = shade(p) * reveal(r, e);
  } else if (isT(16.0)) {
    vec3 acc = vec3(0.0);
    float rad = 0.04 * k;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      acc += shade(p + vec2(cos(a), sin(a) * aspect()) * rad);
    }
    col = acc / 8.0 * smoothstep(0.0, 0.25, q);
  } else if (isT(17.0)) {
    vec2 sp = vec2(0.5) + rot(p - vec2(0.5), dir * k * 2.0) / (1.0 - 0.6 * k);
    col = shadeOrBlack(sp) * smoothstep(0.0, 0.4, q);
  } else if (isT(18.0)) {
    float size = mix(64.0, 1.0, e);
    vec2 sp = (floor(p * uCanvas / size) + 0.5) * size / uCanvas;
    col = shade(sp) * smoothstep(0.0, 0.3, q);
  } else if (isT(19.0)) {
    float j = (hash(vec2(floor(p.y * 24.0), uTr.w)) - 0.5) * 0.15 * k;
    vec2 sp = p + vec2(j, 0.0);
    float o = 0.02 * k;
    col = vec3(shade(sp + vec2(o, 0.0)).r, shade(sp).g, shade(sp - vec2(o, 0.0)).b) * smoothstep(0.0, 0.25, q);
  } else if (isT(20.0)) {
    float n = hash(floor(p * uCanvas / 4.0));
    col = shade(p) * smoothstep(n - 0.05, n + 0.05, e);
  } else if (isT(21.0)) {
    vec3 acc = vec3(0.0);
    vec2 base = p - vec2(dir * k, 0.0);
    for (int i = 0; i < 8; i++) {
      acc += shadeOrBlack(base + vec2((float(i) / 7.0 - 0.5) * 0.12 * k, 0.0));
    }
    col = acc / 8.0;
  } else if (isT(22.0)) {
    col = shade(vec2(0.5) + (p - vec2(0.5)) / (1.0 + 0.25 * k)) * e;
  } else {
    col = shade(p) * e;
  }
  if (uVignette > 0.0) {
    float d = length(p - vec2(0.5)) * 1.4142;
    col *= 1.0 - uVignette * smoothstep(0.4, 1.0, d);
  }
  gl_FragColor = vec4(col * uFade, 1.0);
}
"""
  }
}

private val TRANSITION_CODES = mapOf(
  "fade" to 1f, "fade-black" to 2f, "fade-white" to 3f, "flash" to 4f, "zoom-in" to 5f,
  "zoom-out" to 6f, "slide-left" to 7f, "slide-right" to 8f, "slide-up" to 9f, "slide-down" to 10f,
  "wipe-left" to 11f, "wipe-right" to 12f, "wipe-up" to 13f, "wipe-down" to 14f, "circle-open" to 15f,
  "blur" to 16f, "spin" to 17f, "pixelate" to 18f, "glitch" to 19f, "dissolve" to 20f, "whip" to 21f,
  "zoom-fade" to 22f,
)

/** Mã lạ (bản JS mới hơn engine) thì lùi về mờ dần. */
fun transitionCode(type: String): Float = TRANSITION_CODES[type] ?: 1f

val SUPPORTED_TRANSITIONS: List<String> = listOf("none") + TRANSITION_CODES.keys

/** Gộp các thanh chỉnh màu thành một phép biến đổi affine rgb' = M·rgb + off (giữ trong 1 lượt vẽ). */
object ColorMath {
  private const val LR = 0.2126f
  private const val LG = 0.7152f
  private const val LB = 0.0722f

  fun identity(mat: FloatArray, off: FloatArray) {
    for (i in 0 until 9) mat[i] = if (i % 4 == 0) 1f else 0f
    off.fill(0f)
  }

  /** mat: 9 số theo cột (đúng thứ tự glUniformMatrix3fv). */
  fun matrix(a: EColorAdjust, mat: FloatArray, off: FloatArray) {
    // Hàng-trước để dễ đọc, cuối cùng chuyển vị.
    var m = floatArrayOf(1f, 0f, 0f, 0f, 1f, 0f, 0f, 0f, 1f)
    var o = floatArrayOf(0f, 0f, 0f)
    fun apply(n: FloatArray, no: FloatArray) {
      val r = mul(n, m)
      val ro = FloatArray(3) { i -> n[i * 3] * o[0] + n[i * 3 + 1] * o[1] + n[i * 3 + 2] * o[2] + no[i] }
      m = r
      o = ro
    }
    // Nhiệt độ và tông: nhân kênh.
    val tr = 1f + 0.18f * a.temperature + 0.06f * a.tint
    val tg = 1f - 0.12f * a.tint + 0.02f * a.temperature
    val tb = 1f - 0.18f * a.temperature + 0.06f * a.tint
    apply(floatArrayOf(tr, 0f, 0f, 0f, tg, 0f, 0f, 0f, tb), floatArrayOf(0f, 0f, 0f))
    // Xoay màu quanh trục độ sáng.
    if (a.hue != 0f) {
      val h = a.hue * PI.toFloat() / 180f
      val c = cos(h)
      val s = sin(h)
      apply(
        floatArrayOf(
          LR + c * (1 - LR) - s * LR, LG - c * LG - s * LG, LB - c * LB + s * (1 - LB),
          LR - c * LR + s * 0.143f, LG + c * (1 - LG) + s * 0.140f, LB - c * LB - s * 0.283f,
          LR - c * LR - s * (1 - LR), LG - c * LG + s * LG, LB + c * (1 - LB) + s * LB,
        ),
        floatArrayOf(0f, 0f, 0f),
      )
    }
    // Bão hoà.
    val sat = 1f + a.saturation
    apply(
      floatArrayOf(
        LR * (1 - sat) + sat, LG * (1 - sat), LB * (1 - sat),
        LR * (1 - sat), LG * (1 - sat) + sat, LB * (1 - sat),
        LR * (1 - sat), LG * (1 - sat), LB * (1 - sat) + sat,
      ),
      floatArrayOf(0f, 0f, 0f),
    )
    // Tương phản quanh 0.5.
    val k = if (a.contrast >= 0) 1f + a.contrast else 1f + 0.8f * a.contrast
    val ko = 0.5f * (1 - k)
    apply(floatArrayOf(k, 0f, 0f, 0f, k, 0f, 0f, 0f, k), floatArrayOf(ko, ko, ko))
    // Độ sáng.
    val b = 0.25f * a.brightness
    apply(floatArrayOf(1f, 0f, 0f, 0f, 1f, 0f, 0f, 0f, 1f), floatArrayOf(b, b, b))
    for (r in 0 until 3) for (c in 0 until 3) mat[c * 3 + r] = m[r * 3 + c]
    for (i in 0 until 3) off[i] = o[i]
  }

  private fun mul(a: FloatArray, b: FloatArray): FloatArray = FloatArray(9) { i ->
    val r = i / 3
    val c = i % 3
    a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]
  }
}
