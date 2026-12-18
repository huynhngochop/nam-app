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
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * Mọi thứ của một clip gói vào MỘT lượt vẽ GPU: đặt clip vào khung (cover/contain), lật, chuyển động
 * pan/zoom/xoay theo keyframe, nền màu hoặc nền mờ, chỉnh màu + LUT, tối góc, hiệu ứng hình (tối đa 3),
 * hoạt ảnh vào/ra, chuyển cảnh vào/ra. Gộp như vậy rẻ hơn nhiều so với xâu 5–6 hiệu ứng có sẵn của
 * Media3 (mỗi cái một lượt đọc/ghi cả khung hình), quan trọng trên máy yếu.
 *
 * Bản dùng chung (clip = null) chỉ chỉnh màu toàn video, rãnh hiệu ứng của dự án và mờ dần đầu/cuối,
 * giữ nguyên kích thước.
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
  /** Chỉ cho bản dùng chung: rãnh hiệu ứng của dự án (đã xếp theo startMs). */
  val timedEffects: List<ETimedEffect> = emptyList(),
  /** Máy yếu đang xem trước: hiệu ứng nặng lấy nửa số mẫu. */
  val lite: Boolean = false,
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
  private val fx = FloatArray(4)
  private val flags = FloatArray(4)
  private val anim = FloatArray(4)
  private val animFx = FloatArray(4)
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
      val effects: Int
      if (c == null || spec.canvasW <= 0) {
        set("uPassThrough", 1f)
        set("uDisp", 1f, 1f)
        set("uCoverDisp", 1f, 1f)
        set("uXform", 1f, 0f, 0f, 0f)
        set("uBg", 0f, 0f, 0f, 0f)
        set("uBlur", 0f)
        set("uTr", 0f, 1f, 1f, 0f)
        set("uFade", globalFade(presentationTimeUs))
        effects = timedEffectUniforms(presentationTimeUs / 1000L)
        noAnimation()
        flags[2] = 0f
        flags[3] = 0f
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
        effects = clipEffectUniforms(c, relMs)
        animationUniform(c, relMs)
        flags[2] = if (c.flipH) 1f else 0f
        flags[3] = if (c.flipV) 1f else 0f
      }
      flags[0] = if (effects > 0) 1f else 0f
      flags[1] = if (spec.lite) 1f else 0f
      set("uFlags", *flags)
      // GlProgram chỉ ghi nhớ giá trị; phải gắn thuộc tính và uniform vào GL trước mỗi lần vẽ.
      program.bindAttributesAndUniforms()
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

  // ---------------------------------------------------------------------------------------------
  // Hiệu ứng hình: 3 ô uFx0..uFx2 (mã, độ mạnh, tốc độ, thời gian giây). Không dùng mảng uniform vì
  // GlProgram của Media3 gắn mọi uniform với count = 1.

  private fun clipEffectUniforms(c: EClip, relMs: Float): Int {
    var n = 0
    for (e in c.effects) {
      if (n >= SLOTS) break
      slot(n++, e, relMs / 1000f)
    }
    clearSlots(n)
    return n
  }

  /** Rãnh hiệu ứng: lấy tối đa 3 hiệu ứng đang chạy ở thời điểm tMs (đã xếp theo startMs), thừa thì bỏ. */
  private fun timedEffectUniforms(tMs: Long): Int {
    var n = 0
    for (te in spec.timedEffects) {
      if (n >= SLOTS || te.startMs > tMs) break
      if (tMs < te.endMs) slot(n++, te.effect, (tMs - te.startMs) / 1000f)
    }
    clearSlots(n)
    return n
  }

  private fun slot(i: Int, e: EEffect, tSec: Float) {
    fx[0] = e.code
    fx[1] = e.intensity
    fx[2] = e.speed
    fx[3] = tSec
    set(SLOT_NAMES[i], *fx)
  }

  private fun clearSlots(from: Int) {
    fx.fill(0f)
    for (i in from until SLOTS) set(SLOT_NAMES[i], *fx)
  }

  // ---------------------------------------------------------------------------------------------
  // Hoạt ảnh vào/ra của clip: đổi vị trí, phóng, xoay, độ trong, nhoè của cả khung clip ở đầu và cuối.
  // Chạy chung với chuyển cảnh (chuyển cảnh bọc ngoài, hoạt ảnh bên trong).

  private fun noAnimation() {
    anim[0] = 1f; anim[1] = 0f; anim[2] = 0f; anim[3] = 0f
    animFx[0] = 1f; animFx[1] = 0f; animFx[2] = 0f; animFx[3] = 0f
    set("uAnim", *anim)
    set("uAnimFx", *animFx)
  }

  private fun animationUniform(c: EClip, relMs: Float) {
    anim[0] = 1f; anim[1] = 0f; anim[2] = 0f; anim[3] = 0f
    animFx[0] = 1f; animFx[1] = 0f; animFx[2] = 0f; animFx[3] = 0f
    val halfMs = c.durationMs / 2f
    val ain = c.animIn
    if (ain != null) {
      val d = min(ain.durationMs.toFloat(), halfMs)
      if (d > 0f && relMs < d) applyAnimation(ain.type, relMs / d, true, relMs)
    }
    val aout = c.animOut
    if (aout != null) {
      val d = min(aout.durationMs.toFloat(), halfMs)
      val left = c.durationMs - relMs
      if (d > 0f && left < d) applyAnimation(aout.type, left / d, false, relMs)
    }
    set("uAnim", *anim)
    set("uAnimFx", *animFx)
  }

  /** p: 0 ở mép clip (bắt đầu với hoạt ảnh vào, kết thúc với hoạt ảnh ra), 1 khi xong. */
  private fun applyAnimation(type: String, p0: Float, entering: Boolean, relMs: Float) {
    val p = p0.coerceIn(0f, 1f)
    val e = ease(p, "ease-out")
    val k = 1f - e
    // Vào: đi từ phía ngược hướng tới chỗ; ra: đi tiếp theo hướng đó (giống hoạt ảnh chữ).
    val dir = if (entering) 1f else -1f
    var scale = 1f
    var dx = 0f
    var dy = 0f
    var rotDeg = 0f
    var alpha = 1f
    var blur = 0f
    when (type) {
      "fade" -> alpha = e
      "zoom-in" -> {
        scale = if (entering) 1f - 0.5f * k else 1f + 0.5f * k
        alpha = min(1f, e * 2f)
      }
      "zoom-out" -> {
        scale = if (entering) 1f + 0.5f * k else 1f - 0.5f * k
        alpha = min(1f, e * 2f)
      }
      "slide-left" -> dx = dir * k
      "slide-right" -> dx = -dir * k
      "slide-up" -> dy = dir * k
      "slide-down" -> dy = -dir * k
      "spin" -> {
        rotDeg = -dir * 360f * k
        scale = 1f - 0.4f * k
        alpha = min(1f, e * 2f)
      }
      "shake" -> {
        val amp = 0.04f * k
        dx = sin(relMs * 0.09f) * amp
        dy = cos(relMs * 0.11f) * amp * 0.75f
        scale = 1f + 2.5f * amp
      }
      "bounce" -> {
        val b = abs(sin(p * PI.toFloat() * 2.5f)) * (1f - p)
        dy = -0.15f * b
        scale = 1f + 0.05f * b
        alpha = min(1f, p * 4f)
      }
      "blur-in" -> blur = 0.04f * k
      else -> return
    }
    anim[0] *= scale
    anim[1] += dx
    anim[2] += dy
    anim[3] += (rotDeg * PI / 180.0).toFloat()
    animFx[0] *= alpha
    animFx[1] = max(animFx[1], blur)
    animFx[2] = 1f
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
    private const val SLOTS = 3
    private val SLOT_NAMES = arrayOf("uFx0", "uFx1", "uFx2")

    private const val VERTEX = """
attribute vec4 aFramePosition;
varying vec2 vTexSamplingCoord;
void main() {
  gl_Position = aFramePosition;
  vTexSamplingCoord = aFramePosition.xy * 0.5 + 0.5;
}
"""

    // p: toạ độ khung 0..1, gốc trên-trái (y đi xuống) cho khớp quy ước của timeline.ts.
    // Thứ tự một điểm ảnh: chuyển cảnh (bọc ngoài) → hoạt ảnh vào/ra → hiệu ứng: biến dạng toạ độ (fxWarp)
    // → lấy mẫu (fxSample: clip đặt vào khung, nhoè, viền) → màu (fxColor) → tối góc, mờ đầu/cuối.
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
uniform vec4 uFlags;
uniform vec4 uFx0;
uniform vec4 uFx1;
uniform vec4 uFx2;
uniform vec4 uAnim;
uniform vec4 uAnimFx;
varying vec2 vTexSamplingCoord;

// uFlags: x có hiệu ứng hình, y máy yếu đang xem trước (bớt mẫu), z lật ngang, w lật dọc.
// uFx0..2: mã hiệu ứng, độ mạnh 0..1, tốc độ, thời gian (giây) tính từ đầu clip hoặc đầu hiệu ứng.
// uAnim: phóng, dịch x, dịch y (tỉ lệ khung), xoay (rad). uAnimFx: độ trong, bán kính nhoè, có hoạt ảnh.

const float TAU = 6.2831853;

float aspect() { return uCanvas.x / max(uCanvas.y, 1.0); }

vec3 src(vec2 uv) {
  uv = mix(uv, vec2(1.0) - uv, uFlags.zw);
  return texture2D(uTexSampler, vec2(uv.x, 1.0 - uv.y)).rgb;
}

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

vec2 clipUv(vec2 p) {
  vec2 c = vec2(0.5) + uXform.yz;
  return vec2(0.5) + rot(p - c, -uXform.w) / (uDisp * uXform.x);
}

// Clip đặt vào khung tại p (toạ độ khung), đã chỉnh màu.
vec3 shade(vec2 p) {
  vec3 c;
  if (uPassThrough > 0.5) {
    c = src(clamp(p, 0.0, 1.0));
  } else {
    vec2 uv = clipUv(p);
    c = inside(uv) ? src(uv) : background(p);
  }
  return grade(c);
}

// Như shade nhưng nền mờ chỉ lấy 1 mẫu: dùng cho các mẫu lân cận của hiệu ứng nặng (đỡ 11 mẫu mỗi điểm).
vec3 tap(vec2 p) {
  vec3 c;
  if (uPassThrough > 0.5) {
    c = src(clamp(p, 0.0, 1.0));
  } else {
    vec2 uv = clipUv(p);
    if (inside(uv)) {
      c = src(uv);
    } else if (uBg.w < 0.5) {
      c = uBg.rgb;
    } else {
      c = src(clamp(vec2(0.5) + (p - vec2(0.5)) / uCoverDisp, 0.0, 1.0)) * 0.85;
    }
  }
  return grade(c);
}

float hash(vec2 v) {
  vec3 p3 = fract(vec3(v.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float h1(float x) { return hash(vec2(x, x * 0.618 + 17.0)); }

float vnoise(float x) {
  float i = floor(x);
  float f = fract(x);
  return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f));
}

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

// Hiệu ứng bật/tắt: độ mạnh mặc định 0.6 đã là đầy đủ, thấp hơn thì nhạt dần.
float on01(float k) { return clamp(k / 0.6, 0.0, 1.0); }

float pulse(float ph) {
  float x = 1.0 - fract(ph);
  return x * x * x;
}

float heart(float ph) {
  float x = fract(ph);
  float a = (x - 0.06) * 22.0;
  float b = (x - 0.26) * 22.0;
  return exp(-a * a) + 0.6 * exp(-b * b);
}

vec3 hueShift(vec3 c, float a) {
  vec3 k = vec3(0.57735);
  float ca = cos(a);
  return c * ca + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - ca);
}

vec4 fxSlot(int i) {
  if (i == 0) return uFx0;
  if (i == 1) return uFx1;
  return uFx2;
}

bool isFx(vec4 f, float n) { return abs(f.x - n) < 0.5; }

// Biến dạng toạ độ (rung, nhịp phóng, gương, ô vuông, nhiễu) và độ lệch kênh màu (tách màu, nhiễu, VHS).
vec2 fxWarp(vec2 p, out vec2 chroma) {
  chroma = vec2(0.0);
  for (int i = 0; i < 3; i++) {
    vec4 f = fxSlot(i);
    if (f.x < 0.5) continue;
    float k = f.y;
    float ph = f.w * f.z;
    if (isFx(f, 1.0)) {
      float a = 0.02 * k;
      vec2 o = vec2(vnoise(ph * 14.0), vnoise(ph * 14.0 + 37.0)) * 2.0 - 1.0;
      p = vec2(0.5) + (p - vec2(0.5)) / (1.0 + 4.0 * a) + o * a;
    } else if (isFx(f, 2.0)) {
      p = vec2(0.5) + (p - vec2(0.5)) / (1.0 + 0.15 * k * pulse(ph * 2.0));
    } else if (isFx(f, 3.0)) {
      p = vec2(0.5) + (p - vec2(0.5)) / (1.0 + 0.1 * k * heart(ph * 1.2));
    } else if (isFx(f, 4.0)) {
      chroma += vec2(0.004 + 0.014 * k * (0.7 + 0.3 * sin(ph * 3.0)), 0.003 * k * cos(ph * 2.0));
    } else if (isFx(f, 5.0)) {
      float tick = floor(ph * 10.0);
      float burst = step(0.5, h1(tick * 1.37 + 0.5));
      float rows = floor(mix(6.0, 26.0, h1(tick * 2.11 + 3.0)));
      float row = floor(p.y * rows);
      float hit = step(hash(vec2(row, tick)), 0.15 + 0.35 * k);
      p.x += burst * hit * (hash(vec2(row + 17.0, tick)) - 0.5) * 0.25 * k;
      // Ngoài lúc giật vẫn lệch màu nhẹ để hiệu ứng luôn thấy được.
      chroma += vec2((0.003 + burst * 0.012) * k, 0.0);
    } else if (isFx(f, 6.0)) {
      p.x += sin(p.y * 28.0 + ph * 5.0) * 0.0025 * k + (vnoise(p.y * 60.0 + ph * 25.0) - 0.5) * 0.004 * k;
      float band = 1.0 - fract(ph * 0.12);
      float nb = 1.0 - smoothstep(0.0, 0.04, abs(p.y - band));
      p.x += nb * (h1(floor(p.y * 200.0) + floor(ph * 30.0)) - 0.5) * 0.03 * k;
      chroma += vec2(0.005 * k, 0.0);
    } else if (isFx(f, 11.0)) {
      if (p.x > 0.5) p.x = 1.0 - p.x;
    } else if (isFx(f, 12.0)) {
      vec2 q = p * 2.0;
      vec2 cq = floor(q);
      vec2 fr = fract(q);
      if (mod(cq.x, 2.0) > 0.5) fr.x = 1.0 - fr.x;
      if (mod(cq.y, 2.0) > 0.5) fr.y = 1.0 - fr.y;
      p = fr;
    } else if (isFx(f, 13.0)) {
      vec2 cell = vec2(mix(4.0, 40.0, k)) / max(uCanvas, vec2(1.0));
      p = (floor(p / cell) + 0.5) * cell;
    }
  }
  return p;
}

// Nhoè đĩa (xoắn ốc vàng): 12 mẫu, máy yếu 6 mẫu. r tính theo chiều cao khung.
vec3 discBlur(vec2 p, vec3 c, float r, float lite) {
  vec3 acc = c;
  float n = 1.0;
  float cnt = lite > 0.5 ? 6.0 : 12.0;
  float ar = aspect();
  for (int i = 0; i < 12; i++) {
    if (lite > 0.5 && i >= 6) break;
    float fi = float(i);
    float rr = sqrt((fi + 0.5) / cnt) * r;
    float a = fi * 2.39996;
    acc += tap(p + vec2(cos(a) / ar, sin(a)) * rr);
    n += 1.0;
  }
  return acc / n;
}

// Độ lớn cạnh theo độ sáng: Sobel 8 mẫu, máy yếu chữ thập 4 mẫu. Khoảng 0 (phẳng) .. 1 (cạnh gắt).
float edges(vec2 p, float lite) {
  vec2 d = 1.5 / max(uCanvas, vec2(1.0));
  if (lite > 0.5) {
    float l = luma(tap(p - vec2(d.x, 0.0)));
    float r = luma(tap(p + vec2(d.x, 0.0)));
    float u = luma(tap(p - vec2(0.0, d.y)));
    float b = luma(tap(p + vec2(0.0, d.y)));
    return length(vec2(r - l, b - u));
  }
  float tl = luma(tap(p + vec2(-d.x, -d.y)));
  float tc = luma(tap(p + vec2(0.0, -d.y)));
  float tr = luma(tap(p + vec2(d.x, -d.y)));
  float ml = luma(tap(p + vec2(-d.x, 0.0)));
  float mr = luma(tap(p + vec2(d.x, 0.0)));
  float bl = luma(tap(p + vec2(-d.x, d.y)));
  float bc = luma(tap(p + vec2(0.0, d.y)));
  float br = luma(tap(p + vec2(d.x, d.y)));
  float gx = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl);
  float gy = (bl + 2.0 * bc + br) - (tl + 2.0 * tc + tr);
  return length(vec2(gx, gy)) * 0.25;
}

