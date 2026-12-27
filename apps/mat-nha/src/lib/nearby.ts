/**
 * Nhận camera CHƯA vào Wi‑Fi từ tên Wi‑Fi nó phát ra hoặc quảng bá Bluetooth — phần thuần, có test.
 *
 * Bước gửi mật khẩu Wi‑Fi nhà cho camera mỗi hãng một kiểu riêng (mã QR, sóng âm, Bluetooth/Wi‑Fi tạm, có mã hoá
 * và gắn với tài khoản cloud của hãng), nên app không tự cài: nó báo đã thấy camera và mở đúng app của hãng.
 * Cài xong, camera vào Wi‑Fi nhà và Mắt Nhà quét mạng là thấy.
 */
import type { BrandId } from '../types';

export type VendorApp = { name: string; android: string };

export const VENDOR_APPS: Partial<Record<BrandId, VendorApp>> = {
  ezviz: { name: 'EZVIZ', android: 'com.ezviz' },
  hikvision: { name: 'Hik-Connect', android: 'com.connect.enduser' },
  imou: { name: 'Imou Life', android: 'com.mm.android.smartlifeiot' },
  tapo: { name: 'TP-Link Tapo', android: 'com.tplink.iot' },
  yoosee: { name: 'Yoosee', android: 'com.yoosee' },
  tuya: { name: 'Smart Life', android: 'com.tuya.smartlife' },
  xiaomi: { name: 'Mi Home', android: 'com.xiaomi.smarthome' },
  reolink: { name: 'Reolink', android: 'com.mcu.reolink' },
};

export type NearbyCam = {
  /** bssid (Wi‑Fi) hoặc địa chỉ Bluetooth. */
  id: string;
  via: 'wifi' | 'ble';
  brand: BrandId;
  /** Tên mạng/thiết bị đúng như máy thấy. */
  label: string;
  /** Chắc là camera (khớp mẫu của hãng) hay chỉ "có thể là camera". */
  sure: boolean;
  /** Cường độ tín hiệu dBm (gần hơn = lớn hơn). */
  rssi?: number;
  app?: VendorApp;
};

const SSID_RULES: { re: RegExp; brand: BrandId; sure: boolean }[] = [
  { re: /^EZVIZ[_-]/i, brand: 'ezviz', sure: true },
  { re: /^HAP_/i, brand: 'hikvision', sure: true },
  { re: /^Tapo_Cam_/i, brand: 'tapo', sure: true },
  { re: /^GW_AP_/i, brand: 'yoosee', sure: true },
  { re: /^Imou[_-]/i, brand: 'imou', sure: true },
  { re: /^Reolink[_-]?/i, brand: 'reolink', sure: true },
  { re: /^(chuangmi|isa|mijia|xiaomi|imilab)[-_].*cam/i, brand: 'xiaomi', sure: true },
  { re: /^SmartLife-/i, brand: 'tuya', sure: false },
  { re: /^(IPC|IPCAM|IP-?CAM|CAMERA|CAM)[-_ ]?[0-9A-F]{3,}/i, brand: 'generic', sure: false },
];

export function matchSsid(ssid: string): { brand: BrandId; sure: boolean } | null {
  const s = ssid.trim();
  for (const r of SSID_RULES) if (r.re.test(s)) return { brand: r.brand, sure: r.sure };
  return null;
}

/** UUID 16-bit đã đăng ký của hãng trong quảng bá BLE. */
const UUID_XIAOMI = '0000fe95';
const UUID_TUYA = ['0000fd50', '0000a201'];

export type BleAd = {
  address: string;
  name?: string | null;
  rssi?: number;
  uuids?: string[];
  manufacturers?: number[];
};

export function matchBle(ad: BleAd): { brand: BrandId; sure: boolean } | null {
  const name = (ad.name ?? '').trim();
  const uu = (ad.uuids ?? []).map((u) => u.toLowerCase().slice(0, 8));
  const camName = /cam|ipc|doorbell|chuangmi|isa-/i.test(name);
  if (/tapo/i.test(name)) return { brand: 'tapo', sure: camName || /^tapo_?c\d/i.test(name) };
  if (/ezviz/i.test(name)) return { brand: 'ezviz', sure: true };
  if (/imou/i.test(name)) return { brand: 'imou', sure: true };
  if (/reolink/i.test(name)) return { brand: 'reolink', sure: true };
  // Xiaomi phát MiBeacon cho mọi thiết bị (vòng tay, đèn…): chỉ nhận khi tên nói là camera.
  if (uu.includes(UUID_XIAOMI)) return camName ? { brand: 'xiaomi', sure: true } : null;
  // Thiết bị Tuya đang chờ cài (ổ cắm, đèn cũng vậy): báo "có thể là camera" trừ khi tên nói rõ.
  if (uu.some((u) => UUID_TUYA.includes(u))) return { brand: 'tuya', sure: camName };
  if (camName && name.length >= 4) return { brand: 'generic', sure: false };
  return null;
}

/** Gộp kết quả Wi‑Fi và Bluetooth, camera chắc chắn và gần nhất lên trước. */
export function nearbyCams(wifi: { ssid: string; bssid: string; level: number }[], ble: BleAd[]): NearbyCam[] {
  const out: NearbyCam[] = [];
  const seenSsid = new Set<string>();
  for (const w of wifi) {
    const m = matchSsid(w.ssid);
    if (!m || seenSsid.has(w.ssid)) continue;
    seenSsid.add(w.ssid);
    out.push({ id: w.bssid || w.ssid, via: 'wifi', label: w.ssid, rssi: w.level, ...m, app: VENDOR_APPS[m.brand] });
  }
  for (const a of ble) {
    const m = matchBle(a);
    if (!m) continue;
    out.push({
      id: a.address,
      via: 'ble',
      label: a.name?.trim() || 'Thiết bị Bluetooth',
      rssi: a.rssi,
      ...m,
      app: VENDOR_APPS[m.brand],
    });
  }
  return out.sort((x, y) => Number(y.sure) - Number(x.sure) || (y.rssi ?? -200) - (x.rssi ?? -200));
}

export const playStoreUrl = (pkg: string) => `https://play.google.com/store/apps/details?id=${pkg}`;
