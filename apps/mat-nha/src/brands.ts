/**
 * Danh mục hãng: đường dẫn RTSP mặc định, đường dẫn xem lại, cách bật RTSP, tầng hỗ trợ.
 * Đường dẫn chỉ là gợi ý khi thêm bằng tay: camera có ONVIF thì app hỏi thẳng camera (GetStreamUri).
 */
import type { BrandId, Caps, ConnectorKind } from './types';

export type Tier = 1 | 2 | 3;

export type Brand = {
  id: BrandId;
  name: string;
  /** 1 = chuẩn chung (ONVIF/RTSP), 2 = cần cloud của hãng, 3 = khép kín (chưa hỗ trợ). */
  tier: Tier;
  connectors: ConnectorKind[];
  defaultUser?: string;
  rtspPort: number;
  /** Cổng ONVIF mặc định khi khác 80 (Tapo 2020, Reolink 8000, Yoosee 5000). */
  onvifPort?: number;
  /** Đường dẫn luồng trực tiếp (bắt đầu bằng /). sub = luồng phụ cho lưới. */
  live?: (channel: number, sub: boolean) => string;
  /** Đường dẫn xem lại từ thẻ nhớ / đầu ghi theo thời gian (giờ máy camera). */
  playback?: (channel: number, from: Date, to: Date) => string;
  /** Hướng dẫn ngắn hiện khi thêm camera. */
  hint?: string;
  /** Tên mật khẩu trên nhãn camera, nếu hãng dùng mã riêng. */
  passwordLabel?: string;
  caps: Partial<Caps>;
};

const p2 = (n: number) => String(n).padStart(2, '0');
const p4 = (n: number) => String(n).padStart(4, '0');

/** 20261218T065200Z (Hikvision hiểu là giờ của camera). */
export function hikTime(d: Date) {
  return `${p4(d.getFullYear())}${p2(d.getMonth() + 1)}${p2(d.getDate())}T${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}Z`;
}
/** 2026_12_18_06_52_00 (Dahua). */
export function dahuaTime(d: Date) {
  return `${p4(d.getFullYear())}_${p2(d.getMonth() + 1)}_${p2(d.getDate())}_${p2(d.getHours())}_${p2(d.getMinutes())}_${p2(d.getSeconds())}`;
}

const dahuaLive = (ch: number, sub: boolean) => `/cam/realmonitor?channel=${ch}&subtype=${sub ? 1 : 0}`;
const dahuaPlayback = (ch: number, from: Date, to: Date) =>
  `/cam/playback?channel=${ch}&starttime=${dahuaTime(from)}&endtime=${dahuaTime(to)}`;