// Lấy màu tại p (đã biến dạng). Chỉ hiệu ứng nặng ĐẦU TIÊN (nhoè, toả sáng, hoạt hình, phác hoạ, neon) được
// lấy mẫu lân cận; heavy = 0 (mẫu phụ của chuyển cảnh) thì bỏ phần nặng và tách màu. Mỗi hàm lấy mẫu chỉ
// được gọi ở một chỗ để trình biên dịch GPU không nhân bản code (máy cũ giới hạn độ dài shader).
vec3 fxSample(vec2 p, vec2 chroma, float heavy) {
  vec3 c = shade(p);
  if (heavy < 0.5) return c;
  if (dot(chroma, chroma) > 0.0) {
    c.r = tap(p + chroma).r;
    c.b = tap(p - chroma).b;
  }
  vec4 h = vec4(0.0);
  for (int i = 0; i < 3; i++) {
    vec4 f = fxSlot(i);
    if (h.x < 0.5 && (isFx(f, 9.0) || isFx(f, 10.0) || isFx(f, 15.0) || isFx(f, 16.0) || isFx(f, 17.0))) h = f;
  }
  float lite = uFlags.y;
  float k = h.y;
  if (h.x < 0.5 || isFx(h, 9.0) || isFx(h, 10.0)) {
    // Nhoè, toả sáng, hoặc hoạt ảnh "rõ dần" khi không có hiệu ứng nặng nào.
    float r = uAnimFx.y;
    if (isFx(h, 9.0)) r = 0.004 + 0.03 * k;
    if (isFx(h, 10.0)) r = 0.02 + 0.015 * k;
    if (r < 0.0005) return c;
    vec3 b = discBlur(p, c, r, lite);
    if (!isFx(h, 10.0)) return b;
    vec3 glow = clamp(b * smoothstep(0.25, 0.9, luma(b)) * (0.4 + k), 0.0, 1.0);
    return vec3(1.0) - (vec3(1.0) - c) * (vec3(1.0) - glow);
  }
  float e = edges(p, lite);
  if (isFx(h, 15.0)) {
    // Hoạt hình: gom màu thành ít bậc, viền tối.
    float lv = floor(mix(7.0, 3.0, k));
    vec3 q = floor(c * lv + 0.5) / lv;
    return q * (1.0 - smoothstep(0.06, 0.2, e) * (0.6 + 0.4 * k));
  }
  if (isFx(h, 16.0)) {
    // Phác hoạ: nét chì theo cạnh, gạch chéo ở vùng tối, nền giấy.
    float l = luma(c);
    vec2 px = p * uCanvas;
    float hatch = step(0.6, fract((px.x + px.y) / 6.0)) * (1.0 - smoothstep(0.2, 0.55, l));
    float g = clamp(0.92 - smoothstep(0.03, 0.18, e) * 0.85 - hatch * 0.3 + l * 0.08, 0.0, 1.0);
    return mix(c, vec3(g) * vec3(1.0, 0.98, 0.93), 0.4 + 0.6 * k);
  }
  // Neon: cạnh tô màu đổi dần trên nền tối.
  vec3 nc = 0.5 + 0.5 * cos(TAU * (vec3(0.0, 0.33, 0.67) + h.w * h.z * 0.15 + p.y * 0.6));
  vec3 neon = c * 0.12 + nc * smoothstep(0.03, 0.16, e) * 1.6;
  return mix(c, clamp(neon, 0.0, 1.0), 0.4 + 0.6 * k);
}

