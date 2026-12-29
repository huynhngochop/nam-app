/**
 * Đọc mã QR in trên nhãn camera — phần thuần, có test.
 *
 * App chính hãng bắt đầu bằng "quét mã trên camera": mã cho biết số serial và mã bảo vệ của máy.
 * Mắt Nhà đọc cùng mã đó rồi tìm đúng camera trong Wi‑Fi nhà (so serial với kết quả quét SADP/Dahua/XMeye),
 * điền sẵn mật khẩu: người dùng chỉ việc bấm Thêm.
 *
 * Mẫu thường gặp (cần thử thêm với nhãn thật, mã lạ thì trả về những gì đọc được):
 * - Ezviz / Hikvision (Hik-Connect): các dòng xuống hàng, ví dụ "ys7.com" / serial 9 ký tự / mã xác minh 6 chữ hoa / model.
 * - Imou / Dahua: cặp khoá:giá trị "SN:… ,DT:… ,SC:… ,NC:…"; SC là mã an toàn, cũng là mật khẩu admin trong LAN.
 * - JSON có sn/serial và code/password/verifyCode.
 * - Đường dẫn rtsp:// (nhiều camera và đầu ghi in sẵn), hoặc địa chỉ ONVIF http://…/onvif/device_service.
 */
import { guessBrand } from '../brands';
import type { BrandId } from '../types';
import type { ScanDevice } from './scan';

export type LabelInfo = {
  brand: BrandId;
  serial?: string;
  /** Mã xác minh / mã an toàn / mật khẩu in trên nhãn. Không lưu, chỉ dùng để điền sẵn. */
  code?: string;
  model?: string;
  /** Mã chứa sẵn đường dẫn luồng (rtsp/hls) hoặc địa chỉ ONVIF. */
  url?: string;
};

