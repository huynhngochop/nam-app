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
import androidx.media3.effect.MultipleInputVideoGraph
import androidx.media3.transformer.CompositionPlayer
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView
import kotlin.math.max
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
  @Volatile
  private var view: VideoEngineView? = null
  private var durationMs = 0L
  private var ready = false
  private var pendingSeek = -1L
  var canvasW = 9
    private set
  var canvasH = 16
    private set

  private var lastPos = -1L
  private var stalledTicks = 0

  private val ticker = object : Runnable {
    override fun run() {
      val p = player ?: return
      if (p.isPlaying) {
        // Canh gác: CompositionPlayer đôi khi báo đang phát mà vị trí đứng yên sau một lần tua (đường âm thanh
        // không chạy). Đứng quá ~2 giây thì tua lại đúng chỗ để khởi động lại các luồng giải mã.
        val pos = p.currentPosition
        if (pos == lastPos) {
          stalledTicks++
          if (stalledTicks == STALL_TICKS) {
            android.util.Log.w("VideoEngine", "preview stalled at $pos ms, re-seeking")
            p.seekTo(pos)
          }
        } else {
          stalledTicks = 0
        }
        lastPos = pos
        emitStatus()
        main.postDelayed(this, TICK_MS)
      }
    }
  }

  private val listener = object : Player.Listener {
    override fun onPlaybackStateChanged(playbackState: Int) {
      if (playbackState == Player.STATE_READY && !ready) {
        ready = true
        val s = pendingSeek
        pendingSeek = -1L
        if (s >= 0) player?.seekTo(s)
      }
      emitStatus()
    }

    override fun onIsPlayingChanged(isPlaying: Boolean) {
      emitStatus()
      main.removeCallbacks(ticker)
      lastPos = -1L
      stalledTicks = 0
      if (isPlaying) main.postDelayed(ticker, TICK_MS)
    }

    override fun onPlayerError(error: PlaybackException) {
      android.util.Log.w("VideoEngine", "preview error", error)
      emit("onPreviewError", mapOf("code" to errorCode(error), "message" to (error.message ?: error.errorCodeName)))
    }
  }

  fun attach(v: VideoEngineView) {
    view = v
    surface = v.surface
    player?.setVideoSurfaceView(v.surface)
    v.setAspect(canvasW, canvasH)
  }

  /** Cỡ ô xem trước đang gắn (px), (0, 0) khi chưa gắn hay chưa đặt bố cục. Đọc được từ luồng nền. */
  fun viewBox(): Pair<Int, Int> = view?.let { it.boxW to it.boxH } ?: (0 to 0)

  fun detach(v: VideoEngineView) {
    if (view !== v) return
    player?.clearVideoSurfaceView(v.surface)
    view = null
    surface = null
  }

  /**
   * Mỗi lần nạp dựng một trình phát MỚI. CompositionPlayer của Media3 chỉ nhận setComposition một lần (gọi lần hai
   * ném IllegalStateException), và tua trước khi trình phát sẵn sàng làm đường âm thanh của nó lỗi (NullPointerException
   * trong PlaybackAudioGraphWrapper). Đây là hai lỗi làm xem trước đen trên mọi máy ở bản 0.1.0.
   */
  fun load(built: BuiltComposition, startMs: Long) {
    val wasPlaying = player?.playWhenReady == true
    releasePlayer()
    suspendedAt = -1L
    // Mặc định CompositionPlayer dùng đồ thị một đầu vào, không chạy được bộ ghép (lỗi "SingleInputVideoGraph does not
    // use VideoCompositor"): dự án có lớp video chồng (gồm cả chuyển cảnh chồng hình) cần đồ thị nhiều đầu vào.
    val b = CompositionPlayer.Builder(context)
    if (built.multiVideo) b.setVideoGraphFactory(MultipleInputVideoGraph.Factory())
    val p = b.build()
    p.addListener(listener)
    player = p
    ready = false
    canvasW = built.width
    canvasH = built.height
    durationMs = built.durationMs
    view?.setAspect(canvasW, canvasH)
    surface?.let(p::setVideoSurfaceView)
    val start = startMs.coerceIn(0, max(0L, durationMs - 1))
    pendingSeek = -1L
    p.setComposition(built.composition, start)
    p.prepare()
    if (wasPlaying) p.play()
  }

  fun play() {
    val p = player ?: return
    if (!ready) {
      p.playWhenReady = true
      return
    }
    if (p.playbackState == Player.STATE_ENDED) p.seekTo(0)
    p.play()
  }

  fun pause() = player?.pause()

  /**
   * G4 xuất ảnh khung hình: chép khung đang hiện trên khung xem trước (đã ghép chữ, nhãn dán, bộ lọc, hiệu ứng) ra
   * file JPEG trong bộ nhớ đệm. PixelCopy đọc thẳng từ SurfaceView (Android 7+), không cần quyền.
   */
  fun snapshot(done: (Result<String>) -> Unit) {
    val s = surface
    if (s == null || s.width <= 0 || s.height <= 0 || !s.holder.surface.isValid) {
      done(Result.failure(EngineFailure("NOT_READY", "Khung xem trước chưa sẵn sàng")))
      return
    }
    val bmp = android.graphics.Bitmap.createBitmap(s.width, s.height, android.graphics.Bitmap.Config.ARGB_8888)
    android.view.PixelCopy.request(s, bmp, { code ->
      if (code != android.view.PixelCopy.SUCCESS) {
        bmp.recycle()
        done(Result.failure(EngineFailure("UNKNOWN", "Không chép được khung hình ($code)")))
        return@request
      }
      Thread {
        try {
          val f = java.io.File(UriIO.cacheDir(context, "frames"), "frame-${System.currentTimeMillis()}.jpg")
          f.outputStream().use { bmp.compress(android.graphics.Bitmap.CompressFormat.JPEG, 92, it) }
          done(Result.success(android.net.Uri.fromFile(f).toString()))
        } catch (t: Throwable) {
          done(Result.failure(t))
        } finally {
          bmp.recycle()
        }
      }.start()
    }, main)
  }

  /** Tua. Chưa sẵn sàng thì nhớ lại, tua khi trình phát báo READY (tua sớm làm Media3 lỗi). */
  fun seek(ms: Long) {
    val p = player ?: return
    val to = ms.coerceIn(0, max(0L, durationMs - 1))
    if (!ready) {
      pendingSeek = to
      return
    }
    // Tua tới đúng chỗ đang đứng là thừa và có thể làm trình phát kẹt khi bấm Phát ngay sau đó.
    if (!p.isPlaying && kotlin.math.abs(p.currentPosition - to) < 15) return
    p.seekTo(to)
  }

  fun setScrubbing(on: Boolean) {
    if (ready) player?.setScrubbingModeEnabled(on)
  }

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
    releasePlayer()
    suspendedAt = -1L
    durationMs = 0
  }

  /** Vị trí lúc app ra nền (đã trả bộ giải mã); -1 khi không tạm cất. */
  private var suspendedAt = -1L

  /** App ra nền: nhớ vị trí rồi trả trình phát (và bộ giải mã của nó) cho hệ thống. */
  fun suspend() {
    val p = player ?: return
    suspendedAt = if (ready) p.currentPosition else max(0L, pendingSeek)
    releasePlayer()
  }

  /** App về lại: vị trí cần dựng lại xem trước, hoặc null nếu không có gì tạm cất. Gọi một lần. */
  fun takeSuspendedPosition(): Long? {
    val at = suspendedAt
    suspendedAt = -1L
    return if (at >= 0) at else null
  }

  private fun releasePlayer() {
    main.removeCallbacks(ticker)
    val p = player ?: return
    player = null
    ready = false
    p.removeListener(listener)
    surface?.let { runCatching { p.clearVideoSurfaceView(it) } }
    runCatching { p.release() }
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
    private const val STALL_TICKS = 8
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

  /** Cỡ ô của khung (px), để bộ máy dựng xem trước vừa đủ nét cho ô này (CompositionFactory.previewShortFor). */
  @Volatile
  var boxW = 0
    private set

  @Volatile
  var boxH = 0
    private set

  private fun layoutSurface(w: Int, h: Int) {
    if (w <= 0 || h <= 0) return
    boxW = w
    boxH = h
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
