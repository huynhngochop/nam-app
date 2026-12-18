package vn.namapp.matnha.camkit

import android.content.Context
import android.media.MediaCodec
import android.media.MediaMuxer
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.Format
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.MediaFormatUtil
import androidx.media3.common.util.UnstableApi
import androidx.media3.decoder.DecoderInputBuffer
import androidx.media3.exoplayer.BaseRenderer
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.FormatHolder
import androidx.media3.exoplayer.Renderer
import androidx.media3.exoplayer.RendererCapabilities
import androidx.media3.exoplayer.RenderersFactory
import androidx.media3.exoplayer.rtsp.RtspMediaSource
import java.io.File
import kotlin.math.max

/**
 * Ghi video từ camera ra file MP4 mà không giải mã lại: một ExoPlayer riêng với "renderer" chỉ đọc
 * mẫu đã nén (H.264/H.265 và AAC nếu có) rồi ghi thẳng vào MediaMuxer. Tốn rất ít CPU và pin.
 * Tiếng G.711 (PCMA/PCMU) của nhiều camera không ghi được vào MP4: file khi đó chỉ có hình.
 */
@OptIn(UnstableApi::class)
class Recorder(
  private val context: Context,
  val id: String,
  private val url: String,
  private val tcp: Boolean,
  private val maxSeconds: Int,
  private val onEnd: (Recorder, String, String?) -> Unit,
) {
  val file: File = File(File(context.filesDir, "recordings").apply { mkdirs() }, "rec-${System.currentTimeMillis()}.mp4")
  private val sink = MuxSink(file, maxSeconds * 1_000_000L) { stop("limit") }
  private var player: ExoPlayer? = null
  @Volatile private var finished = false

  fun start() {
    val factory = RenderersFactory { _, _, _, _, _ ->
      arrayOf<Renderer>(TapRenderer(C.TRACK_TYPE_VIDEO, sink), TapRenderer(C.TRACK_TYPE_AUDIO, sink))
    }
    val p = ExoPlayer.Builder(context, factory).build()
    p.addListener(object : Player.Listener {
      override fun onPlayerError(error: PlaybackException) {
        stop("error", CamView.codeOf(error))
      }

      override fun onPlaybackStateChanged(state: Int) {
        if (state == Player.STATE_ENDED) stop("ended")
      }
    })
    val item = MediaItem.fromUri(url)
    if (url.startsWith("rtsp", ignoreCase = true)) {
      p.setMediaSource(RtspMediaSource.Factory().setForceUseRtpTcp(tcp || viaTunnel(url)).setTimeoutMs(CamView.RTSP_TIMEOUT_MS).createMediaSource(item))
    } else {
      p.setMediaItem(item)
    }
    p.playWhenReady = true
    p.prepare()
    player = p
  }

  /** Dừng (luồng chính). reason: user | limit | ended | error. */
  fun stop(reason: String, code: String? = null): Map<String, Any?> {
    if (!finished) {
      finished = true
      player?.release()
      player = null
      sink.close()
      onEnd(this, reason, code)
    }
    return result()
  }

  fun result(): Map<String, Any?> = mapOf(
    "id" to id,
    "uri" to if (sink.wroteAny) "file://${file.absolutePath}" else null,
    "durationMs" to sink.durationUs / 1000,
    "bytes" to if (file.exists()) file.length() else 0L,
    "hasAudio" to sink.hasAudio,
  )
}

/** Đọc mẫu đã nén của một loại track và chuyển cho MuxSink, không giải mã. */
@OptIn(UnstableApi::class)
class TapRenderer(trackType: Int, private val sink: MuxSink) : BaseRenderer(trackType) {
  private val formatHolder = FormatHolder()
  private val buffer = DecoderInputBuffer(DecoderInputBuffer.BUFFER_REPLACEMENT_MODE_NORMAL)
  private var ended = false

  override fun getName(): String = "MatNhaTap$trackType"

  override fun supportsFormat(format: Format): Int {
    val mime = format.sampleMimeType ?: return RendererCapabilities.create(C.FORMAT_UNSUPPORTED_TYPE)
    if (MimeTypes.getTrackType(mime) != trackType) return RendererCapabilities.create(C.FORMAT_UNSUPPORTED_TYPE)
    val ok = mime == MimeTypes.VIDEO_H264 || mime == MimeTypes.VIDEO_H265 || mime == MimeTypes.AUDIO_AAC
    return RendererCapabilities.create(if (ok) C.FORMAT_HANDLED else C.FORMAT_UNSUPPORTED_SUBTYPE)
  }