export const BRANDS: Brand[] = [
  {
    id: 'hikvision',
    name: 'Hikvision',
    tier: 1,
    connectors: ['onvif', 'rtsp'],
    defaultUser: 'admin',
    rtspPort: 554,
    live: (ch, sub) => `/Streaming/Channels/${ch}0${sub ? 2 : 1}`,
    playback: (ch, from, to) => `/Streaming/tracks/${ch}01?starttime=${hikTime(from)}&endtime=${hikTime(to)}`,
    hint: 'Camera và đầu ghi Hikvision hỗ trợ ONVIF và RTSP. Nếu quét không thấy, bật ONVIF trong phần Network › Integration Protocol.',
    caps: { playback: 'url', ptz: true, presets: true, events: 'onvif', snapshot: true, audio: true },
  },
  {
    id: 'dahua',
    name: 'Dahua',
    tier: 1,
    connectors: ['onvif', 'rtsp'],
    defaultUser: 'admin',
    rtspPort: 554,
    live: dahuaLive,
    playback: dahuaPlayback,
    hint: 'Camera và đầu ghi Dahua hỗ trợ ONVIF và RTSP.',
    caps: { playback: 'url', ptz: true, presets: true, events: 'onvif', snapshot: true, audio: true },
  },
  {
    id: 'kbvision',
    name: 'KBVision',
    tier: 1,
    connectors: ['onvif', 'rtsp'],
    defaultUser: 'admin',
    rtspPort: 554,
    live: dahuaLive,
    playback: dahuaPlayback,
    hint: 'KBVision dùng chung đường dẫn với Dahua.',
    caps: { playback: 'url', ptz: true, presets: true, events: 'onvif', snapshot: true, audio: true },
  },
  {
    id: 'imou',
    name: 'Imou',
    tier: 1,
    connectors: ['onvif', 'rtsp', 'imou'],
    defaultUser: 'admin',
    rtspPort: 554,
    live: dahuaLive,
    playback: dahuaPlayback,
    passwordLabel: 'Mã an toàn (Safety Code) trên nhãn camera',
    hint: 'Xem trong LAN: tài khoản admin, mật khẩu là mã an toàn trên nhãn camera. Xem từ xa: thêm qua tài khoản Imou.',
    caps: { playback: 'url', ptz: true, events: 'onvif', snapshot: false, audio: true },
  },
  {
    id: 'ezviz',
    name: 'Ezviz',
    tier: 1,
    connectors: ['rtsp', 'onvif', 'ezviz'],
    defaultUser: 'admin',
    rtspPort: 554,
    live: (ch, sub) => `/h264/ch${ch}/${sub ? 'sub' : 'main'}/av_stream`,
    passwordLabel: 'Mã xác minh (Verification Code) 6 chữ trên nhãn camera',
    hint: 'Bật RTSP trong app Ezviz: Hồ sơ › Cài đặt › Xem trực tiếp qua LAN › Quét. Xem từ xa: thêm qua tài khoản Ezviz.',
    caps: { audio: true },
  },
  {
    id: 'tapo',
    name: 'TP-Link Tapo',
    tier: 1,
    connectors: ['rtsp', 'onvif'],
    rtspPort: 554,
    onvifPort: 2020,
    live: (_ch, sub) => (sub ? '/stream2' : '/stream1'),
    passwordLabel: 'Mật khẩu tài khoản camera (tạo trong app Tapo)',
    hint: 'Trong app Tapo: Cài đặt camera › Cài đặt nâng cao › Tài khoản camera, tạo tên và mật khẩu riêng rồi nhập ở đây.',
    caps: { ptz: true, presets: true, events: 'onvif', audio: true },
  },
  {
    id: 'reolink',
    name: 'Reolink',
    tier: 1,
    connectors: ['onvif', 'rtsp'],
    defaultUser: 'admin',
    rtspPort: 554,
    onvifPort: 8000,
    live: (ch, sub) => `/h264Preview_${p2(ch)}_${sub ? 'sub' : 'main'}`,
    hint: 'Bật RTSP và ONVIF trong Cài đặt mạng › Cài đặt nâng cao › Cài đặt cổng.',
    caps: { events: 'onvif', snapshot: true, audio: true },
  },
  {
    id: 'uniview',
    name: 'Uniview',
    tier: 1,
    connectors: ['onvif', 'rtsp'],
    defaultUser: 'admin',
    rtspPort: 554,
    live: (ch, sub) => `/unicast/c${ch}/s${sub ? 1 : 0}/live`,
    caps: { ptz: true, presets: true, events: 'onvif', audio: true },
  },
  {
    id: 'yoosee',
    name: 'Yoosee',
    tier: 1,
    connectors: ['rtsp', 'onvif'],
    defaultUser: 'admin',
    rtspPort: 554,
    onvifPort: 5000,
    live: (_ch, sub) => (sub ? '/onvif2' : '/onvif1'),
    hint: 'Nhiều dòng Yoosee có RTSP ở cổng 554 với mật khẩu thiết bị. Dòng không có RTSP thì chưa xem được.',
    caps: { audio: true },
  },
  {
    id: 'tuya',
    name: 'Tuya / Smart Life',
    tier: 2,
    connectors: ['tuya'],
    rtspPort: 554,
    hint: 'Camera không thương hiệu dùng app Smart Life / Tuya Smart: thêm qua tài khoản nhà phát triển Tuya.',
    caps: { ptz: true, playback: 'none', events: 'cloud' },
  },
  {
    id: 'xiaomi',
    name: 'Xiaomi Mi Home',
    tier: 3,
    connectors: [],
    rtspPort: 554,
    hint: 'Phần lớn camera Xiaomi Mi Home không có RTSP hay ONVIF chính thức nên chưa xem được. Nếu camera của bạn có RTSP, chọn "Hãng khác".',
    caps: {},
  },
  {
    id: 'generic',
    name: 'Hãng khác (ONVIF/RTSP)',
    tier: 1,
    connectors: ['onvif', 'rtsp'],
    defaultUser: 'admin',
    rtspPort: 554,
    hint: 'Mọi camera có ONVIF hoặc RTSP đều xem được. Đường dẫn RTSP thường in trong hướng dẫn của camera.',
    caps: {},
  },
];

const byId = new Map(BRANDS.map((b) => [b.id, b]));
export const brandOf = (id: BrandId): Brand => byId.get(id) ?? byId.get('generic')!;

/** Đoán hãng từ chuỗi nhà sản xuất / tên model ONVIF hoặc scope WS-Discovery. */
export function guessBrand(...hints: (string | undefined)[]): BrandId {
  const s = hints.filter(Boolean).join(' ').toLowerCase();
  if (!s) return 'generic';
  if (/hik|hikvision|ds-\d/.test(s)) return 'hikvision';
  if (/ezviz|cs-c\d|c6n|c6c|c8c|h8c/.test(s)) return 'ezviz';
  if (/imou|ipc-a\d|ipc-f\d|ipc-k\d|ranger|cruiser|bullet\s?2/.test(s)) return 'imou';
  if (/kbvision|kbone|kx-/.test(s)) return 'kbvision';
  if (/dahua|dh-|ipc-h|ipc-hdw|ipc-hfw|nvr\d{2}/.test(s)) return 'dahua';
  if (/tapo|tp-link|tplink|c200|c210|c310|c320/.test(s)) return 'tapo';
  if (/reolink|rlc-|e1 /.test(s)) return 'reolink';
  if (/uniview|unv|ipc\d{4}/.test(s)) return 'uniview';
  if (/yoosee|gwell/.test(s)) return 'yoosee';
  if (/xiaomi|mijia|imilab/.test(s)) return 'xiaomi';
  return 'generic';
}

/** Năng lực mặc định của hãng + những gì camera thật báo về (ONVIF). */
export function capsFor(brand: BrandId, connector: ConnectorKind, found: Partial<Caps> = {}): Caps {
  const b = brandOf(brand);
  const base: Caps = {
    ptz: false,
    presets: false,
    audio: !!b.caps.audio,
    talk: false,
    playback: b.playback ? 'url' : 'none',
    events: 'none',
    snapshot: false,
  };
  if (connector === 'onvif') {
    return {
      ...base,
      ptz: found.ptz ?? false,
      presets: found.presets ?? found.ptz ?? false,
      events: found.events ?? 'none',
      snapshot: found.snapshot ?? false,
      playback: base.playback,
    };
  }
  if (connector === 'rtsp') return base;
  // Cloud của hãng
  return {
    ...base,
    ptz: found.ptz ?? !!b.caps.ptz,
    presets: false,
    playback: found.playback ?? (connector === 'ezviz' ? 'cloud' : 'none'),
    events: 'cloud',
    snapshot: true,
  };
}
