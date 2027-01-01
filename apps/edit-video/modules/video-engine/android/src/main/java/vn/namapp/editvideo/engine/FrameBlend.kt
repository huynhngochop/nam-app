package vn.namapp.editvideo.engine

import android.content.Context
import android.opengl.GLES20
import androidx.annotation.OptIn
import androidx.media3.common.GlObjectsProvider
import androidx.media3.common.GlTextureInfo
import androidx.media3.common.VideoFrameProcessingException
import androidx.media3.common.util.GlProgram
import androidx.media3.common.util.GlUtil
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.GlEffect
import androidx.media3.effect.GlShaderProgram
import java.util.concurrent.Executor

/**
 * Quay chậm mượt (hoà khung, như "Frame blending" của các app dựng phim). Khi đoạn chạy chậm, Media3 giãn thời điểm
 * khung nên 30 khung/giây ở 0,25x chỉ còn khoảng 7,5 khung/giây, hình giật. Hiệu ứng này đứng đầu chuỗi hiệu ứng của
 * clip (sau khi đã đổi tốc độ), nhận khung theo thời điểm mới và chèn thêm khung đều 1/fps giữa hai khung gốc, mỗi
 * khung chèn là hai khung gốc trộn theo vị trí thời gian. Khung gốc đã sát nhau (tốc độ từ 1x trở lên) thì đi thẳng.
 * Không đổi kích thước khung. Chỉ dùng trong luồng GL của Media3 (mọi lời gọi đến trên cùng một luồng).
 */
@OptIn(UnstableApi::class)
class FrameBlendEffect(private val fps: Int) : GlEffect {
  override fun toGlShaderProgram(context: Context, useHdr: Boolean): GlShaderProgram =
    try {
      FrameBlendProgram(fps)
    } catch (e: GlUtil.GlException) {
      throw VideoFrameProcessingException(e)
    }
}

@OptIn(UnstableApi::class)
private class FrameBlendProgram(fps: Int) : GlShaderProgram {
  private val stepUs = 1_000_000L / fps.coerceIn(1, 60)
  private val program = GlProgram(VERTEX, FRAGMENT)
  private var inputListener: GlShaderProgram.InputListener = object : GlShaderProgram.InputListener {}
  private var outputListener: GlShaderProgram.OutputListener = object : GlShaderProgram.OutputListener {}
  private var errorListener: GlShaderProgram.ErrorListener = GlShaderProgram.ErrorListener { }
  private var errorExecutor: Executor = Executor { it.run() }

  /** Các texture ra (cùng cỡ khung vào), tạo dần khi cần, tối đa POOL. */
  private val outputs = ArrayList<GlTextureInfo>()
  private val inUse = HashSet<Int>()

  /** Bản chép khung gốc trước (để trộn với khung đang giữ). */
  private var prev: GlTextureInfo? = null
  private var prevUs = C_UNSET
  private var lastOutUs = C_UNSET

  /** Khung vào đang giữ cho đến khi ra hết các khung chèn của nó. */
  private var held: GlTextureInfo? = null
  private var heldUs = 0L
  private var objects: GlObjectsProvider? = null
  private var endPending = false

  init {
    program.setBufferAttribute(
      "aFramePosition",
      GlUtil.getNormalizedCoordinateBounds(),
      GlUtil.HOMOGENEOUS_COORDINATE_VECTOR_SIZE,
    )
  }

  override fun setInputListener(inputListener: GlShaderProgram.InputListener) {
    this.inputListener = inputListener
    if (held == null) inputListener.onReadyToAcceptInputFrame()
  }

  override fun setOutputListener(outputListener: GlShaderProgram.OutputListener) {
    this.outputListener = outputListener
  }

  override fun setErrorListener(executor: Executor, errorListener: GlShaderProgram.ErrorListener) {
    errorExecutor = executor
    this.errorListener = errorListener
  }

  override fun queueInputFrame(glObjectsProvider: GlObjectsProvider, inputTexture: GlTextureInfo, presentationTimeUs: Long) {
    objects = glObjectsProvider
    held = inputTexture
    heldUs = presentationTimeUs
    pump()
  }

  override fun releaseOutputFrame(outputTexture: GlTextureInfo) {
    inUse.remove(outputTexture.texId)
    pump()
  }

  override fun signalEndOfCurrentInputStream() {
    endPending = true
    pump()
  }

  override fun flush() {
    held = null
    endPending = false
    prevUs = C_UNSET
    lastOutUs = C_UNSET
    inUse.clear()
    inputListener.onFlush()
    inputListener.onReadyToAcceptInputFrame()
  }

