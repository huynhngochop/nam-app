package vn.namapp.matnha.camkit

import android.content.Context
import android.graphics.Bitmap
import android.os.Handler
import android.os.Looper
import android.view.PixelCopy
import android.view.SurfaceView
import android.view.TextureView
import android.view.View
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.VideoSize
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.rtsp.RtspMediaSource
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.Promise
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.io.File
import java.io.FileOutputStream
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Một ô video. Mỗi ô có ExoPlayer riêng, chỉ tồn tại khi `active` và có `url`: ô ra khỏi màn hình,
 * app chạy nền hay vượt giới hạn bộ giải mã thì JS đặt active=false và trình phát được giải phóng ngay.
 *
 * - Lưới nhiều ô: SurfaceView (GPU ghép thẳng, tiết kiệm pin).
 * - Xem một camera: TextureView (`texture`), để phóng to bằng `zoom`/`panX`/`panY`.
 * - Độ trễ thấp: bộ đệm 0,5–2 giây, mục tiêu trễ 0,5 giây với luồng trực tiếp.
 * - Lưới tắt âm thì bỏ hẳn luồng tiếng (không giải mã âm thanh).
 */
@OptIn(UnstableApi::class)
class CamView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onCamState by EventDispatcher()
  private val onCamSize by EventDispatcher()

  var url: String? = null
  var active = false
  var muted = true
  var tcp = false
  var texture = false
  var fit = "contain"
  var zoom = 1.0
  var panX = 0.0
  var panY = 0.0
  var retryKey = 0

  private var player: ExoPlayer? = null
  private var playingUrl: String? = null
  private var playingTcp = false
  private var playingRetry = 0
  private var renderView: View? = null
  private var renderIsTexture = false
  private var videoW = 16
  private var videoH = 9

  init {
    setBackgroundColor(android.graphics.Color.BLACK)
  }

  private val listener = object : Player.Listener {
    override fun onPlaybackStateChanged(state: Int) {
      when (state) {
        Player.STATE_BUFFERING -> emit("buffering")
        Player.STATE_ENDED -> emit("ended")
        else -> Unit
      }
    }

    override fun onRenderedFirstFrame() = emit("playing")

    override fun onIsPlayingChanged(isPlaying: Boolean) {
      if (isPlaying) emit("playing")
    }

    override fun onVideoSizeChanged(size: VideoSize) {
      if (size.width <= 0 || size.height <= 0) return
      val w = (size.width * size.pixelWidthHeightRatio).roundToInt()
      videoW = w
      videoH = size.height
      layoutRender(width, height)
      onCamSize(mapOf("width" to w, "height" to size.height))
    }

    override fun onPlayerError(error: PlaybackException) {
      emit("error", codeOf(error), error.message ?: error.errorCodeName)
    }
  }

  /** Gọi sau mỗi lần JS đổi prop. */
  fun applyProps() {
    ensureRenderView()
    val want = active && !url.isNullOrBlank() && isAttachedToWindow
    if (!want) {
      stopPlayer()
      if (!active) emit("idle")
    } else if (player == null || playingUrl != url || playingTcp != tcp || playingRetry != retryKey) {
      startPlayer()
    }
    player?.let { applyAudio(it) }
    applyZoom()
    layoutRender(width, height)
  }

  private fun ensureRenderView() {
    if (renderView != null && renderIsTexture == texture) return
    val old = renderView
    val p = player
    if (old != null) {
      p?.clearVideoSurface()
      removeView(old)
    }
    val v: View = if (texture) TextureView(context) else SurfaceView(context)
    renderView = v
    renderIsTexture = texture
    addView(v)
    p?.let(::attachOutput)
  }

  private fun attachOutput(p: ExoPlayer) {
    when (val v = renderView) {
      is TextureView -> p.setVideoTextureView(v)
      is SurfaceView -> p.setVideoSurfaceView(v)
      else -> Unit
    }
  }

  private fun startPlayer() {
    stopPlayer()
    val u = url ?: return
    val load = DefaultLoadControl.Builder()
      .setBufferDurationsMs(500, 2000, 250, 250)
      .setPrioritizeTimeOverSizeThresholds(true)
      .build()
    val p = ExoPlayer.Builder(context).setLoadControl(load).build()
    p.addListener(listener)
    attachOutput(p)
    applyAudio(p)
    val item = MediaItem.Builder()
      .setUri(u)
      .setLiveConfiguration(MediaItem.LiveConfiguration.Builder().setTargetOffsetMs(500).build())
      .build()
    if (u.startsWith("rtsp", ignoreCase = true)) {
      val src = RtspMediaSource.Factory()
        .setForceUseRtpTcp(tcp || viaTunnel(url))
        .setTimeoutMs(RTSP_TIMEOUT_MS)
        .createMediaSource(item)
      p.setMediaSource(src)
    } else {
      p.setMediaItem(item)
    }
    p.playWhenReady = true
    p.prepare()
    player = p
    playingUrl = u
    playingTcp = tcp
    playingRetry = retryKey
    emit("connecting")
  }

  private fun applyAudio(p: ExoPlayer) {
    p.volume = if (muted) 0f else 1f
    val params = p.trackSelectionParameters.buildUpon().setTrackTypeDisabled(C.TRACK_TYPE_AUDIO, muted).build()
    if (params != p.trackSelectionParameters) p.trackSelectionParameters = params
  }

  private fun stopPlayer() {
    val p = player ?: return
    player = null
    playingUrl = null
    p.removeListener(listener)
    p.clearVideoSurface()
    p.release()
  }

  fun release() {
    stopPlayer()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    applyProps()
  }

  override fun onDetachedFromWindow() {
    stopPlayer()
    super.onDetachedFromWindow()
  }

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
    layoutRender(r - l, b - t)
  }

  /** contain: giữ tỉ lệ, viền đen · cover: phủ kín ô, cắt phần thừa (ExpoView cắt con theo khung). */
  private fun layoutRender(w: Int, h: Int) {
    val v = renderView ?: return
    if (w <= 0 || h <= 0) return
    val scale = if (fit == "cover") max(w.toFloat() / videoW, h.toFloat() / videoH) else min(w.toFloat() / videoW, h.toFloat() / videoH)
    val sw = (videoW * scale).roundToInt()
    val sh = (videoH * scale).roundToInt()
    val left = (w - sw) / 2
    val top = (h - sh) / 2
    v.measure(
      View.MeasureSpec.makeMeasureSpec(sw, View.MeasureSpec.EXACTLY),
      View.MeasureSpec.makeMeasureSpec(sh, View.MeasureSpec.EXACTLY),
    )
    v.layout(left, top, left + sw, top + sh)
  }

  /** Phóng to số (chỉ TextureView mới biến đổi được hình). */
  private fun applyZoom() {
    val v = renderView as? TextureView ?: return
    val z = zoom.coerceIn(1.0, 8.0).toFloat()
    v.scaleX = z
    v.scaleY = z
    val maxX = (v.width * (z - 1f)) / 2f
    val maxY = (v.height * (z - 1f)) / 2f
    v.translationX = (panX.toFloat() * maxX).coerceIn(-maxX, maxX)
    v.translationY = (panY.toFloat() * maxY).coerceIn(-maxY, maxY)
  }

  /** Chụp khung hình đang hiện, lưu JPEG vào bộ nhớ đệm của app. */
  fun snapshot(maxWidth: Int, quality: Int, promise: Promise) {
    val v = renderView
    if (v == null || player == null || v.width <= 0) {
      promise.reject("ERR_NO_FRAME", "Chưa có hình để chụp", null)
      return
    }
    when (v) {
      is TextureView -> {
        val bmp = v.bitmap
        if (bmp == null) promise.reject("ERR_NO_FRAME", "Chưa có hình để chụp", null) else save(bmp, maxWidth, quality, promise)
      }
      is SurfaceView -> {
        val bmp = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888)
        try {
          PixelCopy.request(v, bmp, { res ->
            if (res == PixelCopy.SUCCESS) save(bmp, maxWidth, quality, promise)
            else promise.reject("ERR_NO_FRAME", "Không chụp được khung hình (mã $res)", null)
          }, Handler(Looper.getMainLooper()))
        } catch (t: Throwable) {
          promise.reject("ERR_NO_FRAME", t.message ?: "Không chụp được khung hình", t)
        }
      }
      else -> promise.reject("ERR_NO_FRAME", "Chưa có hình để chụp", null)
    }
  }

  private fun save(src: Bitmap, maxWidth: Int, quality: Int, promise: Promise) {
    Thread {
      try {
        val bmp = if (maxWidth in 1 until src.width) {
          Bitmap.createScaledBitmap(src, maxWidth, (src.height * maxWidth.toFloat() / src.width).roundToInt(), true)
        } else src
        val dir = File(context.cacheDir, "snaps").apply { mkdirs() }
        val f = File(dir, "snap-${System.currentTimeMillis()}.jpg")
        FileOutputStream(f).use { bmp.compress(Bitmap.CompressFormat.JPEG, quality.coerceIn(40, 95), it) }
        promise.resolve(mapOf("uri" to "file://${f.absolutePath}", "width" to bmp.width, "height" to bmp.height))
        if (bmp !== src) bmp.recycle()
        src.recycle()
      } catch (t: Throwable) {
        promise.reject("ERR_SAVE", t.message ?: "Không lưu được ảnh", t)
      }
    }.start()
  }

  private fun emit(state: String, code: String? = null, message: String? = null) {
    onCamState(mapOf<String, Any>("state" to state, "code" to (code ?: ""), "message" to (message ?: "")))
  }

  companion object {
    const val RTSP_TIMEOUT_MS = 8000L

    fun codeOf(e: PlaybackException): String {
      val msg = (e.message ?: "") + " " + (e.cause?.message ?: "")
      return when {
        msg.contains("401") || msg.contains("Unauthorized", ignoreCase = true) -> "AUTH"
        msg.contains("404") || msg.contains("454") -> "NOT_FOUND"
        e.errorCode == PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED ||
          e.errorCode == PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT ||
          e.errorCode == PlaybackException.ERROR_CODE_TIMEOUT -> "NETWORK"
        e.errorCode == PlaybackException.ERROR_CODE_DECODING_FORMAT_UNSUPPORTED ||
          e.errorCode == PlaybackException.ERROR_CODE_DECODING_FORMAT_EXCEEDS_CAPABILITIES ||
          e.errorCode == PlaybackException.ERROR_CODE_PARSING_CONTAINER_UNSUPPORTED ||
          e.errorCode == PlaybackException.ERROR_CODE_PARSING_MANIFEST_UNSUPPORTED -> "UNSUPPORTED"
        e.errorCode == PlaybackException.ERROR_CODE_DECODER_INIT_FAILED ||
          e.errorCode == PlaybackException.ERROR_CODE_DECODER_QUERY_FAILED ||
          e.errorCode == PlaybackException.ERROR_CODE_DECODING_FAILED -> "DECODER"
        e.errorCode == PlaybackException.ERROR_CODE_BEHIND_LIVE_WINDOW -> "BEHIND_LIVE"
        else -> "UNKNOWN"
      }
    }
  }
}

/** Luồng đi qua đường hầm Hub (127.0.0.1) chỉ chạy được trên TCP. */
internal fun viaTunnel(url: String?) = url?.contains("@127.0.0.1:") == true || url?.startsWith("rtsp://127.0.0.1:") == true
