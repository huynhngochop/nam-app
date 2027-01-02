package vn.namapp.editvideo.speech

import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.io.InputStream
import java.net.ConnectException
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL
import java.net.UnknownHostException
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Tải mô hình phụ đề (~57 MB) vào bộ nhớ riêng của app, chỉ khi người dùng bấm tải.
 *
 * - Ghi vào `<tên>.part`, tải tiếp được bằng HTTP Range khi mất mạng hay bị huỷ.
 * - Xong thì kiểm tra: đúng số byte máy chủ báo, nằm trong khoảng dung lượng hẹn trước, đầu file là mô hình ggml,
 *   SHA-256 khớp (khi có mã băm), rồi mới đổi tên thành file thật. Có file thật nghĩa là mô hình đã sẵn sàng.
 * - Tự theo chuyển hướng (Hugging Face chuyển sang CDN), chỉ nhận https.
 */
class ModelDownloader(private val dir: File) {
  data class Spec(
    /** Đường dẫn mô hình gộp sẵn trong assets của APK (SpeechModule dùng bản này trước). */
    val assetPath: String?,
    val url: String,
    val fileName: String,
    val minBytes: Long,
    val maxBytes: Long,
    val sha256: String?,
  )

  fun modelFile(spec: Spec) = File(dir, spec.fileName)

  private fun partFile(spec: Spec) = File(dir, spec.fileName + ".part")

  fun isReady(spec: Spec): Boolean {
    val f = modelFile(spec)
    return f.isFile && f.length() in spec.minBytes..spec.maxBytes
  }

  fun status(spec: Spec): Map<String, Any> {
    val f = modelFile(spec)
    val ready = isReady(spec)
    val part = partFile(spec)
    return mapOf(
      "ready" to ready,
      "sizeBytes" to (if (ready) f.length() else spec.maxBytes).toDouble(),
      "partialBytes" to (if (part.isFile) part.length() else 0L).toDouble(),
    )
  }

  fun delete(spec: Spec) {
    modelFile(spec).delete()
    partFile(spec).delete()
  }

  fun download(spec: Spec, cancel: AtomicBoolean, onProgress: (received: Long, total: Long) -> Unit): File {
    if (!spec.url.startsWith("https://")) throw SpeechFailure("DOWNLOAD_FAILED", "Địa chỉ tải không an toàn")
    if (isReady(spec)) return modelFile(spec)
    dir.mkdirs()
    var attempts = 0
    while (true) {
      try {
        val done = downloadOnce(spec, cancel, onProgress)
        verify(spec, done)
        val target = modelFile(spec)
        target.delete()
        if (!done.renameTo(target)) throw SpeechFailure("DOWNLOAD_FAILED", "Không lưu được mô hình")
        return target
      } catch (e: SpeechFailure) {
        throw e
      } catch (e: IOException) {
        if (cancel.get()) throw SpeechFailure("CANCELLED", "Đã dừng tải")
        attempts++
        // Mất mạng giữa chừng: thử lại tối đa 3 lần, tải tiếp từ chỗ dừng.
        if (attempts >= 3) {
          val code = when (e) {
            is UnknownHostException, is ConnectException, is SocketTimeoutException -> "NO_NETWORK"
            else -> "DOWNLOAD_FAILED"
          }
          throw SpeechFailure(code, e.message ?: "Lỗi mạng", e)
        }
        Thread.sleep(1500L * attempts)
      }
    }
  }

  private fun open(url: String, from: Long): HttpURLConnection {
    var current = URL(url)
    repeat(6) {
      if (current.protocol != "https") throw SpeechFailure("DOWNLOAD_FAILED", "Địa chỉ tải không an toàn")
      val c = current.openConnection() as HttpURLConnection
      c.instanceFollowRedirects = false
      c.connectTimeout = 20_000
      c.readTimeout = 30_000
      c.setRequestProperty("User-Agent", "EditVideo-Android")
      c.setRequestProperty("Accept-Encoding", "identity")
      if (from > 0) c.setRequestProperty("Range", "bytes=$from-")
      val code = c.responseCode
      if (code in 300..399 && code != 304) {
        val loc = c.getHeaderField("Location") ?: throw IOException("Chuyển hướng thiếu địa chỉ")
        c.disconnect()
        current = URL(current, loc)
        return@repeat
      }
      return c
    }
    throw SpeechFailure("DOWNLOAD_FAILED", "Chuyển hướng quá nhiều lần")
  }

