package vn.namapp.matnha.camkit

import android.content.Context
import android.net.ConnectivityManager
import android.net.wifi.WifiManager
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.MulticastSocket
import android.util.Base64
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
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

  /**
   * Gửi các gói UDP thô (do JS dựng: SADP Hikvision, DHDiscover Dahua, XMeye, SSDP…) và gom mọi gói trả lời.
   * Mỗi gói dùng một socket buộc vào đúng cổng của giao thức (nhiều hãng trả lời bằng multicast/broadcast về
   * cổng đó chứ không về cổng gửi); không buộc được thì dùng cổng bất kỳ.
   * probes: [{ dest, port, data(base64) }]. Trả [{ ip, port, data(base64) }], tối đa 400 gói.
   */
  fun udpProbe(context: Context, probes: List<Map<String, Any>>, timeoutMs: Int): List<Map<String, Any>> {
    val wifi = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
    val lock = wifi.createMulticastLock("matnha-scan").apply {
      setReferenceCounted(false)
      acquire()
    }
    val out = java.util.Collections.synchronizedList(ArrayList<Map<String, Any>>())
    val seen = ConcurrentHashMap.newKeySet<String>()
    val wait = timeoutMs.coerceIn(500, 10_000).toLong()
    val threads = probes.take(12).mapNotNull { p ->
      val dest = p["dest"] as? String ?: return@mapNotNull null
      val port = (p["port"] as? Number)?.toInt() ?: return@mapNotNull null
      val data = Base64.decode(p["data"] as? String ?: "", Base64.NO_WRAP)
      Thread {
        val addr = InetAddress.getByName(dest)
        val sock = try {
          MulticastSocket(null).apply {
            reuseAddress = true
            bind(InetSocketAddress(port))
          }
        } catch (_: Throwable) {
          MulticastSocket(0)
        }
        try {
          sock.broadcast = true
          sock.soTimeout = 250
          if (addr.isMulticastAddress) runCatching { sock.joinGroup(addr) }
          val pk = DatagramPacket(data, data.size, addr, port)
          sock.send(pk)
          Thread.sleep(120)
          sock.send(pk)
          val buf = ByteArray(16_384)
          val end = System.currentTimeMillis() + wait
          while (System.currentTimeMillis() < end && out.size < 400) {
            try {
              val r = DatagramPacket(buf, buf.size)
              sock.receive(r)
              val ip = r.address.hostAddress ?: continue
              val body = r.data.copyOfRange(0, r.length)
              // Bỏ chính gói mình gửi (nghe multicast cũng nhận lại gói của mình).
              if (body.contentEquals(data)) continue
              val key = "$port|$ip|${body.contentHashCode()}"
              if (!seen.add(key)) continue
              out.add(mapOf("ip" to ip, "port" to port, "data" to Base64.encodeToString(body, Base64.NO_WRAP)))
            } catch (_: SocketTimeoutException) {
            }
          }
        } catch (_: Throwable) {
        } finally {
          if (addr.isMulticastAddress) runCatching { sock.leaveGroup(addr) }
          sock.close()
        }
      }.also { it.start() }
    }
    try {
      threads.forEach { it.join(wait + 1500) }
    } finally {
      lock.release()
    }
    return out.toList()
  }

  /** mDNS/Bonjour qua NsdManager của Android (không thư viện): tìm và phân giải dịch vụ theo loại. */
  fun mdns(context: Context, types: List<String>, timeoutMs: Int): List<Map<String, Any?>> {
    val nsd = context.getSystemService(Context.NSD_SERVICE) as NsdManager
    val found = java.util.concurrent.LinkedBlockingQueue<NsdServiceInfo>()
    val listeners = types.take(6).map { type ->
      object : NsdManager.DiscoveryListener {
        override fun onServiceFound(info: NsdServiceInfo) {
          found.add(info)
        }
        override fun onServiceLost(info: NsdServiceInfo) {}
        override fun onDiscoveryStarted(serviceType: String) {}
        override fun onDiscoveryStopped(serviceType: String) {}
        override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {}
        override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {}
      }.also { runCatching { nsd.discoverServices(type, NsdManager.PROTOCOL_DNS_SD, it) } }
    }
    val out = ArrayList<Map<String, Any?>>()
    val names = HashSet<String>()
    val end = System.currentTimeMillis() + timeoutMs.coerceIn(500, 10_000)
    try {
      while (System.currentTimeMillis() < end && out.size < 64) {
        val info = found.poll(200, TimeUnit.MILLISECONDS) ?: continue
        val key = info.serviceType + "|" + info.serviceName
        if (!names.add(key)) continue
        // Phân giải từng dịch vụ một (NsdManager chỉ cho một lệnh phân giải mỗi lúc trên Android cũ).
        val latch = CountDownLatch(1)
        var host: String? = null
        var port = 0
        @Suppress("DEPRECATION")
        runCatching {
          nsd.resolveService(info, object : NsdManager.ResolveListener {
            override fun onResolveFailed(si: NsdServiceInfo, errorCode: Int) = latch.countDown()
            override fun onServiceResolved(si: NsdServiceInfo) {
              host = si.host?.hostAddress
              port = si.port
              latch.countDown()
            }
          })
        }
        latch.await(1500, TimeUnit.MILLISECONDS)
        out.add(mapOf("name" to info.serviceName, "type" to info.serviceType, "host" to host, "port" to port))
      }
    } finally {
      listeners.forEach { runCatching { nsd.stopServiceDiscovery(it) } }
    }
    return out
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
    val pool = Executors.newFixedThreadPool(48)
    try {
      val jobs = hosts.take(1024).flatMap { h ->
        ports.take(12).map { p ->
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
