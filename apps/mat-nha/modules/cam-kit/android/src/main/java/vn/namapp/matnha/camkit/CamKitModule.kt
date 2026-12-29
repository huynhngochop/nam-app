package vn.namapp.matnha.camkit

import android.Manifest
import android.app.ActivityManager
import android.app.PictureInPictureParams
import android.media.MediaCodecList
import android.content.Context
import android.content.pm.ActivityInfo
import android.os.Build
import android.util.Rational
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import expo.modules.interfaces.permissions.Permissions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Cửa ngõ JS ↔ Kotlin của Mắt Nhà. Việc mạng chặn (quét, thử cổng) chạy trên luồng nền của module;
 * mọi thứ chạm vào trình phát, Activity hay view chạy trên luồng chính.
 */
@OptIn(UnstableApi::class)
class CamKitModule : Module() {
  private val recorders = HashMap<String, Recorder>()
  private var talk: TalkSession? = null

  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context chưa sẵn sàng" }.applicationContext

  private fun send(name: String, body: Map<String, Any?>) {
    try {
      sendEvent(name, body)
    } catch (_: Throwable) {
      // JS đã tắt: bỏ qua.
    }
  }

  override fun definition() = ModuleDefinition {
    Name("CamKit")
    Events("onRecordEnd", "onTalkState")

    OnDestroy {
      android.os.Handler(android.os.Looper.getMainLooper()).post {
        recorders.values.toList().forEach { it.stop("user") }
        recorders.clear()
      }
      talk?.stop()
      ViewTunnel.closeAll()
      talk = null
    }

    /** Máy mạnh hay yếu, giải mã phần cứng được bao nhiêu luồng cùng lúc: JS dùng để giới hạn số ô phát. */
    AsyncFunction("deviceInfo") {
      val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      val mem = ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }
      fun maxInstances(mime: String): Int {
        var best = 0
        try {
          for (info in MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos) {
            if (info.isEncoder) continue
            if (info.supportedTypes.none { it.equals(mime, ignoreCase = true) }) continue
            val hw = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) info.isHardwareAccelerated else !info.name.startsWith("OMX.google") && !info.name.startsWith("c2.android")
            if (!hw) continue
            best = maxOf(best, info.getCapabilitiesForType(mime).maxSupportedInstances)
          }
        } catch (_: Throwable) {
        }
        return best
      }
      mapOf(
        "totalMemMb" to (mem.totalMem / (1024 * 1024)),
        "lowRam" to am.isLowRamDevice,
        "cores" to Runtime.getRuntime().availableProcessors(),
        "maxAvc" to maxInstances("video/avc"),
        "maxHevc" to maxInstances("video/hevc"),
        "sdk" to Build.VERSION.SDK_INT,
      )
    }

    AsyncFunction("discover") { timeoutMs: Int -> Discovery.probe(context, timeoutMs) }

    AsyncFunction("localNetwork") { Discovery.localNetwork(context) }

    // Quét sâu: gói UDP riêng của hãng (JS dựng gói, đọc trả lời) và mDNS.
    AsyncFunction("udpProbe") { probes: List<Map<String, Any>>, timeoutMs: Int ->
      Discovery.udpProbe(context, probes, timeoutMs)
    }
    AsyncFunction("mdns") { types: List<String>, timeoutMs: Int -> Discovery.mdns(context, types, timeoutMs) }

    // Camera chưa vào Wi‑Fi: Wi‑Fi do camera phát và quảng bá Bluetooth.
    AsyncFunction("requestNearby") { promise: Promise ->
      val perms = if (android.os.Build.VERSION.SDK_INT >= 33) {
        arrayOf(Manifest.permission.NEARBY_WIFI_DEVICES, Manifest.permission.BLUETOOTH_SCAN)
      } else if (android.os.Build.VERSION.SDK_INT >= 31) {
        arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.BLUETOOTH_SCAN)
      } else {
        arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)
      }
      Permissions.askForPermissionsWithPermissionsManager(appContext.permissions, promise, *perms)
    }
    AsyncFunction("nearbyState") {
      mapOf("wifi" to Nearby.wifiOn(context), "bluetooth" to Nearby.bluetoothOn(context))
    }
    AsyncFunction("wifiScan") { waitMs: Int -> Nearby.wifiScan(context, waitMs) }
    AsyncFunction("bleScan") { ms: Int -> Nearby.bleScan(context, ms) }

    // Quét mã QR trên nhãn camera bằng trình quét của Google Play services: không cần quyền camera,
    // gần như không làm APK nặng thêm. Trả chuỗi trong mã, null nếu người dùng huỷ.
    AsyncFunction("scanCode") { promise: Promise ->
      val act = appContext.currentActivity
      if (act == null) {
        promise.reject(CodedException("ERR_NO_ACTIVITY", "Chưa mở được trình quét", null))
        return@AsyncFunction
      }
      CodeScan.scan(act, { promise.resolve(it) }, { code, msg -> promise.reject(CodedException(code, msg, null)) })
    }.runOnQueue(Queues.MAIN)

    // Mở app của hãng nếu đã cài (camera chưa vào Wi‑Fi). false = chưa cài, JS mở trang trên Google Play.
    AsyncFunction("openApp") { pkg: String ->
      val intent = context.packageManager.getLaunchIntentForPackage(pkg) ?: return@AsyncFunction false
      intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        context.startActivity(intent)
        true
      } catch (_: Throwable) {
        false
      }
    }

    AsyncFunction("scanPorts") { hosts: List<String>, ports: List<Int>, timeoutMs: Int ->
      Discovery.scanPorts(hosts, ports, timeoutMs)
    }

    AsyncFunction("recordStart") { id: String, url: String, tcp: Boolean, maxSeconds: Int ->
      if (recorders.containsKey(id)) throw CodedException("ERR_BUSY", "Camera này đang ghi", null)
      val r = Recorder(context, id, url, tcp, maxSeconds.coerceIn(5, 3600)) { rec, reason, code ->
        recorders.remove(rec.id)
        send("onRecordEnd", rec.result() + mapOf("reason" to reason, "code" to code))
      }
      recorders[id] = r
      r.start()
      mapOf("id" to id, "path" to r.file.absolutePath)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("recordStop") { id: String ->
      recorders[id]?.stop("user") ?: emptyMap<String, Any?>()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("recordingIds") { recorders.keys.toList() }.runOnQueue(Queues.MAIN)

    // ---- Đàm thoại hai chiều (ONVIF backchannel) ----
    AsyncFunction("requestMic") { promise: Promise ->
      Permissions.askForPermissionsWithPermissionsManager(appContext.permissions, promise, Manifest.permission.RECORD_AUDIO)
    }

    /** Camera có kênh nói qua ONVIF không: trả mã âm (PCMU/PCMA) hoặc null. Chạy nền, ~1 giây. */
    AsyncFunction("talkProbe") { url: String ->
      try {
        TalkSession(url) { _, _, _ -> }.probe()?.codec
      } catch (_: Throwable) {
        null
      }
    }

    AsyncFunction("talkStart") { url: String ->
      talk?.stop()
      talk = TalkSession(url) { state, code, message ->
        send("onTalkState", mapOf("state" to state, "code" to code, "message" to message))
      }.also { it.start() }
      true
    }

    // Xem từ xa qua Hub: đường hầm TCP qua relay WebSocket (Tunnel.kt).
    AsyncFunction("hubTunnelSet") { relay: String, rooms: Map<String, List<String>> ->
      if (rooms.isEmpty()) HubTunnel.stopAll() else HubTunnel.set(relay, rooms.mapValues { it.value.toSet() })
      true
    }
    AsyncFunction("hubTunnelStatus") { HubTunnel.connectedRooms() }
    AsyncFunction("viewTunnel") { relay: String, room: String, host: String, port: Int ->
      ViewTunnel.open(relay, room, host, port)
    }
    AsyncFunction("viewTunnelCloseAll") {
      ViewTunnel.closeAll()
      true
    }
    AsyncFunction("talkStop") {
      val t = talk
      talk = null
      Thread { t?.stop() }.start()
      true
    }

    AsyncFunction("enterPip") { w: Int, h: Int ->
      val act = appContext.currentActivity ?: return@AsyncFunction false
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return@AsyncFunction false
      val ratio = Rational(w.coerceIn(1, 10_000), h.coerceIn(1, 10_000))
      // Android chỉ nhận tỉ lệ trong khoảng 1:2,39 – 2,39:1.
      val safe = if (ratio.toFloat() > 2.39f) Rational(239, 100) else if (ratio.toFloat() < 0.42f) Rational(100, 239) else ratio
      try {
        act.enterPictureInPictureMode(PictureInPictureParams.Builder().setAspectRatio(safe).build())
      } catch (_: Throwable) {
        false
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("setOrientation") { mode: String ->
      val act = appContext.currentActivity ?: return@AsyncFunction Unit
      act.requestedOrientation = when (mode) {
        "landscape" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        "portrait" -> ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        else -> ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
      }
      Unit
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("hubStart") { text: String ->
      HubService.start(context, text)
      true
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("hubStop") {
      HubService.stop(context)
      true
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("hubRunning") { HubService.running }

    AsyncFunction("updateWidget") { json: String ->
      CamWidget.save(context, json)
      CamWidget.installed(context)
    }

    View(CamView::class) {
      Events("onCamState", "onCamSize")
      Prop("url") { view: CamView, v: String? -> view.url = v }
      Prop("active") { view: CamView, v: Boolean -> view.active = v }
      Prop("muted") { view: CamView, v: Boolean -> view.muted = v }
      Prop("tcp") { view: CamView, v: Boolean -> view.tcp = v }
      Prop("texture") { view: CamView, v: Boolean -> view.texture = v }
      Prop("fit") { view: CamView, v: String? -> view.fit = v ?: "contain" }
      Prop("zoom") { view: CamView, v: Double -> view.zoom = v }
      Prop("panX") { view: CamView, v: Double -> view.panX = v }
      Prop("panY") { view: CamView, v: Double -> view.panY = v }
      Prop("retryKey") { view: CamView, v: Int -> view.retryKey = v }
      OnViewDidUpdateProps { view: CamView -> view.applyProps() }
      OnViewDestroys { view: CamView -> view.release() }
      AsyncFunction("snapshot") { view: CamView, maxWidth: Int, quality: Int, promise: Promise ->
        view.snapshot(maxWidth, quality, promise)
      }.runOnQueue(Queues.MAIN)
    }
  }
}
