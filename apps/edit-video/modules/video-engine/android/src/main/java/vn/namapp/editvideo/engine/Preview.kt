package vn.namapp.editvideo.engine

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.view.SurfaceView
import android.view.View
import androidx.annotation.OptIn
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.ExperimentalApi
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.CompositionPlayer
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Một trình phát xem trước duy nhất cho cả app (giải mã video tốn bộ nhớ, máy yếu không chịu nổi
 * hai cái). Mọi lệnh chạy trên luồng chính, đúng yêu cầu của CompositionPlayer.
 */
@OptIn(UnstableApi::class, ExperimentalApi::class)
class PreviewController(
  private val context: Context,
  private val emit: (String, Map<String, Any?>) -> Unit,
) {
  private val main = Handler(Looper.getMainLooper())
  private var player: CompositionPlayer? = null
  private var surface: SurfaceView? = null
  private var view: VideoEngineView? = null
  private var durationMs = 0L
  var canvasW = 9
    private set
  var canvasH = 16
    private set

  private val ticker = object : Runnable {
    override fun run() {
      val p = player ?: return
      if (p.isPlaying) {
        emitStatus()
        main.postDelayed(this, TICK_MS)
      }
    }
  }

  private val listener = object : Player.Listener {
    override fun onPlaybackStateChanged(playbackState: Int) = emitStatus()

    override fun onIsPlayingChanged(isPlaying: Boolean) {
      emitStatus()
      main.removeCallbacks(ticker)
      if (isPlaying) main.postDelayed(ticker, TICK_MS)
    }

    override fun onPlayerError(error: PlaybackException) {
      emit("onPreviewError", mapOf("code" to errorCode(error), "message" to (error.message ?: error.errorCodeName)))
    }
  }

  fun attach(v: VideoEngineView) {
    view = v
    surface = v.surface
    player?.setVideoSurfaceView(v.surface)
    v.setAspect(canvasW, canvasH)
  }

  fun detach(v: VideoEngineView) {
    if (view !== v) return
    player?.clearVideoSurfaceView(v.surface)
    view = null
    surface = null
  }

  fun load(built: BuiltComposition, startMs: Long) {
    val p = player ?: CompositionPlayer.Builder(context).build().also {
      it.addListener(listener)
      player = it
    }
    canvasW = built.width
    canvasH = built.height
    durationMs = built.durationMs
    view?.setAspect(canvasW, canvasH)
    surface?.let(p::setVideoSurfaceView)
    p.setComposition(built.composition, startMs.coerceIn(0, durationMs))
    p.prepare()
  }

  fun play() {
    val p = player ?: return
    if (p.playbackState == Player.STATE_ENDED) p.seekTo(0)
    p.play()
  }

  fun pause() = player?.pause()

  fun seek(ms: Long) = player?.seekTo(ms.coerceIn(0, durationMs))

  fun setScrubbing(on: Boolean) = player?.setScrubbingModeEnabled(on)

  fun status(): Map<String, Any?> {
    val p = player
    val state = when (p?.playbackState) {
      Player.STATE_BUFFERING -> "buffering"
      Player.STATE_READY -> "ready"
      Player.STATE_ENDED -> "ended"
      else -> "idle"
    }
    return mapOf(
      "state" to state,
      "isPlaying" to (p?.isPlaying ?: false),
      "positionMs" to (p?.currentPosition ?: 0L),
      "durationMs" to durationMs,
    )
  }

  fun release() {
    main.removeCallbacks(ticker)
    player?.removeListener(listener)
    player?.release()
    player = null
    durationMs = 0
  }

  private fun emitStatus() = emit("onPlaybackStatus", status())

  private fun errorCode(e: PlaybackException): String = when (e.errorCode) {
    PlaybackException.ERROR_CODE_IO_FILE_NOT_FOUND, PlaybackException.ERROR_CODE_IO_NO_PERMISSION -> "FILE_NOT_FOUND"
    PlaybackException.ERROR_CODE_DECODING_FORMAT_UNSUPPORTED,
    PlaybackException.ERROR_CODE_DECODING_FORMAT_EXCEEDS_CAPABILITIES,
    PlaybackException.ERROR_CODE_PARSING_CONTAINER_UNSUPPORTED,
    -> "UNSUPPORTED_FORMAT"
    PlaybackException.ERROR_CODE_DECODER_INIT_FAILED,
    PlaybackException.ERROR_CODE_DECODER_QUERY_FAILED,
    PlaybackException.ERROR_CODE_DECODING_FAILED,
    -> "DECODER_ERROR"
    else -> "UNKNOWN"
  }

  companion object {
    private const val TICK_MS = 250L
  }
}

/**
 * Khung xem trước. Tự giữ đúng tỉ lệ khung của dự án (thêm viền đen nếu ô bên JS lệch tỉ lệ).
 * SurfaceView thay vì TextureView: GPU ghép thẳng, đỡ một lần chép hình, tiết kiệm pin.
 */
class VideoEngineView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  val surface = SurfaceView(context)
  private var aspectW = 9
  private var aspectH = 16

  init {
    setBackgroundColor(android.graphics.Color.BLACK)
    addView(surface)
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    VideoEngineModule.preview?.attach(this)
  }

  override fun onDetachedFromWindow() {
    VideoEngineModule.preview?.detach(this)
    super.onDetachedFromWindow()
  }

  fun setAspect(w: Int, h: Int) {
    if (w <= 0 || h <= 0 || (w == aspectW && h == aspectH)) return
    aspectW = w
    aspectH = h
    layoutSurface(width, height)
  }

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    layoutSurface(r - l, b - t)
  }

  private fun layoutSurface(w: Int, h: Int) {
    if (w <= 0 || h <= 0) return
    val scale = min(w.toFloat() / aspectW, h.toFloat() / aspectH)
    val sw = (aspectW * scale).roundToInt()
    val sh = (aspectH * scale).roundToInt()
    val left = (w - sw) / 2
    val top = (h - sh) / 2
    surface.measure(
      View.MeasureSpec.makeMeasureSpec(sw, View.MeasureSpec.EXACTLY),
      View.MeasureSpec.makeMeasureSpec(sh, View.MeasureSpec.EXACTLY),
    )
    surface.layout(left, top, left + sw, top + sh)
  }
}
