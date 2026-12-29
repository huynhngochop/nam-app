package vn.namapp.matnha.camkit

import android.app.Activity
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning

/**
 * Quét mã QR in trên nhãn camera (số serial, mã xác minh / mã an toàn) giống app chính hãng.
 * Dùng Google code scanner: giao diện máy ảnh nằm trong Google Play services, app không xin quyền camera
 * và không mang thư viện nhận mã riêng. Máy không có Google Play thì báo lỗi để JS cho nhập tay.
 */
object CodeScan {
  fun scan(act: Activity, ok: (String?) -> Unit, fail: (String, String) -> Unit) {
    val options = GmsBarcodeScannerOptions.Builder()
      .setBarcodeFormats(Barcode.FORMAT_QR_CODE, Barcode.FORMAT_DATA_MATRIX, Barcode.FORMAT_CODE_128)
      .enableAutoZoom()
      .build()
    try {
      GmsBarcodeScanning.getClient(act, options)
        .startScan()
        .addOnSuccessListener { ok(it.rawValue) }
        .addOnCanceledListener { ok(null) }
        .addOnFailureListener { e -> fail("ERR_SCAN", e.message ?: "Không quét được mã") }
    } catch (e: Throwable) {
      fail("ERR_SCANNER_UNAVAILABLE", e.message ?: "Máy chưa có trình quét mã của Google")
    }
  }
}
