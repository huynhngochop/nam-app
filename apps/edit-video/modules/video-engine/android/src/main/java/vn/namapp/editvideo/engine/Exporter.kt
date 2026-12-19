package vn.namapp.editvideo.engine

import android.content.Context
import android.media.MediaCodecList
import android.media.MediaFormat
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.StatFs
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import org.json.JSONObject
import java.io.File
import kotlin.math.max
import kotlin.math.roundToInt

class ExportOptionsParsed(val shortSide: Int, val fps: Int?, val bitrate: Int?, val hevc: Boolean, val outputPath: String?)

class EngineFailure(val code: String, message: String, cause: Throwable? = null) : Exception(message, cause)

/**
 * Xuất video bằng Transformer: giải mã và mã hoá bằng phần cứng (MediaCodec), hình qua GPU.
 * Mỗi lúc chỉ một lượt xuất, vì bộ mã hoá phần cứng trên máy rẻ thường chỉ có một phiên.
 */
@OptIn(UnstableApi::class)
class Exporter(private val context: Context, private val emit: (String, Map<String, Any?>) -> Unit) {
  private val main = Handler(Looper.getMainLooper())
  private var transformer: Transformer? = null
  private var jobId: String? = null
  private var output: File? = null
  private var onDone: ((Result<Map<String, Any?>>) -> Unit)? = null
  private var size = Pair(0, 0)
  private var durationMs = 0L
  private val progress = ProgressHolder()
  private var lastPercent = -2

  val busy: Boolean
    get() = transformer != null

  private val poller = object : Runnable {
    override fun run() {
      val t = transformer ?: return
      val state = t.getProgress(progress)
      val pct = if (state == Transformer.PROGRESS_STATE_AVAILABLE) progress.progress else -1
      if (pct != lastPercent) {
        lastPercent = pct
        android.util.Log.i("VideoEngine", "export $pct%")
        emit("onExportProgress", mapOf("jobId" to jobId, "percent" to pct))
      }
      main.postDelayed(this, POLL_MS)
    }
  }