  private fun downloadOnce(spec: Spec, cancel: AtomicBoolean, onProgress: (Long, Long) -> Unit): File {
    val part = partFile(spec)
    var have = if (part.isFile) part.length() else 0L
    if (have > spec.maxBytes) {
      part.delete()
      have = 0L
    }
    val free = dir.usableSpace
    if (free in 1 until (spec.maxBytes - have + 20L * 1024 * 1024)) {
      throw SpeechFailure("NO_SPACE", "Máy không đủ chỗ trống để tải mô hình")
    }

    val conn = open(spec.url, have)
    try {
      val code = conn.responseCode
      val total: Long
      val append: Boolean
      when (code) {
        HttpURLConnection.HTTP_PARTIAL -> {
          val range = conn.getHeaderField("Content-Range") ?: ""
          val start = Regex("bytes (\\d+)-").find(range)?.groupValues?.get(1)?.toLongOrNull() ?: -1L
          total = range.substringAfter('/', "").toLongOrNull() ?: -1L
          append = true
          if (start != have) throw IOException("Máy chủ trả sai đoạn")
        }
        HttpURLConnection.HTTP_OK -> {
          total = conn.contentLengthLong
          append = false
          have = 0L
        }
        416 -> {
          // Đã tải đủ từ trước.
          if (have in spec.minBytes..spec.maxBytes) return part
          part.delete()
          throw IOException("Khoảng tải không hợp lệ")
        }
        else -> throw SpeechFailure("DOWNLOAD_FAILED", "Máy chủ trả mã $code")
      }
      if (total > 0 && total !in spec.minBytes..spec.maxBytes) {
        throw SpeechFailure("BAD_MODEL", "Dung lượng mô hình không đúng ($total byte)")
      }

      val input: InputStream = conn.inputStream
      FileOutputStream(part, append).use { out ->
        input.use { inp ->
          val buf = ByteArray(256 * 1024)
          var received = have
          var lastReport = 0L
          onProgress(received, total)
          while (true) {
            if (cancel.get()) throw SpeechFailure("CANCELLED", "Đã dừng tải")
            val n = inp.read(buf)
            if (n < 0) break
            out.write(buf, 0, n)
            received += n
            if (received > spec.maxBytes) throw SpeechFailure("BAD_MODEL", "File tải về lớn hơn dự kiến")
            val now = System.currentTimeMillis()
            if (now - lastReport > 250) {
              lastReport = now
              onProgress(received, total)
            }
          }
          onProgress(received, total)
          if (total > 0 && received != total) throw IOException("Tải thiếu dữ liệu")
        }
      }
      return part
    } finally {
      conn.disconnect()
    }
  }

  private fun verify(spec: Spec, file: File) {
    val len = file.length()
    if (len !in spec.minBytes..spec.maxBytes) {
      file.delete()
      throw SpeechFailure("BAD_MODEL", "Dung lượng mô hình không đúng ($len byte)")
    }
    // Mô hình ggml của whisper.cpp mở đầu bằng số 0x67676d6c (little-endian: "lmgg").
    val head = ByteArray(4)
    FileInputStream(file).use { if (it.read(head) != 4) throw SpeechFailure("BAD_MODEL", "File mô hình hỏng") }
    if (!(head[0] == 0x6c.toByte() && head[1] == 0x6d.toByte() && head[2] == 0x67.toByte() && head[3] == 0x67.toByte())) {
      file.delete()
      throw SpeechFailure("BAD_MODEL", "File tải về không phải mô hình nhận giọng")
    }
    val want = spec.sha256?.lowercase()
    if (!want.isNullOrEmpty()) {
      val md = MessageDigest.getInstance("SHA-256")
      FileInputStream(file).use { inp ->
        val buf = ByteArray(1024 * 1024)
        while (true) {
          val n = inp.read(buf)
          if (n < 0) break
          md.update(buf, 0, n)
        }
      }
      val got = md.digest().joinToString("") { "%02x".format(it) }
      if (got != want) {
        file.delete()
        throw SpeechFailure("CHECKSUM_MISMATCH", "Mã kiểm tra của mô hình không khớp")
      }
    }
  }
}
