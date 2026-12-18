package vn.namapp.matnha.camkit

import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString
import okio.ByteString.Companion.toByteString
import org.json.JSONObject
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

/**
 * Xem từ xa qua Hub mà không cần WebRTC (APK không nặng thêm): đường hầm TCP qua relay WebSocket.
 *
 *  Máy xem: ExoPlayer ─RTSP/TCP→ 127.0.0.1:cổng (ViewTunnel) ─WS→ relay ─WS→ Hub (HubTunnel) ─TCP→ camera:554
 *
 * Relay chỉ chuyển byte, không đọc RTSP; tài khoản camera đi đầu-cuối trong RTSP. Phòng (room) =
 * sha256(mã chia sẻ + ":relay"), nên chỉ người có mã chia sẻ mới vào được. Hub chỉ mở kết nối tới đúng
 * địa chỉ camera nó đang quản lý (allowed), không cho đi tới máy khác trong mạng nhà.
 */
private val client: OkHttpClient by lazy {
  OkHttpClient.Builder()
    .pingInterval(20, TimeUnit.SECONDS)
    .readTimeout(0, TimeUnit.MILLISECONDS)
    .connectTimeout(10, TimeUnit.SECONDS)
    .build()
}

private fun sidBytes(sid: Int) = byteArrayOf((sid ushr 24).toByte(), (sid ushr 16).toByte(), (sid ushr 8).toByte(), sid.toByte())

/** Phía Hub: một kết nối relay cho mỗi địa điểm đang chia sẻ (mỗi phòng). */
object HubTunnel {
  private val links = ConcurrentHashMap<String, HubLink>()

  /** rooms: phòng → các "ip:port" camera được phép. Phòng không còn trong danh sách thì đóng. */
  @Synchronized
  fun set(relay: String, rooms: Map<String, Set<String>>) {
    for ((room, link) in links) {
      if (room !in rooms || link.relay != relay) {
        link.stop()
        links.remove(room)
      }
    }
    for ((room, allowed) in rooms) {
      val cur = links[room]
      if (cur != null) cur.allowed = allowed
      else links[room] = HubLink(relay, room, allowed).also { it.start() }
    }
  }

  @Synchronized
  fun stopAll() {
    links.values.forEach { it.stop() }
    links.clear()
  }

  fun connectedRooms(): Int = links.values.count { it.connected }
}

private class HubLink(val relay: String, val room: String, @Volatile var allowed: Set<String>) {
  @Volatile private var ws: WebSocket? = null
  @Volatile private var stopped = false
  private val conns = ConcurrentHashMap<Int, Socket>()
  @Volatile var connected = false
    private set

  fun start() = connect()

  @Synchronized
  fun stop() {
    stopped = true
    ws?.close(1000, "stop")
    ws = null
    closeAll()
  }

  private fun closeAll() {
    conns.values.forEach { runCatching { it.close() } }
    conns.clear()
  }