  /** Gọi trên luồng chính. */
  fun start(
    id: String,
    built: BuiltComposition,
    opts: ExportOptionsParsed,
    fps: Int,
    done: (Result<Map<String, Any?>>) -> Unit,
  ) {
    if (transformer != null) throw EngineFailure("BUSY", "Đang xuất một video khác")
    val out = opts.outputPath?.let { File(UriIO.parse(it).path ?: it) }
      ?: File(UriIO.cacheDir(context, "export"), "video-${System.currentTimeMillis()}.mp4")
    out.parentFile?.mkdirs()
    if (out.exists()) out.delete()
    // Ước lượng cần: bitrate × thời lượng + 20%. Thiếu chỗ thì báo sớm thay vì hỏng giữa chừng.
    val bitrate = opts.bitrate ?: defaultBitrate(built.width, built.height, fps, opts.hevc)
    val needBytes = (bitrate.toLong() + 192_000L) / 8 * max(1L, built.durationMs / 1000 + 1) * 12 / 10
    if (freeBytes(out.parentFile ?: context.cacheDir) < needBytes) {
      throw EngineFailure("NO_SPACE", "Máy không đủ chỗ trống để lưu video")
    }
    val encoder = DefaultEncoderFactory.Builder(context)
      .setRequestedVideoEncoderSettings(VideoEncoderSettings.Builder().setBitrate(bitrate).build())
      .setEnableFallback(true)
      .build()
    val t = Transformer.Builder(context)
      .setVideoMimeType(if (opts.hevc) MimeTypes.VIDEO_H265 else MimeTypes.VIDEO_H264)
      .setAudioMimeType(MimeTypes.AUDIO_AAC)
      .setEncoderFactory(encoder)
      .setLooper(Looper.getMainLooper())
      // Máy yếu (và GPU giả lập) có thể mất hơn 10 giây mới ra khung đầu sau bộ lọc nặng: không huỷ vì "muxer chờ lâu".
      .setMaxDelayBetweenMuxerSamplesMs(C.TIME_UNSET)
      .addListener(object : Transformer.Listener {
        override fun onCompleted(composition: Composition, exportResult: ExportResult) {
          finish(
            Result.success(
              mapOf(
                "jobId" to jobId,
                "uri" to Uri.fromFile(out).toString(),
                "durationMs" to if (exportResult.approximateDurationMs > 0) exportResult.approximateDurationMs else durationMs,
                "sizeBytes" to if (exportResult.fileSizeBytes > 0) exportResult.fileSizeBytes else out.length(),
                "width" to if (exportResult.width > 0) exportResult.width else size.first,
                "height" to if (exportResult.height > 0) exportResult.height else size.second,
              ),
            ),
          )
        }

        override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) {
          out.delete()
          finish(Result.failure(EngineFailure(code(exportException), exportException.message ?: "Xuất video lỗi", exportException)))
        }
      })
      .build()
    transformer = t
    jobId = id
    output = out
    onDone = done
    size = Pair(built.width, built.height)
    durationMs = built.durationMs
    lastPercent = -2
    t.start(built.composition, out.path)
    main.postDelayed(poller, POLL_MS)
  }

  fun cancel(id: String) {
    if (jobId != id) return
    transformer?.cancel()
    output?.delete()
    finish(Result.failure(EngineFailure("CANCELLED", "Đã huỷ xuất video")))
  }

  private fun finish(r: Result<Map<String, Any?>>) {
    main.removeCallbacks(poller)
    val cb = onDone
    if (r.isSuccess) emit("onExportProgress", mapOf("jobId" to jobId, "percent" to 100))
    transformer = null
    jobId = null
    output = null
    onDone = null
    cb?.invoke(r)
  }

  private fun freeBytes(dir: File): Long = try {
    StatFs(dir.path).availableBytes
  } catch (_: Exception) {
    Long.MAX_VALUE
  }

  private fun code(e: ExportException): String = when (e.errorCode) {
    ExportException.ERROR_CODE_IO_FILE_NOT_FOUND, ExportException.ERROR_CODE_IO_NO_PERMISSION -> "FILE_NOT_FOUND"
    ExportException.ERROR_CODE_DECODING_FORMAT_UNSUPPORTED -> "UNSUPPORTED_FORMAT"
    ExportException.ERROR_CODE_DECODER_INIT_FAILED, ExportException.ERROR_CODE_DECODING_FAILED -> "DECODER_ERROR"
    ExportException.ERROR_CODE_ENCODER_INIT_FAILED,
    ExportException.ERROR_CODE_ENCODING_FAILED,
    ExportException.ERROR_CODE_ENCODING_FORMAT_UNSUPPORTED,
    -> "ENCODER_ERROR"
    else -> if (e.cause is OutOfMemoryError) "OUT_OF_MEMORY" else "UNKNOWN"
  }

  companion object {
    private const val POLL_MS = 250L

    fun parseOptions(json: String, defaultFps: Int): ExportOptionsParsed {
      val o = try {
        JSONObject(json.ifBlank { "{}" })
      } catch (_: Exception) {
        JSONObject()
      }
      val short = when (o.optString("resolution", "1080p")) {
        "480p" -> 480
        "720p" -> 720
        "1440p" -> 1440
        "2160p" -> 2160
        else -> 1080
      }
      val fps = if (o.has("fps")) o.optInt("fps", defaultFps).coerceIn(1, 60) else null
      val br = if (o.has("videoBitrate")) o.optInt("videoBitrate").takeIf { it > 0 } else null
      return ExportOptionsParsed(
        shortSide = short,
        fps = fps,
        bitrate = br,
        hevc = o.optString("codec", "h264") == "hevc" && hasHevcEncoder(),
        outputPath = o.optString("outputPath", "").ifBlank { null },
      )
    }

    /** Giống defaultBitrate() trong timeline.ts. */
    fun defaultBitrate(w: Int, h: Int, fps: Int, hevc: Boolean): Int {
      val bpp = if (hevc) 0.065 else 0.1
      return (w.toDouble() * h * fps * bpp).coerceIn(1_000_000.0, 40_000_000.0).roundToInt()
    }

    fun hasHevcEncoder(): Boolean = try {
      MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos.any { info ->
        info.isEncoder && info.supportedTypes.any { it.equals(MediaFormat.MIMETYPE_VIDEO_HEVC, ignoreCase = true) }
      }
    } catch (_: Exception) {
      false
    }

    /** Độ phân giải lớn nhất mà bộ mã hoá H.264 của máy nhận được. */
    fun maxResolution(): String = try {
      var best = 0
      for (info in MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos) {
        if (!info.isEncoder || info.supportedTypes.none { it.equals(MediaFormat.MIMETYPE_VIDEO_AVC, true) }) continue
        val caps = info.getCapabilitiesForType(MediaFormat.MIMETYPE_VIDEO_AVC).videoCapabilities ?: continue
        for (s in intArrayOf(2160, 1440, 1080, 720, 480)) {
          val long = s * 16 / 9
          if (caps.isSizeSupported(s, long) || caps.isSizeSupported(long, s)) {
            best = max(best, s)
            break
          }
        }
      }
      when {
        best >= 2160 -> "2160p"
        best >= 1440 -> "1440p"
        best >= 1080 -> "1080p"
        best >= 720 -> "720p"
        else -> "480p"
      }
    } catch (_: Exception) {
      "1080p"
    }
  }
}
