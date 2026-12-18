package vn.namapp.editvideo.ai

import android.content.Context
import android.util.Log
import com.google.android.gms.tasks.Tasks
import com.google.android.gms.tflite.client.TfLiteInitializationOptions
import com.google.android.gms.tflite.gpu.support.TfLiteGpu
import com.google.android.gms.tflite.java.TfLite
import org.tensorflow.lite.InterpreterApi
import org.tensorflow.lite.InterpreterApi.Options.TfLiteRuntime
import org.tensorflow.lite.gpu.GpuDelegateFactory
import java.io.FileInputStream
import java.io.IOException
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.MappedByteBuffer
import java.nio.channels.FileChannel
import java.util.concurrent.TimeUnit

/**
 * Bộ chạy TensorFlow Lite lấy từ Google Play services (không gộp .so vào APK). Mô hình nằm trong
 * `assets/ai-vision/` của module này.
 *
 * - [init] một lần cho cả app: hỏi Play services có GPU delegate không, rồi khởi động bộ chạy. Máy không có Play services
 *   (hoặc bộ chạy chưa tải được) thì ném MODEL_NOT_READY.
 * - [open] tạo bộ chạy cho một mô hình, ưu tiên GPU khi được hỏi và máy hỗ trợ; tạo GPU lỗi thì lùi về CPU 4 luồng.
 */
object Tflite {
  private const val TAG = "AiVision"
  const val DIR = "ai-vision"

  @Volatile private var ready = false
  @Volatile private var gpu = false
  private val lock = Any()

  /** Khởi động bộ chạy (chờ tối đa 60 giây lần đầu). Gọi trên luồng nền. */
  fun init(context: Context) {
    if (ready) return
    synchronized(lock) {
      if (ready) return
      gpu = try {
        Tasks.await(TfLiteGpu.isGpuDelegateAvailable(context), 20, TimeUnit.SECONDS)
      } catch (_: Throwable) {
        false
      }
      try {
        val opts = TfLiteInitializationOptions.builder().setEnableGpuDelegateSupport(gpu).build()
        Tasks.await(TfLite.initialize(context, opts), 60, TimeUnit.SECONDS)
      } catch (t: Throwable) {
        if (!gpu) throw AiFailure("MODEL_NOT_READY", "Bộ chạy AI của Google Play chưa sẵn sàng", t)
        // GPU lỗi: thử lại chỉ CPU.
        gpu = false
        try {
          Tasks.await(TfLite.initialize(context), 60, TimeUnit.SECONDS)
        } catch (t2: Throwable) {
          throw AiFailure("MODEL_NOT_READY", "Bộ chạy AI của Google Play chưa sẵn sàng", t2)
        }
      }
      ready = true
    }
  }

  val gpuAvailable: Boolean
    get() = gpu

  /** Đọc mô hình trong assets: mmap khi file không nén, không thì chép ra bộ nhớ trực tiếp. */
  fun model(context: Context, name: String): ByteBuffer {
    val path = "$DIR/$name"
    try {
      context.assets.openFd(path).use { fd ->
        FileInputStream(fd.fileDescriptor).use { input ->
          val mapped: MappedByteBuffer =
            input.channel.map(FileChannel.MapMode.READ_ONLY, fd.startOffset, fd.declaredLength)
          return mapped
        }
      }
    } catch (_: IOException) {
      // File bị nén trong APK: đọc hết ra bộ nhớ.
    }
    val bytes = try {
      context.assets.open(path).use { it.readBytes() }
    } catch (t: IOException) {
      throw AiFailure("MODEL_NOT_READY", "Thiếu mô hình $name", t)
    }
    return ByteBuffer.allocateDirect(bytes.size).order(ByteOrder.nativeOrder()).apply {
      put(bytes)
      rewind()
    }
  }

  /** Bộ chạy cho mô hình [name]. [preferGpu] chỉ dùng khi máy có GPU delegate. Nhớ close() sau khi dùng. */
  fun open(context: Context, name: String, preferGpu: Boolean, threads: Int = 4): Runner {
    init(context)
    val buf = model(context, name)
    if (preferGpu && gpu) {
      try {
        val o = InterpreterApi.Options()
          .setRuntime(TfLiteRuntime.FROM_SYSTEM_ONLY)
          .addDelegateFactory(GpuDelegateFactory())
        return Runner(InterpreterApi.create(buf, o), true)
      } catch (t: Throwable) {
        Log.w(TAG, "GPU không nhận mô hình $name, chạy CPU", t)
      }
    }
    val o = InterpreterApi.Options()
      .setRuntime(TfLiteRuntime.FROM_SYSTEM_ONLY)
      .setNumThreads(threads)
    return try {
      Runner(InterpreterApi.create(buf, o), false)
    } catch (t: Throwable) {
      throw AiFailure("MODEL_NOT_READY", "Không mở được mô hình $name", t)
    }
  }

  class Runner(val api: InterpreterApi, val onGpu: Boolean) : AutoCloseable {
    override fun close() {
      try {
        api.close()
      } catch (_: Throwable) {
        // không sao
      }
    }
  }

  /** Bộ đệm float trực tiếp (thứ tự byte của máy) cho [n] số. */
  fun floats(n: Int): ByteBuffer = ByteBuffer.allocateDirect(n * 4).order(ByteOrder.nativeOrder())
}
