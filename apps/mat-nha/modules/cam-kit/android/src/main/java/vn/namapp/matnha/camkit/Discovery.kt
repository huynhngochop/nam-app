package vn.namapp.matnha.camkit

import android.content.Context
import android.net.ConnectivityManager
import android.net.wifi.WifiManager
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.net.SocketTimeoutException
import java.util.UUID
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Tìm camera trong mạng LAN.
 * - probe(): WS-Discovery của ONVIF (gói multicast 239.255.255.250:3702). Trả XML trả lời thô để JS đọc XAddrs, Scopes.
 * - scanPorts(): thử mở cổng TCP (554 RTSP, 80, 8000…) trên danh sách IP, cho camera không trả lời ONVIF.
 */
object Discovery {
  fun probe(context: Context, timeoutMs: Int): List<Map<String, String>> {
    val wifi = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
    val lock = wifi.createMulticastLock("matnha-onvif").apply {
      setReferenceCounted(false)
      acquire()
    }
    val found = LinkedHashMap<String, Map<String, String>>()
    try {
      DatagramSocket(null).use { socket ->
        socket.reuseAddress = true
        socket.bind(InetSocketAddress(0))
        socket.soTimeout = 300
        val group = InetAddress.getByName("239.255.255.250")
        for (type in listOf("dn:NetworkVideoTransmitter", "tds:Device")) {
          val msg = probeXml(type).toByteArray(Charsets.UTF_8)
          socket.send(DatagramPacket(msg, msg.size, group, 3702))
        }
        val buf = ByteArray(65_535)
        val end = System.currentTimeMillis() + timeoutMs.coerceIn(500, 10_000)
        while (System.currentTimeMillis() < end) {
          try {
            val pk = DatagramPacket(buf, buf.size)
            socket.receive(pk)
            val ip = pk.address.hostAddress ?: continue
            val xml = String(pk.data, 0, pk.length, Charsets.UTF_8)
            if (!found.containsKey(ip)) found[ip] = mapOf("ip" to ip, "xml" to xml)
          } catch (_: SocketTimeoutException) {
            // chờ tiếp tới hết thời gian
          }
        }
      }
    } finally {
      lock.release()
    }
    return found.values.toList()
  }

  private fun probeXml(type: String): String {
    val ns = if (type.startsWith("tds")) "xmlns:tds=\"http://www.onvif.org/ver10/device/wsdl\"" else "xmlns:dn=\"http://www.onvif.org/ver10/network/wsdl\""
    return "<?xml version=\"1.0\" encoding=\"UTF-8\"?>" +
      "<e:Envelope xmlns:e=\"http://www.w3.org/2003/05/soap-envelope\" " +
      "xmlns:w=\"http://schemas.xmlsoap.org/ws/2004/08/addressing\" " +
      "xmlns:d=\"http://schemas.xmlsoap.org/ws/2005/04/discovery\" $ns>" +
      "<e:Header><w:MessageID>uuid:${UUID.randomUUID()}</w:MessageID>" +
      "<w:To e:mustUnderstand=\"true\">urn:schemas-xmlsoap-org:ws:2005:04:discovery</w:To>" +
      "<w:Action e:mustUnderstand=\"true\">http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</w:Action>" +
      "</e:Header><e:Body><d:Probe><d:Types>$type</d:Types></d:Probe></e:Body></e:Envelope>"
  }

  /** IPv4 và độ dài mạng con của mạng đang dùng (Wi‑Fi hoặc Ethernet). */
  fun localNetwork(context: Context): Map<String, Any?> {
    val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    val net = cm.activeNetwork ?: return mapOf("ip" to null, "prefix" to 0)
    val props = cm.getLinkProperties(net) ?: return mapOf("ip" to null, "prefix" to 0)
    val v4 = props.linkAddresses.firstOrNull { it.address is Inet4Address && !it.address.isLoopbackAddress }
    return mapOf("ip" to v4?.address?.hostAddress, "prefix" to (v4?.prefixLength ?: 0))
  }

  fun scanPorts(hosts: List<String>, ports: List<Int>, timeoutMs: Int): List<Map<String, Any>> {
    val pool = Executors.newFixedThreadPool(32)
    try {
      val jobs = hosts.take(1024).flatMap { h ->
        ports.take(8).map { p ->
          Callable {
            try {
              Socket().use { s ->
                s.connect(InetSocketAddress(h, p), timeoutMs.coerceIn(100, 3000))
                mapOf<String, Any>("host" to h, "port" to p)
              }
            } catch (_: Throwable) {
              null
            }
          }
        }
      }
      return pool.invokeAll(jobs, 60, TimeUnit.SECONDS).mapNotNull { f ->
        try {
          if (f.isCancelled) null else f.get()
        } catch (_: Throwable) {
          null
        }
      }
    } finally {
      pool.shutdownNow()
    }
  }
}