// Hiệu ứng chỉ đổi màu, theo thứ tự ô. p: toạ độ khung chưa biến dạng (vân, hạt đứng yên trên màn).
vec3 fxColor(vec3 c, vec2 p) {
  for (int i = 0; i < 3; i++) {
    vec4 f = fxSlot(i);
    if (f.x < 0.5) continue;
    float k = f.y;
    float ph = f.w * f.z;
    if (isFx(f, 3.0)) {
      float d = length(p - vec2(0.5)) * 1.4142;
      c = mix(c, c * vec3(1.0, 0.45, 0.45), heart(ph * 1.2) * k * 0.6 * smoothstep(0.35, 1.0, d));
    } else if (isFx(f, 6.0)) {
      c = mix(c, vec3(luma(c)), 0.25 * k) * vec3(1.0 + 0.05 * k, 1.0, 1.0 + 0.08 * k);
      c *= 1.0 - 0.22 * k * (0.5 + 0.5 * sin(p.y * uCanvas.y * 1.6));
      c += (hash(p * uCanvas + vec2(mod(floor(ph * 30.0), 251.0) * 13.0)) - 0.5) * 0.08 * k;
    } else if (isFx(f, 7.0)) {
      c += (hash(p * uCanvas + vec2(mod(floor(ph * 24.0), 251.0) * 7.31, 3.7)) - 0.5) * 0.22 * k;
    } else if (isFx(f, 8.0)) {
      c = mix(c, vec3(luma(c)) * vec3(1.07, 0.82, 0.58), 0.5 + 0.5 * k);
      float tick = mod(floor(ph * 12.0), 997.0);
      c *= 1.0 + (h1(tick) - 0.5) * 0.16 * k;
      float s1 = h1(tick * 3.1 + 7.0);
      float w1 = 1.0 - smoothstep(0.0, 0.002, abs(p.x - s1 - 0.004 * sin(p.y * 9.0 + tick)));
      c = mix(c, vec3(0.95, 0.9, 0.8), w1 * step(0.4, h1(tick * 5.3 + 1.0)) * 0.7 * k);
      float s2 = h1(tick * 7.7 + 3.0);
      float w2 = 1.0 - smoothstep(0.0, 0.0015, abs(p.x - s2));
      c = mix(c, vec3(0.08), w2 * step(0.6, h1(tick * 2.9 + 5.0)) * 0.6 * k);
      float dust = step(0.9993, hash(floor(p * uCanvas / 3.0) + vec2(tick * 13.0, tick)));
      c = mix(c, vec3(0.05), dust * k);
      float d = length(p - vec2(0.5)) * 1.4142;
      c *= 1.0 - 0.55 * k * smoothstep(0.35, 1.0, d);
    } else if (isFx(f, 14.0)) {
      float lv = floor(mix(8.0, 3.0, k));
      c = floor(c * (lv - 1.0) + 0.5) / (lv - 1.0);
    } else if (isFx(f, 18.0)) {
      c = mix(c, vec3(1.0) - c, on01(k));
    } else if (isFx(f, 19.0)) {
      c = mix(c, vec3(1.0), (1.0 - smoothstep(0.0, 0.3, fract(ph * 4.0))) * on01(k));
    } else if (isFx(f, 20.0)) {
      float g = clamp((luma(c) - 0.5) * 1.3 + 0.5, 0.0, 1.0);
      c = mix(c, vec3(g), step(0.5, fract(ph * 2.0)) * on01(k));
    } else if (isFx(f, 21.0)) {
      vec2 ar = vec2(aspect(), 1.0);
      vec2 d1 = (p - vec2(0.15 + 0.35 * sin(ph * 0.35), 0.25 + 0.2 * cos(ph * 0.27))) * ar;
      vec2 d2 = (p - vec2(0.85 + 0.2 * cos(ph * 0.22 + 1.0), 0.75 + 0.25 * sin(ph * 0.31 + 2.0))) * ar;
      vec3 leak = vec3(1.0, 0.45, 0.12) * exp(-dot(d1, d1) * 5.0) + vec3(1.0, 0.25, 0.45) * exp(-dot(d2, d2) * 7.0);
      leak *= (0.75 + 0.25 * sin(ph * 0.9)) * (0.3 + 0.9 * k);
      c = vec3(1.0) - (vec3(1.0) - c) * (vec3(1.0) - clamp(leak, 0.0, 1.0));
    } else if (isFx(f, 22.0)) {
      c = mix(c, hueShift(c, TAU * fract(ph * 0.25 + (p.x + p.y) * 0.5)), on01(k));
    }
    c = clamp(c, 0.0, 1.0);
  }
  return c;
}

