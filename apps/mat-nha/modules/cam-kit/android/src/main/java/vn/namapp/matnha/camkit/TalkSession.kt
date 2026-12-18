package vn.namapp.matnha.camkit

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.io.OutputStream
import java.net.InetSocketAddress
import java.net.Socket
import java.net.URI
import java.net.URLDecoder
import java.security.MessageDigest
import kotlin.random.Random

/**
 * Đàm thoại hai chiều theo chuẩn ONVIF backchannel (Profile S/T), không cần SDK của hãng:
 * mở một phiên RTSP riêng với header `Require: www.onvif.org/ver20/backchannel`, tìm track âm thanh
 * `a=sendonly` trong SDP, SETUP qua TCP (interleaved), PLAY, rồi gửi tiếng micro mã hoá G.711 (PCMU/PCMA,
 * 8 kHz) trong gói RTP 20 ms. Nguồn micro VOICE_COMMUNICATION có khử vọng của máy.
 */
class TalkSession(
  private val url: String,
  private val onState: (String, String?, String?) -> Unit,
) {
  private var socket: Socket? = null
  private var out: OutputStream? = null
  private var input: BufferedInputStream? = null
  private var cseq = 1
  private var session: String? = null
  private var authHeader: String? = null
  private var challenge: Map<String, String>? = null
  private var basic = false
  private val user: String
  private val pass: String
  private val baseUrl: String
  @Volatile private var running = false
  private var recorder: AudioRecord? = null
  private var sender: Thread? = null

  init {
    val u = URI(url)
    val info = u.rawUserInfo
    val (us, ps) = if (info == null) "" to "" else {
      val i = info.indexOf(':')
      if (i < 0) dec(info) to "" else dec(info.substring(0, i)) to dec(info.substring(i + 1))
    }
    user = us
    pass = ps
    baseUrl = url.replace(Regex("^([a-zA-Z]+://)[^@/]*@"), "$1")
  }

  private fun dec(s: String) = try {
    URLDecoder.decode(s, "UTF-8")
  } catch (_: Throwable) {
    s
  }

  data class Track(val control: String, val payload: Int, val codec: String)

  /** Hỏi camera có kênh nói không (chỉ OPTIONS + DESCRIBE rồi đóng). */
  fun probe(): Track? {
    try {
      connect()
      return describe()
    } finally {
      close()
    }
  }

  fun start() {
    Thread {
      try {
        onState("connecting", null, null)
        connect()
        val track = describe() ?: throw TalkError("UNSUPPORTED", "Camera không có loa hoặc chưa bật đàm thoại ONVIF")
        val setup = request("SETUP", track.control, mapOf("Transport" to "RTP/AVP/TCP;unicast;interleaved=0-1"))
        session = setup.headers["session"]?.substringBefore(';')?.trim()
        val channel = Regex("interleaved=(\\d+)").find(setup.headers["transport"] ?: "")?.groupValues?.get(1)?.toInt() ?: 0
        request("PLAY", baseUrl, mapOf("Range" to "npt=0.000-"))
        running = true
        startReader()
        startSender(track, channel)
        onState("talking", null, null)
      } catch (e: TalkError) {
        onState("error", e.code, e.message)
        stop()
      } catch (t: Throwable) {
        onState("error", "NETWORK", t.message ?: "Không kết nối được camera")
        stop()
      }
    }.start()
  }

  fun stop() {
    val was = running
    running = false
    try {
      recorder?.stop()
    } catch (_: Throwable) {
    }
    recorder?.release()
    recorder = null
    if (was && session != null) {
      try {
        send("TEARDOWN", baseUrl, emptyMap())
      } catch (_: Throwable) {
      }
    }
    close()
    if (was) onState("stopped", null, null)
  }

  private fun connect() {
    val u = URI(baseUrl)
    val s = Socket()
    s.connect(InetSocketAddress(u.host, if (u.port > 0) u.port else 554), 6000)
    s.soTimeout = 8000
    s.tcpNoDelay = true
    socket = s
    out = s.getOutputStream()
    input = BufferedInputStream(s.getInputStream())
    request("OPTIONS", baseUrl, emptyMap())
  }

  private fun close() {
    try {
      socket?.close()
    } catch (_: Throwable) {
    }
    socket = null
  }

  private fun describe(): Track? {
    val r = request("DESCRIBE", baseUrl, mapOf("Accept" to "application/sdp"))
    val base = (r.headers["content-base"] ?: baseUrl).let { if (it.endsWith("/")) it else "$it/" }
    return parseBackchannel(r.body, base)
  }

  // ------------------------------------------------------------------ RTSP

  class Resp(val status: Int, val headers: Map<String, String>, val body: String)
  class TalkError(val code: String, msg: String) : Exception(msg)

  private fun request(method: String, target: String, headers: Map<String, String>): Resp {
    var r = send(method, target, headers)
    if (r.status == 401 && (user.isNotEmpty() || pass.isNotEmpty())) {
      val h = r.headers["www-authenticate"] ?: ""
      if (h.startsWith("Digest", ignoreCase = true)) {
        challenge = parseChallenge(h)
        basic = false
      } else {
        basic = true
      }
      r = send(method, target, headers)
    }
    when {
      r.status == 401 -> throw TalkError("AUTH", "Sai tài khoản hoặc mật khẩu camera")
      r.status == 551 || r.status == 405 || (method == "SETUP" && r.status in 400..499) ->
        throw TalkError("UNSUPPORTED", "Camera không hỗ trợ đàm thoại qua ONVIF")
      r.status >= 400 -> throw TalkError("NETWORK", "Camera trả lỗi RTSP ${r.status}")
    }
    return r
  }

  @Synchronized
  private fun send(method: String, target: String, headers: Map<String, String>): Resp {
    val sb = StringBuilder("$method $target RTSP/1.0\r\nCSeq: ${cseq++}\r\nUser-Agent: MatNha\r\n")
    sb.append("Require: www.onvif.org/ver20/backchannel\r\n")
    session?.let { sb.append("Session: $it\r\n") }
    authorization(method, target)?.let { sb.append("Authorization: $it\r\n") }
    headers.forEach { (k, v) -> sb.append("$k: $v\r\n") }
    sb.append("\r\n")
    out!!.write(sb.toString().toByteArray(Charsets.UTF_8))
    out!!.flush()
    if (method == "TEARDOWN") return Resp(200, emptyMap(), "")
    return readResponse()
  }

  private fun authorization(method: String, target: String): String? {
    if (user.isEmpty() && pass.isEmpty()) return null
    if (basic) return "Basic " + android.util.Base64.encodeToString("$user:$pass".toByteArray(), android.util.Base64.NO_WRAP)
    val ch = challenge ?: return null
    val realm = ch["realm"] ?: ""
    val nonce = ch["nonce"] ?: ""
    val ha1 = md5("$user:$realm:$pass")
    val ha2 = md5("$method:$target")
    val resp = md5("$ha1:$nonce:$ha2")
    return "Digest username=\"$user\", realm=\"$realm\", nonce=\"$nonce\", uri=\"$target\", response=\"$resp\""
  }

  /** Đọc một phản hồi RTSP; bỏ qua khung nhị phân interleaved ($) chen giữa. */
  private fun readResponse(): Resp {
    val inp = input!!
    while (true) {
      inp.mark(1)
      val b = inp.read()
      if (b < 0) throw TalkError("NETWORK", "Camera đóng kết nối")
      if (b == '$'.code) {
        skipFrame(inp)
        continue
      }
      inp.reset()
      break
    }
    val status = readLine(inp).let { Regex("RTSP/1\\.0\\s+(\\d+)").find(it)?.groupValues?.get(1)?.toInt() ?: 0 }
    val headers = HashMap<String, String>()
    while (true) {
      val line = readLine(inp)
      if (line.isEmpty()) break
      val i = line.indexOf(':')
      if (i > 0) headers[line.substring(0, i).trim().lowercase()] = line.substring(i + 1).trim()
    }
    val len = headers["content-length"]?.toIntOrNull() ?: 0
    val body = if (len > 0) String(readN(inp, len), Charsets.UTF_8) else ""
    return Resp(status, headers, body)
  }

  private fun skipFrame(inp: InputStream) {
    inp.read()
    val len = (inp.read() shl 8) or inp.read()
    readN(inp, len)
  }

  private fun readLine(inp: InputStream): String {
    val bo = ByteArrayOutputStream()
    while (true) {
      val c = inp.read()
      if (c < 0) break
      if (c == '\n'.code) break
      if (c != '\r'.code) bo.write(c)
    }
    return bo.toString("UTF-8")
  }

  private fun readN(inp: InputStream, n: Int): ByteArray {
    val buf = ByteArray(n)
    var off = 0
    while (off < n) {
      val r = inp.read(buf, off, n - off)
      if (r < 0) break
      off += r
    }
    return buf
  }

  /** Luồng đọc: bỏ mọi dữ liệu camera gửi về (RTCP, hình nếu có); gửi GET_PARAMETER mỗi 25 giây giữ phiên. */
  private fun startReader() {
    Thread {
      var lastKeep = System.currentTimeMillis()
      val inp = input ?: return@Thread
      socket?.soTimeout = 1000
      while (running) {
        try {
          val b = inp.read()
          if (b < 0) break
          if (b == '$'.code) skipFrame(inp)
        } catch (_: java.net.SocketTimeoutException) {
          // không có gì: tiếp
        } catch (_: Throwable) {
          break
        }
        if (System.currentTimeMillis() - lastKeep > 25_000) {
          lastKeep = System.currentTimeMillis()
          try {
            writeRaw("GET_PARAMETER $baseUrl RTSP/1.0\r\nCSeq: ${cseq++}\r\nSession: $session\r\n" +
              (authorization("GET_PARAMETER", baseUrl)?.let { "Authorization: $it\r\n" } ?: "") + "\r\n")
          } catch (_: Throwable) {
            break
          }
        }
      }
      if (running) {
        onState("error", "NETWORK", "Mất kết nối với camera")
        stop()
      }
    }.start()
  }

  @Synchronized
  private fun writeRaw(s: String) {
    out!!.write(s.toByteArray(Charsets.UTF_8))
    out!!.flush()
  }

  @Synchronized
  private fun writeFrame(channel: Int, rtp: ByteArray, len: Int) {
    val o = out ?: return
    o.write(byteArrayOf('$'.code.toByte(), channel.toByte(), (len shr 8).toByte(), len.toByte()))
    o.write(rtp, 0, len)
    o.flush()
  }

  @SuppressLint("MissingPermission")
  private fun startSender(track: Track, channel: Int) {
    val rate = 8000
    val min = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
    val rec = AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION, rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(min, 3200))
    if (rec.state != AudioRecord.STATE_INITIALIZED) {
      rec.release()
      throw TalkError("MIC", "Không mở được micro")
    }
    recorder = rec
    rec.startRecording()
    sender = Thread {
      val pcm = ShortArray(160)
      val pkt = ByteArray(12 + 160)
      var seq = Random.nextInt(0, 65535)
      var ts = Random.nextInt()
      val ssrc = Random.nextInt()
      var first = true
      val alaw = track.codec == "PCMA"
      while (running) {
        var got = 0
        while (got < 160 && running) {
          val n = rec.read(pcm, got, 160 - got)
          if (n <= 0) break
          got += n
        }
        if (!running || got < 160) break
        pkt[0] = 0x80.toByte()
        pkt[1] = ((if (first) 0x80 else 0) or (track.payload and 0x7f)).toByte()
        pkt[2] = (seq shr 8).toByte()
        pkt[3] = seq.toByte()
        pkt[4] = (ts ushr 24).toByte()
        pkt[5] = (ts ushr 16).toByte()
        pkt[6] = (ts ushr 8).toByte()
        pkt[7] = ts.toByte()
        pkt[8] = (ssrc ushr 24).toByte()
        pkt[9] = (ssrc ushr 16).toByte()
        pkt[10] = (ssrc ushr 8).toByte()
        pkt[11] = ssrc.toByte()
        for (i in 0 until 160) pkt[12 + i] = if (alaw) G711.alaw(pcm[i].toInt()) else G711.ulaw(pcm[i].toInt())
        try {
          writeFrame(channel, pkt, pkt.size)
        } catch (_: Throwable) {
          break
        }
        first = false
        seq = (seq + 1) and 0xffff
        ts += 160
      }
    }.also { it.start() }
  }

  companion object {
    fun md5(s: String): String =
      MessageDigest.getInstance("MD5").digest(s.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }

    fun parseChallenge(h: String): Map<String, String> {
      val out = HashMap<String, String>()
      Regex("([a-zA-Z0-9_-]+)\\s*=\\s*(?:\"([^\"]*)\"|([^,\\s]+))").findAll(h.removePrefix("Digest").trim()).forEach {
        out[it.groupValues[1].lowercase()] = it.groupValues[2].ifEmpty { it.groupValues[3] }
      }
      return out
    }

    /** Tìm track âm thanh gửi lên camera (a=sendonly) có mã PCMU/PCMA trong SDP. */
    fun parseBackchannel(sdp: String, base: String): Track? {
      val sections = sdp.replace("\r\n", "\n").split("\nm=").drop(1).map { "m=$it" }
      for (sec in sections) {
        val lines = sec.lines()
        val m = lines.first()
        if (!m.startsWith("m=audio")) continue
        if (lines.none { it.trim() == "a=sendonly" }) continue
        val formats = m.split(" ").drop(3).mapNotNull { it.trim().toIntOrNull() }
        val maps = lines.mapNotNull { Regex("a=rtpmap:(\\d+)\\s+([A-Za-z0-9-]+)/(\\d+)").find(it) }
          .associate { it.groupValues[1].toInt() to it.groupValues[2].uppercase() }
        val pick = formats.firstOrNull { f ->
          val name = maps[f] ?: when (f) { 0 -> "PCMU"; 8 -> "PCMA"; else -> "" }
          name == "PCMU" || name == "PCMA"
        } ?: continue
        val codec = maps[pick] ?: if (pick == 0) "PCMU" else "PCMA"
        val ctl = lines.firstOrNull { it.startsWith("a=control:") }?.removePrefix("a=control:")?.trim() ?: continue
        val control = if (ctl.startsWith("rtsp://", ignoreCase = true)) ctl else base + ctl.removePrefix("/")
        return Track(control, pick, codec)
      }
      return null
    }
  }
}

/** Mã hoá G.711 (μ-law, A-law) từ PCM 16 bit. */
object G711 {
  fun ulaw(sample: Int): Byte {
    var s = sample
    val sign = if (s < 0) 0x80 else 0
    if (s < 0) s = -s
    if (s > 32635) s = 32635
    s += 0x84
    var exp = 7
    var mask = 0x4000
    while (exp > 0 && (s and mask) == 0) {
      exp--
      mask = mask shr 1
    }
    val mant = (s shr (exp + 3)) and 0x0f
    return (sign or (exp shl 4) or mant).inv().toByte()
  }

  fun alaw(sample: Int): Byte {
    var s = sample
    val sign = if (s >= 0) 0x80 else 0
    if (s < 0) s = -s - 1
    if (s > 32767) s = 32767
    val out: Int = if (s < 256) {
      s shr 4
    } else {
      var exp = 7
      var mask = 0x4000
      while (exp > 1 && (s and mask) == 0) {
        exp--
        mask = mask shr 1
      }
      (exp shl 4) or ((s shr (exp + 3)) and 0x0f)
    }
    return ((out or sign) xor 0x55).toByte()
  }
}
