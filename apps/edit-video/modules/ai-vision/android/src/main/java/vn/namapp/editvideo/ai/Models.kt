package vn.namapp.editvideo.ai

import android.content.Context
import com.google.android.gms.common.api.OptionalModuleApi
import com.google.android.gms.common.moduleinstall.InstallStatusListener
import com.google.android.gms.common.moduleinstall.ModuleInstall
import com.google.android.gms.common.moduleinstall.ModuleInstallRequest
import com.google.android.gms.common.moduleinstall.ModuleInstallStatusUpdate
import com.google.android.gms.common.moduleinstall.ModuleInstallStatusUpdate.InstallState.STATE_CANCELED
import com.google.android.gms.common.moduleinstall.ModuleInstallStatusUpdate.InstallState.STATE_COMPLETED
import com.google.android.gms.common.moduleinstall.ModuleInstallStatusUpdate.InstallState.STATE_FAILED
import com.google.android.gms.tasks.Tasks
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Bộ nhận diện của Google (tìm mặt, tách người) nằm trong Google Play services, không nằm trong APK. App không khai báo
 * tải sẵn lúc cài; chỉ tải khi người dùng mở công cụ AI, qua ModuleInstallClient (có tiến độ).
 *
 * Máy không trả lời được (không có Play services, bản cũ) thì trạng thái là "unknown": cứ chạy, ML Kit tự tải ở lần đầu
 * và báo MODEL_NOT_READY nếu chưa xong.
 */
object Models {
  /** Mỗi tên ('face', 'segment') ứng với một ứng dụng khách ML Kit. Đổi kiểu sang OptionalModuleApi khi chạy. */
  fun status(context: Context, clients: Map<String, Any>): Map<String, String> {
    val install = ModuleInstall.getClient(context)
    val out = HashMap<String, String>()
    for ((name, client) in clients) {
      val api = client as? OptionalModuleApi
      out[name] = if (api == null) {
        "unknown"
      } else {
        try {
          val r = Tasks.await(install.areModulesAvailable(api), 20, TimeUnit.SECONDS)
          if (r.areModulesAvailable()) "ready" else "missing"
        } catch (_: Throwable) {
          "unknown"
        }
      }
    }
    return out
  }

  /**
   * Tải các bộ còn thiếu, chờ tới khi xong (tối đa 15 phút), báo tiến độ 0..100 qua [onProgress].
   * Trả true khi đã sẵn sàng. Lỗi tải (mất mạng, người dùng huỷ) thì ném MODEL_DOWNLOAD_FAILED.
   */
  fun ensure(context: Context, clients: List<Any>, onProgress: (Int) -> Unit): Boolean {
    val apis = clients.mapNotNull { it as? OptionalModuleApi }
    if (apis.isEmpty()) return true
    val install = ModuleInstall.getClient(context)
    val available = try {
      Tasks.await(install.areModulesAvailable(*apis.toTypedArray()), 20, TimeUnit.SECONDS).areModulesAvailable()
    } catch (_: Throwable) {
      // Play services không trả lời: để ML Kit tự tải ở lần chạy đầu.
      return true
    }
    if (available) return true

    val done = CountDownLatch(1)
    var failed = false
    val listener = object : InstallStatusListener {
      override fun onInstallStatusUpdated(update: ModuleInstallStatusUpdate) {
        val info = update.progressInfo
        if (info != null && info.totalBytesToDownload > 0) {
          onProgress((info.bytesDownloaded * 100 / info.totalBytesToDownload).toInt().coerceIn(0, 100))
        }
        when (update.installState) {
          STATE_COMPLETED -> done.countDown()
          STATE_FAILED, STATE_CANCELED -> {
            failed = true
            done.countDown()
          }
          else -> Unit
        }
      }
    }
    val builder = ModuleInstallRequest.newBuilder()
    for (api in apis) builder.addApi(api)
    val request = builder.setListener(listener).build()
    try {
      val response = Tasks.await(install.installModules(request), 60, TimeUnit.SECONDS)
      if (response.areModulesAlreadyInstalled()) {
        onProgress(100)
        return true
      }
      onProgress(0)
      val finished = done.await(15, TimeUnit.MINUTES)
      if (!finished || failed) throw AiFailure("MODEL_DOWNLOAD_FAILED", "Tải bộ nhận diện không thành công")
      onProgress(100)
      return true
    } catch (t: AiFailure) {
      throw t
    } catch (t: Throwable) {
      throw AiFailure("MODEL_DOWNLOAD_FAILED", t.message ?: "Tải bộ nhận diện không thành công", t)
    } finally {
      try {
        install.unregisterListener(listener)
      } catch (_: Throwable) {
        // không sao
      }
    }
  }
}