  override fun release() {
    try {
      program.delete()
      for (t in outputs) t.release()
      outputs.clear()
      prev?.release()
      prev = null
    } catch (e: GlUtil.GlException) {
      throw VideoFrameProcessingException(e)
    }
  }

  /** Ra các khung còn nợ của khung đang giữ khi có texture trống; xong thì nhận khung tiếp. */
  private fun pump() {
    try {
      val input = held
      if (input != null) {
        val p = prev
        val gap = if (prevUs == C_UNSET) 0L else heldUs - prevUs
        if (p != null && gap > stepUs * 3 / 2) {
          // Chèn khung đều stepUs sau khung ra gần nhất, cho đến trước khung đang giữ.
          while (true) {
            val t = (if (lastOutUs == C_UNSET) prevUs else lastOutUs) + stepUs
            if (t > heldUs - stepUs / 2) break
            val out = freeOutput(input.width, input.height) ?: return
            draw(p.texId, input.texId, (t - prevUs).toFloat() / gap.toFloat(), out)
            lastOutUs = t
            outputListener.onOutputFrameAvailable(out, t)
          }
        }
        val out = freeOutput(input.width, input.height) ?: return
        draw(input.texId, input.texId, 0f, out)
        lastOutUs = heldUs
        outputListener.onOutputFrameAvailable(out, heldUs)
        // Chép khung vừa ra làm khung trước cho lần sau rồi trả khung vào cho nguồn.
        val keep = ensurePrev(input.width, input.height)
        draw(input.texId, input.texId, 0f, keep)
        prevUs = heldUs
        held = null
        inputListener.onInputFrameProcessed(input)
        inputListener.onReadyToAcceptInputFrame()
      }
      if (held == null && endPending) {
        endPending = false
        prevUs = C_UNSET
        lastOutUs = C_UNSET
        outputListener.onCurrentOutputStreamEnded()
      }
    } catch (e: Exception) {
      val ex = e as? VideoFrameProcessingException ?: VideoFrameProcessingException(e)
      errorExecutor.execute { errorListener.onError(ex) }
    }
  }

  private fun freeOutput(w: Int, h: Int): GlTextureInfo? {
    for (t in outputs) {
      if (t.texId !in inUse && t.width == w && t.height == h) {
        inUse.add(t.texId)
        return t
      }
    }
    // Cỡ khung đổi (clip khác): bỏ các texture cỡ cũ đang rảnh.
    val stale = outputs.filter { it.texId !in inUse && (it.width != w || it.height != h) }
    for (t in stale) {
      t.release()
      outputs.remove(t)
    }
    if (outputs.size >= POOL) return null
    val t = makeTexture(w, h)
    outputs.add(t)
    inUse.add(t.texId)
    return t
  }

  private fun ensurePrev(w: Int, h: Int): GlTextureInfo {
    val p = prev
    if (p != null && p.width == w && p.height == h) return p
    p?.release()
    return makeTexture(w, h).also { prev = it }
  }

  private fun makeTexture(w: Int, h: Int): GlTextureInfo {
    val tex = GlUtil.createTexture(w, h, /* useHighPrecisionColorComponents= */ false)
    return objects!!.createBuffersForTexture(tex, w, h)
  }

  private fun draw(texA: Int, texB: Int, mixB: Float, out: GlTextureInfo) {
    GlUtil.focusFramebufferUsingCurrentContext(out.fboId, out.width, out.height)
    GlUtil.clearFocusedBuffers()
    program.use()
    program.setSamplerTexIdUniform("uA", texA, 0)
    program.setSamplerTexIdUniform("uB", texB, 1)
    program.setFloatUniform("uMix", mixB.coerceIn(0f, 1f))
    program.bindAttributesAndUniforms()
    GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
    GlUtil.checkGlError()
  }

  companion object {
    private const val C_UNSET = Long.MIN_VALUE
    /** Khung chèn nhiều nhất cùng lúc chờ bước sau trả lại (0,25x ở 30 khung/giây cần 3 khung chèn mỗi khung gốc). */
    private const val POOL = 4

    private const val VERTEX = """
attribute vec4 aFramePosition;
varying vec2 vTexSamplingCoord;
void main() {
  gl_Position = aFramePosition;
  vTexSamplingCoord = aFramePosition.xy * 0.5 + 0.5;
}
"""

    private const val FRAGMENT = """
precision mediump float;
uniform sampler2D uA;
uniform sampler2D uB;
uniform float uMix;
varying vec2 vTexSamplingCoord;
void main() {
  vec4 a = texture2D(uA, vTexSamplingCoord);
  vec4 b = texture2D(uB, vTexSamplingCoord);
  gl_FragColor = mix(a, b, uMix);
}
"""
  }
}
