package vn.namapp.editvideo.speech

import java.io.File

/** Lỗi có mã để JS hiểu (khớp SpeechErrorCode trong src/speech/types.ts). */
class SpeechFailure(val code: String, message: String, cause: Throwable? = null) : Exception(message, cause)

/**
 * Cầu nối JNI tới whisper.cpp (src/main/cpp). Máy ARMv8.2 trở lên (có fp16 và dotprod) nạp bản `evwhisper_v82`
 * nhanh hơn; máy khác nạp `evwhisper`.
 */
object WhisperBridge {
  /** Báo tiến độ 0..99 từ native (gọi trên chính luồng đang nhận giọng). */
  interface ProgressListener {
    fun onProgress(percent: Int)
  }

  @Volatile
  private var loaded = false

  @Synchronized
  fun load() {
    if (loaded) return
    val fast = supportsArmV82()
    try {
      if (fast) {
        try {
          System.loadLibrary("evwhisper_v82")
          loaded = true
          return
        } catch (_: UnsatisfiedLinkError) {
          // rơi xuống bản thường
        }
      }
      System.loadLibrary("evwhisper")
      loaded = true
    } catch (t: UnsatisfiedLinkError) {
      throw SpeechFailure("NATIVE_LOAD_FAILED", "Không nạp được bộ nhận giọng trên máy này", t)
    }
  }

  /** arm64 có fp16 số học (asimdhp) và dotprod (asimddp): đọc cờ trong /proc/cpuinfo. */
  private fun supportsArmV82(): Boolean {
    val abi = android.os.Build.SUPPORTED_ABIS.firstOrNull() ?: return false
    if (abi != "arm64-v8a") return false
    return try {
      val features = File("/proc/cpuinfo").readLines()
        .filter { it.startsWith("Features") }
        .flatMap { it.substringAfter(':').trim().split(' ') }
        .toSet()
      "asimdhp" in features && "asimddp" in features
    } catch (_: Throwable) {
      false
    }
  }

  @JvmStatic
  external fun nativeInit(modelPath: String): Long

  /** Nạp mô hình từ đoạn [offset, offset + length) của fd (mô hình không nén trong APK). Đọc hết rồi mới trả về. */
  @JvmStatic
  external fun nativeInitFd(fd: Int, offset: Long, length: Long): Long

  @JvmStatic
  external fun nativeRelease(handle: Long)

  @JvmStatic
  external fun nativeCancel(handle: Long)

  /** JSON UTF-8 (xem ev_whisper.h), null khi bị huỷ. Lỗi thì ném IllegalStateException. */
  @JvmStatic
  external fun nativeTranscribe(
    handle: Long,
    pcmPath: String,
    language: String,
    threads: Int,
    windowSec: Int,
    listener: ProgressListener?,
  ): ByteArray?
}
