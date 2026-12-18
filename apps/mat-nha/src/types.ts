/** Kiểu dữ liệu chung của Mắt Nhà. Mật khẩu không bao giờ nằm ở đây: chỉ trong SecureStore (secure.ts). */

export type BrandId =
  | 'hikvision'
  | 'dahua'
  | 'imou'
  | 'ezviz'
  | 'tapo'
  | 'kbvision'
  | 'reolink'
  | 'uniview'
  | 'yoosee'
  | 'tuya'
  | 'xiaomi'
  | 'generic';

/** Cách kết nối (tầng 1: onvif/rtsp, tầng 2: cloud của hãng). */
export type ConnectorKind = 'onvif' | 'rtsp' | 'ezviz' | 'imou' | 'tuya';

export type PlaybackKind = 'none' | 'url' | 'cloud';
export type EventsKind = 'none' | 'onvif' | 'cloud';

export type Caps = {
  ptz: boolean;
  presets: boolean;
  /** Camera có tiếng. */
  audio: boolean;
  /** Đàm thoại hai chiều (cần SDK hãng hoặc ONVIF backchannel; tầng 1 chưa hỗ trợ). */
  talk: boolean;
  playback: PlaybackKind;
  events: EventsKind;
  /** Có thể chụp ảnh qua HTTP (không cần mở luồng video): dùng cho Hub và widget. */
  snapshot: boolean;
};

export const NO_CAPS: Caps = {
  ptz: false,
  presets: false,
  audio: false,
  talk: false,
  playback: 'none',
  events: 'none',
  snapshot: false,
};

export type OnvifInfo = {
  /** Địa chỉ dịch vụ device (http://ip:port/onvif/device_service). */
  xaddr: string;
  media?: string;
  ptz?: string;
  events?: string;
  /** Profile luồng chính / phụ. */
  profileMain?: string;
  profileSub?: string;
  snapshotUri?: string;
};

export type CloudRef = {
  /** id tài khoản cloud (CloudAccount.id). */
  account: string;
  deviceId: string;
  channel: number;
};

export type Camera = {
  id: string;
  siteId: string;
  name: string;
  brand: BrandId;
  connector: ConnectorKind;
  host?: string;
  /** Cổng RTSP (mặc định 554). */
  rtspPort?: number;
  /** Cổng HTTP/ONVIF. */
  httpPort?: number;
  /** Kênh, bắt đầu từ 1 (đầu ghi NVR có nhiều kênh). */
  channel: number;
  /** Đường dẫn luồng KHÔNG kèm tài khoản; tài khoản ghép lúc phát (streamUrl). */
  streams: { main?: string; sub?: string };
  onvif?: OnvifInfo;
  cloud?: CloudRef;
  caps: Caps;
  /** Ép RTP qua TCP (mạng 4G, NAT khó). */
  tcp?: boolean;
  model?: string;
  firmware?: string;
  /** Thứ tự trong lưới. */
  order: number;
  /** Ghim lên widget màn hình chính. */
  pinned?: boolean;
  /** Đã hỏi camera có kênh nói ONVIF chưa (để không hỏi lại mỗi lần mở). */
  talkChecked?: boolean;
  /** Tắt cảnh báo của camera này. */
  muteAlerts?: boolean;
  createdAt: number;
  /** Nhóm trong một địa điểm (Trong nhà, Sân & cổng…). */
  group?: string;
};

export type Site = { id: string; name: string; createdAt: number; shared?: boolean; ownerName?: string };

export type EventKind =
  'person' | 'vehicle' | 'package' | 'animal' | 'motion' | 'sound' | 'tamper' | 'offline' | 'online' | 'line';

export type CamEvent = {
  id: string;
  camId: string;
  at: number;
  kind: EventKind;
  source: 'camera' | 'hub' | 'cloud' | 'app';
  /** Ảnh nhỏ (file://) nếu có. */
  thumb?: string;
  /** Nhãn AI gắn thêm (ví dụ "shipper", "người lạ"). */
  label?: string;
  /** Độ dài sự kiện (giây), nếu biết. */
  durationSec?: number;
  seen?: boolean;
};

export type CloudBrand = 'ezviz' | 'imou' | 'tuya';

export type CloudAccount = {
  id: string;
  brand: CloudBrand;
  name: string;
  /** Vùng máy chủ của hãng (sg, eu, us, in…). */
  region: string;
  /** Khoá ứng dụng công khai (AppKey/AppId/Access ID). Khoá bí mật ở SecureStore. */
  appKey: string;
  /** Tuya: uid người dùng liên kết; Imou/Ezviz: để trống. */
  uid?: string;
  createdAt: number;
};

export type Credential = { user: string; pass: string };

export type StreamQuality = 'main' | 'sub';

export type CamStatus = 'idle' | 'connecting' | 'buffering' | 'playing' | 'error' | 'ended';
export type CamError = 'AUTH' | 'NOT_FOUND' | 'NETWORK' | 'UNSUPPORTED' | 'DECODER' | 'BEHIND_LIVE' | 'UNKNOWN';
