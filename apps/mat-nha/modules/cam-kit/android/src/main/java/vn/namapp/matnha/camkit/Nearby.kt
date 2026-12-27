package vn.namapp.matnha.camkit

import android.annotation.SuppressLint
import android.bluetooth.BluetoothManager
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.wifi.WifiManager
import android.os.Build
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Tìm camera CHƯA vào Wi‑Fi nhà:
 * - wifiScan(): camera mới/được reset tự phát Wi‑Fi riêng (EZVIZ_…, Tapo_Cam_…, GW_AP_…). JS so tên theo bảng hãng.
 * - bleScan(): camera cài bằng Bluetooth (Tuya/Smart Life, Xiaomi, Tapo…) phát quảng bá BLE khi chưa cài.
 * Chỉ đọc, không kết nối. Quyền (Thiết bị lân cận / Bluetooth, vị trí trên Android cũ) do JS xin trước khi gọi.
 */
object Nearby {
  @SuppressLint("MissingPermission")
  fun wifiScan(context: Context, waitMs: Int): List<Map<String, Any>> {
    val wifi = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
    if (!wifi.isWifiEnabled) return emptyList()
    val latch = CountDownLatch(1)
    val rx = object : BroadcastReceiver() {
      override fun onReceive(c: Context, i: Intent) = latch.countDown()
    }
    val app = context.applicationContext
    runCatching { app.registerReceiver(rx, IntentFilter(WifiManager.SCAN_RESULTS_AVAILABLE_ACTION)) }
    try {
      // Android giới hạn 4 lần quét / 2 phút; quét không được thì vẫn đọc kết quả gần nhất.
      @Suppress("DEPRECATION")
      val started = runCatching { wifi.startScan() }.getOrDefault(false)
      if (started) latch.await(waitMs.coerceIn(1000, 10_000).toLong(), TimeUnit.MILLISECONDS)
    } finally {
      runCatching { app.unregisterReceiver(rx) }
    }
    val res = runCatching { wifi.scanResults }.getOrNull() ?: return emptyList()
    return res.mapNotNull { r ->
      @Suppress("DEPRECATION")
      val ssid = (if (Build.VERSION.SDK_INT >= 33) r.wifiSsid?.toString()?.trim('"') else r.SSID) ?: return@mapNotNull null
      if (ssid.isBlank() || ssid == "<unknown ssid>") return@mapNotNull null
      mapOf("ssid" to ssid, "bssid" to (r.BSSID ?: ""), "level" to r.level, "freq" to r.frequency)
    }.distinctBy { it["bssid"] }.take(200)
  }

  @SuppressLint("MissingPermission")
  fun bleScan(context: Context, ms: Int): List<Map<String, Any?>> {
    val bm = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager ?: return emptyList()
    val adapter = bm.adapter ?: return emptyList()
    if (!adapter.isEnabled) return emptyList()
    val scanner = adapter.bluetoothLeScanner ?: return emptyList()
    val found = ConcurrentHashMap<String, Map<String, Any?>>()
    val cb = object : ScanCallback() {
      override fun onScanResult(callbackType: Int, r: ScanResult) {
        if (found.size >= 300) return
        val rec = r.scanRecord
        val uuids = ArrayList<String>()
        rec?.serviceUuids?.forEach { uuids.add(it.uuid.toString()) }
        rec?.serviceData?.keys?.forEach { uuids.add(it.uuid.toString()) }
        val mf = ArrayList<Int>()
        rec?.manufacturerSpecificData?.let { for (i in 0 until it.size()) mf.add(it.keyAt(i)) }
        val name = rec?.deviceName ?: runCatching { r.device.name }.getOrNull()
        found[r.device.address] = mapOf(
          "address" to r.device.address,
          "name" to name,
          "rssi" to r.rssi,
          "uuids" to uuids.distinct(),
          "manufacturers" to mf,
        )
      }
    }
    val settings = ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build()
    try {
      scanner.startScan(null, settings, cb)
      Thread.sleep(ms.coerceIn(1000, 15_000).toLong())
    } catch (_: Throwable) {
    } finally {
      runCatching { scanner.stopScan(cb) }
    }
    return found.values.toList()
  }

  fun bluetoothOn(context: Context): Boolean {
    val bm = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
    return bm?.adapter?.isEnabled == true
  }

  fun wifiOn(context: Context): Boolean {
    val wifi = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
    return wifi.isWifiEnabled
  }
}
