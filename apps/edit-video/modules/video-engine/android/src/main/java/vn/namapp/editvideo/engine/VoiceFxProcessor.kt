package vn.namapp.editvideo.engine

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.AudioProcessor.AudioFormat
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.audio.SonicAudioProcessor
import androidx.media3.common.util.UnstableApi
import java.nio.ByteBuffer
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.sin
import kotlin.math.tanh

/**
 * E6 hiệu ứng giọng cho một rãnh âm thanh (thu giọng, giọng đọc, tiếng tách từ video). Đổi cao độ dùng Sonic của Media3
 * (giữ nguyên độ dài, xem [processorsFor]); các kiểu còn lại xử lý mẫu ở đây, mỗi kênh một bộ nhớ trạng thái:
 * - robot: điều chế vòng 55 Hz;
 * - echo: trễ 220 ms, phản hồi 0,35;
 * - radio: lọc dải 400–3000 Hz, méo nhẹ;
 * - denoise: lọc thông cao 90 Hz và cổng ồn (dưới khoảng -45 dBFS thì giảm còn 10%).
 */
@OptIn(UnstableApi::class)
class VoiceFxProcessor(private val type: String) : BaseAudioProcessor() {
  private var sampleRate = 44_100
  private var channels = 2
  private var encoding = C.ENCODING_PCM_16BIT
  private var frames = 0L

  // Trạng thái theo kênh.
  private var hpPrev = FloatArray(2)
  private var hpOut = FloatArray(2)
  private var lp = FloatArray(2)
  private var env = FloatArray(2)
  private var gate = FloatArray(2) { 1f }
  private var delay = Array(2) { FloatArray(1) }
  private var delayPos = 0

  override fun onConfigure(inputAudioFormat: AudioFormat): AudioFormat {
    if (inputAudioFormat.encoding != C.ENCODING_PCM_16BIT && inputAudioFormat.encoding != C.ENCODING_PCM_FLOAT) {
      throw AudioProcessor.UnhandledAudioFormatException(inputAudioFormat)
    }
    sampleRate = inputAudioFormat.sampleRate
    channels = inputAudioFormat.channelCount
    encoding = inputAudioFormat.encoding
    return inputAudioFormat
  }

  override fun onFlush(streamMetadata: AudioProcessor.StreamMetadata) {
    val ch = channels.coerceAtLeast(1)
    hpPrev = FloatArray(ch)
    hpOut = FloatArray(ch)
    lp = FloatArray(ch)
    env = FloatArray(ch)
    gate = FloatArray(ch) { 1f }
    delay = Array(ch) { FloatArray(if (type == "echo") (sampleRate * ECHO_S).toInt().coerceAtLeast(1) else 1) }
    delayPos = 0
    frames = streamMetadata.positionOffsetUs * sampleRate / 1_000_000
  }

  override fun onReset() {
    frames = 0
  }

  override fun queueInput(inputBuffer: ByteBuffer) {
    val remaining = inputBuffer.remaining()
    if (remaining == 0) return
    val out = replaceOutputBuffer(remaining)
    val float = encoding == C.ENCODING_PCM_FLOAT
    val frameBytes = (if (float) 4 else 2) * channels
    val count = remaining / frameBytes
    val hpA = alpha(if (type == "radio") 400f else 90f)
    val lpA = 1f - exp(-2f * PI.toFloat() * 3000f / sampleRate)
    val atk = 1f - exp(-1f / (0.005f * sampleRate))
    val rel = 1f - exp(-1f / (0.120f * sampleRate))
    for (i in 0 until count) {
      for (c in 0 until channels) {
        val x = if (float) inputBuffer.float else inputBuffer.short / 32768f
        val y = when (type) {
          "robot" -> x * sin(2.0 * PI * ROBOT_HZ * (frames + i) / sampleRate).toFloat() * 1.6f
          "echo" -> {
            val d = delay[c]
            val past = d[delayPos]
            d[delayPos] = x + past * ECHO_FEEDBACK
            x + past * 0.6f
          }
          "radio" -> {
            val h = highPass(c, x, hpA)
            lp[c] += lpA * (h - lp[c])
            tanh(lp[c] * 3f) / tanh(3f)
          }
          "denoise" -> {
            val h = highPass(c, x, hpA)
            val a = abs(h)
            env[c] += (if (a > env[c]) atk else rel) * (a - env[c])
            val target = if (env[c] > GATE) 1f else 0.1f
            gate[c] += (if (target > gate[c]) atk else rel) * (target - gate[c])
            h * gate[c]
          }
          else -> x
        }
        if (float) {
          out.putFloat(y.coerceIn(-1f, 1f))
        } else {
          out.putShort((y * 32767f).toInt().coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort())
        }
      }
      if (type == "echo") delayPos = (delayPos + 1) % delay[0].size
    }
    while (inputBuffer.hasRemaining()) out.put(inputBuffer.get())
    frames += count
    out.flip()
  }

  private fun alpha(hz: Float): Float {
    val rc = 1f / (2f * PI.toFloat() * hz)
    val dt = 1f / sampleRate
    return rc / (rc + dt)
  }

  private fun highPass(c: Int, x: Float, a: Float): Float {
    val y = a * (hpOut[c] + x - hpPrev[c])
    hpPrev[c] = x
    hpOut[c] = y
    return y
  }

  companion object {
    private const val ROBOT_HZ = 55.0
    private const val ECHO_S = 0.22f
    private const val ECHO_FEEDBACK = 0.35f
    private const val GATE = 0.0056f // ~ -45 dBFS

    val TYPES = setOf("chipmunk", "deep", "robot", "echo", "radio", "denoise")

    /** Bộ xử lý cho một kiểu giọng (rỗng khi "none" hay kiểu lạ). Đổi cao độ: Sonic giữ độ dài, chỉ đổi cao độ. */
    fun processorsFor(type: String?): List<AudioProcessor> = when (type) {
      "chipmunk" -> listOf(SonicAudioProcessor().apply { setPitch(1.6f) })
      "deep" -> listOf(SonicAudioProcessor().apply { setPitch(0.72f) })
      "robot", "echo", "radio", "denoise" -> listOf(VoiceFxProcessor(type))
      else -> emptyList()
    }
  }
}