  @Synchronized
  private fun connect() {
    if (stopped) return
    val req = Request.Builder().url("${relay.trimEnd('/')}/hub?room=$room").build()
    ws = client.newWebSocket(req, object : WebSocketListener() {
      override fun onOpen(webSocket: WebSocket, response: Response) {
        connected = true
      }

      override fun onMessage(webSocket: WebSocket, text: String) {
        val o = runCatching { JSONObject(text) }.getOrNull() ?: return
        val sid = o.optInt("sid")
        when (o.optString("t")) {
          "open" -> open(webSocket, sid, o.optString("host"), o.optInt("port", 554))
          "close" -> conns.remove(sid)?.let { runCatching { it.close() } }
        }
      }

      override fun onMessage(webSocket: WebSocket, bytes: ByteString) {
        if (bytes.size < 4) return
        val b = bytes.toByteArray()
        val sid = ((b[0].toInt() and 255) shl 24) or ((b[1].toInt() and 255) shl 16) or ((b[2].toInt() and 255) shl 8) or (b[3].toInt() and 255)
        val s = conns[sid] ?: return
        try {
          s.getOutputStream().write(b, 4, b.size - 4)
        } catch (_: Throwable) {
          conns.remove(sid)
          runCatching { s.close() }
          webSocket.send(JSONObject().put("t", "close").put("sid", sid).toString())
        }
      }

      override fun onClosed(webSocket: WebSocket, code: Int, reason: String) = retry(webSocket)

      override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) = retry(webSocket)
    })
  }

  private fun retry(old: WebSocket) {
    connected = false
    closeAll()
    if (ws !== old || stopped) return
    Thread {
      Thread.sleep(5000)
      synchronized(this) { if (ws === old && !stopped) connect() }
    }.start()
  }

  private fun open(webSocket: WebSocket, sid: Int, host: String, port: Int) {
    if ("$host:$port" !in allowed) {
      webSocket.send(JSONObject().put("t", "close").put("sid", sid).put("why", "not_allowed").toString())
      return
    }
    Thread {
      try {
        val s = Socket()
        s.connect(InetSocketAddress(host, port), 5000)
        s.tcpNoDelay = true
        conns[sid] = s
        webSocket.send(JSONObject().put("t", "ready").put("sid", sid).toString())
        val buf = ByteArray(32 * 1024)
        val inp = s.getInputStream()
        val head = sidBytes(sid)
        while (true) {
          val n = inp.read(buf)
          if (n < 0) break
          val frame = ByteArray(4 + n)
          System.arraycopy(head, 0, frame, 0, 4)
          System.arraycopy(buf, 0, frame, 4, n)
          // Hàng đợi gửi quá đầy (mạng về chậm): bỏ kết nối thay vì làm đầy bộ nhớ; ExoPlayer sẽ tự nối lại.
          if (webSocket.queueSize() > 8L * 1024 * 1024) break
          webSocket.send(frame.toByteString())
        }
      } catch (_: Throwable) {
        // camera không mở được / đóng
      }
      conns.remove(sid)?.let { runCatching { it.close() } }
      webSocket.send(JSONObject().put("t", "close").put("sid", sid).toString())
    }.start()
  }
}

/** Phía máy xem: một cổng 127.0.0.1 cho mỗi camera, mỗi kết nối vào là một luồng qua relay. */
object ViewTunnel {
  private class Entry(val server: ServerSocket, val key: String)
  private val servers = ConcurrentHashMap<String, Entry>()

  /** Trả cổng cục bộ để ExoPlayer kết nối (rtsp://127.0.0.1:cổng/…). Gọi lại với cùng tham số thì dùng lại. */
  fun open(relay: String, room: String, host: String, port: Int): Int {
    val key = "$relay|$room|$host|$port"
    servers[key]?.let { if (!it.server.isClosed) return it.server.localPort }
    val server = ServerSocket(0, 8, InetAddress.getByName("127.0.0.1"))
    servers[key] = Entry(server, key)
    Thread {
      while (!server.isClosed) {
        val local = try {
          server.accept()
        } catch (_: Throwable) {
          break
        }
        bridge(local, relay, room, host, port)
      }
    }.start()
    return server.localPort
  }

  fun closeAll() {
    servers.values.forEach { runCatching { it.server.close() } }
    servers.clear()
  }

  private fun bridge(local: Socket, relay: String, room: String, host: String, port: Int) {
    local.tcpNoDelay = true
    val url = "${relay.trimEnd('/')}/view?room=$room&host=$host&port=$port"
    val ready = Object()
    var ok = false
    val ws = client.newWebSocket(Request.Builder().url(url).build(), object : WebSocketListener() {
      override fun onMessage(webSocket: WebSocket, text: String) {
        val o = runCatching { JSONObject(text) }.getOrNull() ?: return
        when (o.optString("t")) {
          "ready" -> synchronized(ready) {
            ok = true
            ready.notifyAll()
          }
          "close" -> {
            runCatching { local.close() }
            webSocket.close(1000, null)
          }
        }
      }

      override fun onMessage(webSocket: WebSocket, bytes: ByteString) {
        try {
          local.getOutputStream().write(bytes.toByteArray())
        } catch (_: Throwable) {
          webSocket.close(1000, null)
        }
      }

      override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
        runCatching { local.close() }
      }

      override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
        runCatching { local.close() }
        synchronized(ready) { ready.notifyAll() }
      }
    })
    Thread {
      // Chờ Hub mở được kết nối tới camera rồi mới chuyển dữ liệu của ExoPlayer đi.
      synchronized(ready) { if (!ok) ready.wait(10_000) }
      if (!ok) {
        runCatching { local.close() }
        ws.cancel()
        return@Thread
      }
      val buf = ByteArray(16 * 1024)
      try {
        val inp = local.getInputStream()
        while (true) {
          val n = inp.read(buf)
          if (n < 0) break
          ws.send(buf.copyOf(n).toByteString())
        }
      } catch (_: Throwable) {
      }
      ws.close(1000, null)
    }.start()
  }
}