// Ảnh của clip tại p sau hoạt ảnh vào/ra và hiệu ứng hình. heavy = 0 cho các mẫu phụ của chuyển cảnh.
vec3 look(vec2 p, float heavy) {
  vec2 q = p;
  if (uAnimFx.z > 0.5) {
    q = vec2(0.5) + rot(p - vec2(0.5) - uAnim.yz, -uAnim.w) / max(uAnim.x, 0.01);
    if (!inside(q)) return vec3(0.0);
  }
  vec2 w = q;
  vec2 chroma = vec2(0.0);
  if (uFlags.x > 0.5) w = fxWarp(q, chroma);
  vec3 c = fxSample(w, chroma, heavy);
  if (uFlags.x > 0.5) c = fxColor(c, q);
  return c * uAnimFx.x;
}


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
  bool none = uTr.x < 0.5 || q >= 1.0;
  if (!none && (isT(16.0) || isT(19.0) || isT(21.0))) {
    // Chuyển cảnh nhiều mẫu (nhoè, nhiễu sóng, lướt nhanh): mẫu phụ không chạy hiệu ứng nặng.
    vec3 acc = vec3(0.0);
    float j = (hash(vec2(floor(p.y * 24.0), uTr.w)) - 0.5) * 0.15 * k;
    for (int i = 0; i < 8; i++) {
      float fi = float(i);
      vec2 tp = p;
      vec3 w = vec3(1.0);
      if (isT(16.0)) {
        float a = fi * 0.785398;
        tp = p + vec2(cos(a), sin(a) * aspect()) * 0.04 * k;
      } else if (isT(21.0)) {
        tp = p - vec2(dir * k, 0.0) + vec2((fi / 7.0 - 0.5) * 0.12 * k, 0.0);
      } else {
        if (i >= 3) break;
        tp = p + vec2(j + 0.02 * k * (1.0 - fi), 0.0);
        w = vec3(i == 0 ? 1.0 : 0.0, i == 1 ? 1.0 : 0.0, i == 2 ? 1.0 : 0.0);
      }
      vec3 s = (isT(21.0) && !inside(tp)) ? vec3(0.0) : look(tp, 0.0);
      acc += w * s;
    }
    if (isT(16.0)) {
      col = acc / 8.0 * smoothstep(0.0, 0.25, q);
    } else if (isT(21.0)) {
      col = acc / 8.0;
    } else {
      col = acc * smoothstep(0.0, 0.25, q);
    }
  } else {
    // Chuyển cảnh một mẫu: đổi toạ độ lấy mẫu (sp), có thể lộ đen ngoài khung (black), rồi đổi màu.
    vec2 sp = p;
    bool black = false;
    if (none) {
      sp = p;
    } else if (isT(5.0)) {
      sp = vec2(0.5) + (p - vec2(0.5)) / (1.0 + 0.6 * k);
    } else if (isT(6.0)) {
      sp = vec2(0.5) + (p - vec2(0.5)) / max(0.3, 1.0 - 0.5 * k);
      black = true;
    } else if (isT(7.0)) {
      sp = p - vec2(dir * k, 0.0);
      black = true;
    } else if (isT(8.0)) {
      sp = p + vec2(dir * k, 0.0);
      black = true;
    } else if (isT(9.0)) {
      sp = p - vec2(0.0, dir * k);
      black = true;
    } else if (isT(10.0)) {
      sp = p + vec2(0.0, dir * k);
      black = true;
    } else if (isT(17.0)) {
      sp = vec2(0.5) + rot(p - vec2(0.5), dir * k * 2.0) / (1.0 - 0.6 * k);
      black = true;
    } else if (isT(18.0)) {
      float size = mix(64.0, 1.0, e);
      sp = (floor(p * uCanvas / size) + 0.5) * size / uCanvas;
    } else if (isT(22.0)) {
      sp = vec2(0.5) + (p - vec2(0.5)) / (1.0 + 0.25 * k);
    }
    vec3 base = (black && !inside(sp)) ? vec3(0.0) : look(sp, 1.0);
    if (none) {
      col = base;
    } else if (isT(1.0) || isT(2.0) || isT(22.0)) {
      col = base * e;
    } else if (isT(3.0)) {
      col = mix(vec3(1.0), base, e);
    } else if (isT(4.0)) {
      col = mix(vec3(1.0), min(base * (1.0 + k), vec3(1.0)), smoothstep(0.0, 0.6, q));
    } else if (isT(5.0) || isT(6.0) || isT(18.0)) {
      col = base * smoothstep(0.0, 0.3, q);
    } else if (isT(7.0) || isT(8.0) || isT(9.0) || isT(10.0)) {
      col = base;
    } else if (isT(11.0)) {
      col = base * reveal(dir > 0.0 ? 1.0 - p.x : p.x, e);
    } else if (isT(12.0)) {
      col = base * reveal(dir > 0.0 ? p.x : 1.0 - p.x, e);
    } else if (isT(13.0)) {
      col = base * reveal(dir > 0.0 ? 1.0 - p.y : p.y, e);
    } else if (isT(14.0)) {
      col = base * reveal(dir > 0.0 ? p.y : 1.0 - p.y, e);
    } else if (isT(15.0)) {
      vec2 ar = vec2(aspect(), 1.0);
      float r = length((p - vec2(0.5)) * ar) / length(ar * 0.5);
      col = base * reveal(r, e);
    } else if (isT(17.0)) {
      col = base * smoothstep(0.0, 0.4, q);
    } else if (isT(20.0)) {
      float n = hash(floor(p * uCanvas / 4.0));
      col = base * smoothstep(n - 0.05, n + 0.05, e);
    } else {
      col = base * e;
    }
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

/** Mã hiệu ứng hình trong shader (fxWarp, fxSample, fxColor). Giữ đúng thứ tự VideoEffectType ở types.ts. */
private val EFFECT_CODES = linkedMapOf(
  "shake" to 1f, "zoom-pulse" to 2f, "heartbeat" to 3f, "rgb-split" to 4f, "glitch" to 5f, "vhs" to 6f,
  "grain" to 7f, "old-film" to 8f, "blur" to 9f, "soft-glow" to 10f, "mirror" to 11f, "mirror-4" to 12f,
  "pixelate" to 13f, "posterize" to 14f, "toon" to 15f, "sketch" to 16f, "neon" to 17f, "invert" to 18f,
  "strobe" to 19f, "bw-flash" to 20f, "light-leak" to 21f, "rainbow" to 22f,
)

/** 0 nếu engine không biết mã (JS mới hơn engine): hiệu ứng đó bị bỏ qua, không làm hỏng dự án. */
fun effectCode(type: String): Float = EFFECT_CODES[type] ?: 0f

val SUPPORTED_EFFECTS: List<String> = EFFECT_CODES.keys.toList()

val SUPPORTED_CLIP_ANIMATIONS: List<String> = listOf(
  "none", "fade", "zoom-in", "zoom-out", "slide-left", "slide-right", "slide-up", "slide-down",
  "spin", "shake", "bounce", "blur-in",
)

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
