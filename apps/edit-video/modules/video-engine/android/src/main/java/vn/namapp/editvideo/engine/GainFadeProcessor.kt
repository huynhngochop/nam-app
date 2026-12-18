package vn.namapp.editvideo.engine

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.AudioProcessor.AudioFormat
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.util.UnstableApi
import java.nio.ByteBuffer
import kotlin.math.min

/**
 * Âm lượng và mờ âm đầu/cuối cho một đoạn tiếng, cộng mờ âm đầu/cuối của cả video. Đếm mẫu đã đi
 * qua để biết vị trí, không cần đồng hồ ngoài. Chỉ thêm vào khi thật sự đổi âm (xem [needed]).
 */
@OptIn(UnstableApi::class)
class GainFadeProcessor(
  private val volume: Float,
  private val fadeInMs: Long,
  private val fadeOutMs: Long,
  private val durationMs: Long,
  /** Vị trí đầu đoạn này trên timeline dự án, để tính mờ âm chung. */
  private val timelineStartMs: Long,
  private val projectFadeInMs: Long,
  private val projectFadeOutMs: Long,
  private val projectDurationMs: Long,
) : BaseAudioProcessor() {
  private var frames = 0L
  private var sampleRate = 44_100
  private var channels = 2
  private var encoding = C.ENCODING_PCM_16BIT

  override fun onConfigure(inputAudioFormat: AudioFormat): AudioFormat {
    if (inputAudioFormat.encoding != C.ENCODING_PCM_16BIT && inputAudioFormat.encoding != C.ENCODING_PCM_FLOAT) {
      throw AudioProcessor.UnhandledAudioFormatException(inputAudioFormat)
    }
    sampleRate = inputAudioFormat.sampleRate
    channels = inputAudioFormat.channelCount
    encoding = inputAudioFormat.encoding
    return inputAudioFormat
  }

  override fun queueInput(inputBuffer: ByteBuffer) {
    val remaining = inputBuffer.remaining()
    if (remaining == 0) return
    val out = replaceOutputBuffer(remaining)
    val bytesPerSample = if (encoding == C.ENCODING_PCM_FLOAT) 4 else 2
    val frameBytes = bytesPerSample * channels
    val count = remaining / frameBytes
    // Tính hệ số theo từng khối 256 mẫu cho rẻ, đủ mượt với tai người.
    var i = 0
    while (i < count) {
      val n = min(BLOCK, count - i)
      val g = gainAt((frames + i) * 1000f / sampleRate)
      val samples = n * channels
      if (encoding == C.ENCODING_PCM_FLOAT) {
        for (s in 0 until samples) out.putFloat(inputBuffer.float * g)
      } else {
        for (s in 0 until samples) {
          val v = (inputBuffer.short * g).toInt().coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt())
          out.putShort(v.toShort())
        }
      }
      i += n
    }
    // Byte lẻ (hiếm) chuyển thẳng.
    while (inputBuffer.hasRemaining()) out.put(inputBuffer.get())
    frames += count
    out.flip()
  }

  override fun onFlush(streamMetadata: AudioProcessor.StreamMetadata) {
    val offsetMs = streamMetadata.positionOffsetUs / 1000
    frames = if (offsetMs in 1 until durationMs) offsetMs * sampleRate / 1000 else 0
  }

  override fun onReset() {
    frames = 0
  }

  private fun gainAt(tMs: Float): Float {
    var g = volume
    if (fadeInMs > 0) g *= (tMs / fadeInMs).coerceIn(0f, 1f)
    if (fadeOutMs > 0) g *= ((durationMs - tMs) / fadeOutMs).coerceIn(0f, 1f)
    val p = timelineStartMs + tMs
    if (projectFadeInMs > 0) g *= (p / projectFadeInMs).coerceIn(0f, 1f)
    if (projectFadeOutMs > 0) g *= ((projectDurationMs - p) / projectFadeOutMs).coerceIn(0f, 1f)
    return g
  }

  companion object {
    private const val BLOCK = 256

    fun needed(volume: Float, fadeInMs: Long, fadeOutMs: Long, projectFadeInMs: Long, projectFadeOutMs: Long) =
      volume != 1f || fadeInMs > 0 || fadeOutMs > 0 || projectFadeInMs > 0 || projectFadeOutMs > 0
  }
}
