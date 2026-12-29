/** Mở màn thêm đúng loại cho một camera quét thấy (ONVIF hoặc thêm tay với IP, cổng đã biết). */
import { Linking } from 'react-native';
import { router } from 'expo-router';
import { brandOf } from './brands';
import { playStoreUrl } from './lib/nearby';
import type { ScanDevice } from './lib/scan';
import { camkit } from './native/camkit';
import { setPrefill } from './prefill';

/** pass: mật khẩu đọc từ nhãn (mã QR), chỉ giữ trong bộ nhớ cho màn kế tiếp. */
export function openAdd(d: ScanDevice, pass?: string) {
  if (d.xaddr) {
    if (pass) setPrefill(d.xaddr, { user: brandOf(d.brand).defaultUser ?? 'admin', pass });
    router.push({ pathname: '/add/onvif', params: { xaddr: d.xaddr, name: d.name ?? '', brand: d.brand } });
    return;
  }
  if (pass) setPrefill(d.ip, { user: brandOf(d.brand).defaultUser ?? 'admin', pass });
  router.push({
    pathname: '/add/manual',
    params: {
      host: d.ip,
      brand: d.brand,
      ...(d.rtspPort && d.rtspPort !== 554 ? { port: String(d.rtspPort) } : {}),
      ...(d.httpPort && d.httpPort !== 80 ? { http: String(d.httpPort) } : {}),
    },
  });
}

/** Mở app của hãng nếu đã cài (cài Wi‑Fi cho camera mới), chưa cài thì mở trang trên Google Play. */
export async function openVendorApp(pkg: string) {
  if (await camkit.openApp(pkg)) return;
  await Linking.openURL(playStoreUrl(pkg));
}