  override fun render(positionUs: Long, elapsedRealtimeUs: Long) {
    if (ended) return
    while (true) {
      buffer.clear()
      when (readSource(formatHolder, buffer, 0)) {
        C.RESULT_FORMAT_READ -> formatHolder.format?.let { sink.onFormat(trackType, it) }
        C.RESULT_BUFFER_READ -> {
          if (buffer.isEndOfStream) {
            ended = true
            return
          }
          buffer.flip()
          sink.write(trackType, buffer)
        }
        else -> return
      }
    }
  }

  override fun isReady(): Boolean = true

  override fun isEnded(): Boolean = ended
}

/** Gom mẫu vào MediaMuxer. Chỉ bắt đầu ghi ở khung hình khoá (keyframe) đầu tiên để file mở được ngay. */
@OptIn(UnstableApi::class)
class MuxSink(private val file: File, private val maxUs: Long, private val onLimit: () -> Unit) {
  private var muxer: MediaMuxer? = null
  private var videoFormat: Format? = null
  private var audioFormat: Format? = null
  private var vTrack = -1
  private var aTrack = -1
  private var baseUs = -1L
  private var closed = false
  private var limitFired = false
  private val info = MediaCodec.BufferInfo()
  var wroteAny = false
    private set
  var durationUs = 0L
    private set
  var hasAudio = false
    private set

  @Synchronized
  fun onFormat(type: Int, f: Format) {
    if (type == C.TRACK_TYPE_VIDEO) videoFormat = f
    else if (f.sampleMimeType == MimeTypes.AUDIO_AAC) audioFormat = f
  }

  @Synchronized
  fun write(type: Int, buf: DecoderInputBuffer) {
    if (closed) return
    val data = buf.data ?: return
    if (muxer == null) {
      if (type != C.TRACK_TYPE_VIDEO || !buf.isKeyFrame) return
      if (!open()) return
    }
    val track = if (type == C.TRACK_TYPE_VIDEO) vTrack else aTrack
    if (track < 0) return
    if (baseUs < 0) baseUs = buf.timeUs
    val t = buf.timeUs - baseUs
    if (t < 0) return
    info.set(data.position(), data.remaining(), t, if (buf.isKeyFrame) MediaCodec.BUFFER_FLAG_KEY_FRAME else 0)
    try {
      muxer?.writeSampleData(track, data, info)
      wroteAny = true
      durationUs = max(durationUs, t)
    } catch (_: Throwable) {
      return
    }
    if (t >= maxUs && !limitFired) {
      limitFired = true
      android.os.Handler(android.os.Looper.getMainLooper()).post(onLimit)
    }
  }

  private fun open(): Boolean {
    val vf = videoFormat ?: return false
    return try {
      val m = MediaMuxer(file.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
      val vmf = MediaFormatUtil.createMediaFormatFromFormat(fixSize(vf))
      vTrack = m.addTrack(vmf)
      audioFormat?.let {
        try {
          aTrack = m.addTrack(MediaFormatUtil.createMediaFormatFromFormat(it))
          hasAudio = true
        } catch (_: Throwable) {
          aTrack = -1
        }
      }
      m.start()
      muxer = m
      true
    } catch (_: Throwable) {
      closed = true
      false
    }
  }

  /** SDP của một số camera không ghi kích thước: đặt tạm, trình phát vẫn đọc kích thước thật từ SPS. */
  private fun fixSize(f: Format): Format =
    if (f.width > 0 && f.height > 0) f else f.buildUpon().setWidth(1920).setHeight(1080).build()

  @Synchronized
  fun close() {
    if (closed && muxer == null) return
    closed = true
    val m = muxer ?: return
    muxer = null
    try {
      m.stop()
    } catch (_: Throwable) {
      // Chưa ghi đủ dữ liệu: file hỏng, xoá bên dưới.
      wroteAny = false
    }
    try {
      m.release()
    } catch (_: Throwable) {
    }
    if (!wroteAny) file.delete()
  }
}