const clean = (s: string | undefined) => {
  const v = s?.trim().replace(/^["']|["']$/g, '');
  return v ? v : undefined;
};

const KEYS: Record<string, keyof LabelInfo> = {
  sn: 'serial',
  's/n': 'serial',
  serial: 'serial',
  serialno: 'serial',
  deviceserial: 'serial',
  devicesn: 'serial',
  uid: 'serial',
  dt: 'model',
  model: 'model',
  devicetype: 'model',
  sc: 'code',
  vc: 'code',
  pw: 'code',
  pwd: 'code',
  password: 'code',
  code: 'code',
  verifycode: 'code',
  validatecode: 'code',
  safetycode: 'code',
};

function fromPairs(pairs: [string, unknown][]): Partial<LabelInfo> {
  const out: Partial<LabelInfo> = {};
  for (const [k, v] of pairs) {
    const key = KEYS[k.toLowerCase().replace(/[\s_-]/g, '')];
    const val = typeof v === 'string' || typeof v === 'number' ? clean(String(v)) : undefined;
    if (key && val && key !== 'brand' && key !== 'url' && !out[key]) out[key] = val;
  }
  return out;
}

function fromJson(raw: string): Partial<LabelInfo> | null {
  if (!/^\s*\{[\s\S]*"\s*:/.test(raw)) return null;
  try {
    const j = JSON.parse(raw) as unknown;
    if (!j || typeof j !== 'object') return null;
    return fromPairs(Object.entries(j as Record<string, unknown>));
  } catch {
    return null;
  }
}

function fromKeyValues(raw: string): Partial<LabelInfo> | null {
  const re = /(?:^|[{,;&\s])(S\/N|[A-Za-z][A-Za-z_ -]{0,14}?)\s*[:=]\s*([^,;&}\r\n]+)/g;
  const pairs: [string, string][] = [];
  for (let m = re.exec(raw); m; m = re.exec(raw)) pairs.push([m[1], m[2]]);
  if (!pairs.length) return null;
  const got = fromPairs(pairs);
  return got.serial || got.code ? got : null;
}

const SERIAL_9 = /^[A-Z]?\d{8,9}$/; // Ezviz/Hik-Connect: E12345678, D12345678, 123456789
const CODE_6 = /^[A-Z]{6}$/;
const MODEL = /^(CS|DS|IPC|DH|IM|HDW|HFW)-[\w-]+$/i;

function fromLines(raw: string): Partial<LabelInfo> | null {
  const lines = raw
    .split(/\r\n|\r|\n/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (lines.length < 2) return null;
  const out: Partial<LabelInfo> = {};
  for (const l of lines) {
    if (!out.serial && SERIAL_9.test(l)) out.serial = l;
    else if (!out.code && CODE_6.test(l)) out.code = l;
    else if (!out.model && MODEL.test(l)) out.model = l;
  }
  return out.serial || out.code ? out : null;
}

function vendorHint(raw: string): BrandId {
  const s = raw.toLowerCase();
  if (/ys7|ezviz/.test(s)) return 'ezviz';
  if (/hik-?connect|hikvision|hik\.com/.test(s)) return 'hikvision';
  if (/imou|lechange/.test(s)) return 'imou';
  if (/dahua|gdmss|dmss/.test(s)) return 'dahua';
  if (/kbvision|kbview/.test(s)) return 'kbvision';
  if (/tapo|tp-link/.test(s)) return 'tapo';
  if (/reolink/.test(s)) return 'reolink';
  if (/yoosee|gwell/.test(s)) return 'yoosee';
  if (/tuya|smartlife/.test(s)) return 'tuya';
  if (/xiaomi|mijia|mi\.com/.test(s)) return 'xiaomi';
  return 'generic';
}

/** Đọc nội dung mã QR trên nhãn. null = không nhận ra gì dùng được. */
export function parseLabelQr(input: string): LabelInfo | null {
  const raw = (input ?? '').trim();
  if (!raw) return null;

  if (/^rtsps?:\/\//i.test(raw) || (/^https?:\/\//i.test(raw) && /\/onvif\/|\.m3u8(\?|$)/i.test(raw))) {
    return { brand: guessBrand(raw), url: raw.split(/\s/)[0] };
  }

  const got = fromJson(raw) ?? fromKeyValues(raw) ?? fromLines(raw);
  if (!got) {
    // Reolink in UID 16 ký tự bắt đầu bằng 9527.
    if (/^9527[0-9A-Z]{12}$/i.test(raw)) return { brand: 'reolink', serial: raw.toUpperCase() };
    // Chỉ một số serial trần (đầu ghi Hik/Dahua in mã Code128 hoặc QR chỉ có serial).
    if (/^[A-Z0-9]{8,20}$/i.test(raw) && /\d/.test(raw)) return { brand: 'generic', serial: raw.toUpperCase() };
    return null;
  }

  let brand = guessBrand(got.model);
  if (brand === 'generic') brand = vendorHint(raw);
  // Mã an toàn SC là dấu hiệu Imou/Dahua; serial 9 ký tự + mã 6 chữ hoa là Ezviz/Hik-Connect.
  if (brand === 'generic' && /(^|[{,;\s])SC\s*:/i.test(raw)) brand = 'imou';
  if (brand === 'generic' && got.serial && SERIAL_9.test(got.serial) && got.code && CODE_6.test(got.code))
    brand = 'ezviz';
  return { brand, serial: got.serial?.toUpperCase(), code: got.code, model: got.model };
}

const norm = (s: string | undefined) => (s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/**
 * Tìm camera trong kết quả quét ứng với serial trên nhãn. SADP của Hikvision/Ezviz trả DeviceSN dài
 * (model + ngày + serial) nên so phần đuôi; Dahua/Imou trả đúng SerialNo.
 */
export function matchBySerial(devices: ScanDevice[], serial: string | undefined): ScanDevice | undefined {
  const s = norm(serial);
  if (s.length < 6) return undefined;
  return devices.find((d) => {
    const ds = norm(d.serial);
    if (ds.length < 6) return false;
    return ds === s || ds.endsWith(s) || (ds.length >= 8 && s.endsWith(ds));
  });
}

/**
 * Chọn camera để thêm sau khi đọc nhãn: đúng serial nếu có; không có serial thì nhận khi trong Wi‑Fi chỉ có
 * đúng một camera cùng hãng chưa thêm.
 */
export function pickForLabel(
  devices: ScanDevice[],
  info: LabelInfo,
  added: (ip: string) => boolean,
): { device?: ScanDevice; sure: boolean } {
  const bySerial = matchBySerial(devices, info.serial);
  if (bySerial) return { device: bySerial, sure: true };
  if (info.serial && devices.some((d) => norm(d.serial).length >= 6)) {
    // Các máy khác đều báo serial mà không khớp: camera trên nhãn chưa vào mạng này.
    const sameBrandNoSerial = devices.filter((d) => d.brand === info.brand && !d.serial && !added(d.ip));
    return sameBrandNoSerial.length === 1 ? { device: sameBrandNoSerial[0], sure: false } : { sure: false };
  }
  if (info.brand === 'generic') return { sure: false };
  const same = devices.filter((d) => d.brand === info.brand && !added(d.ip));
  return same.length === 1 ? { device: same[0], sure: false } : { sure: false };
}
