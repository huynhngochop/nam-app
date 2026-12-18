/**
 * Các lệnh ONVIF app dùng: thông tin thiết bị, năng lực, profile, đường dẫn luồng và ảnh chụp,
 * xoay/phóng (PTZ), vị trí đặt sẵn, sự kiện (PullPoint). Mọi hàm nhận địa chỉ dịch vụ + tài khoản.
 */
import { attr, block, blocks, escapeXml, path, text } from '../lib/xml';
import type { Credential, EventKind } from '../types';
import { NS, soap } from './soap';

export type DeviceInfo = { manufacturer?: string; model?: string; firmware?: string; serial?: string };

export async function getDeviceInfo(device: string, cred: Credential): Promise<DeviceInfo> {
  const xml = await soap(device, '<tds:GetDeviceInformation/>', cred);
  return parseDeviceInfo(xml);
}
export function parseDeviceInfo(xml: string): DeviceInfo {
  return {
    manufacturer: text(xml, 'Manufacturer'),
    model: text(xml, 'Model'),
    firmware: text(xml, 'FirmwareVersion'),
    serial: text(xml, 'SerialNumber'),
  };
}

export type Services = {
  media?: string;
  ptz?: string;
  events?: string;
  imaging?: string;
  replay?: string;
  recording?: string;
};

export async function getServices(device: string, cred: Credential): Promise<Services> {
  const xml = await soap(device, '<tds:GetCapabilities><tds:Category>All</tds:Category></tds:GetCapabilities>', cred);
  return parseCapabilities(xml);
}
export function parseCapabilities(xml: string): Services {
  const caps = block(xml, 'Capabilities') ?? xml;
  const ext = block(caps, 'Extension') ?? '';
  return {
    media: path(caps, 'Media', 'XAddr'),
    ptz: path(caps, 'PTZ', 'XAddr'),
    events: path(caps, 'Events', 'XAddr'),
    imaging: path(caps, 'Imaging', 'XAddr'),
    replay: path(ext, 'Replay', 'XAddr'),
    recording: path(ext, 'Recording', 'XAddr'),
  };
}

export type Profile = {
  token: string;
  name: string;
  width: number;
  height: number;
  encoding: string;
  fps?: number;
  ptz: boolean;
  /** Nguồn hình (kênh) — đầu ghi NVR có nhiều nguồn, mỗi nguồn một camera. */
  source: string;
};

export async function getProfiles(media: string, cred: Credential): Promise<Profile[]> {
  const xml = await soap(media, '<trt:GetProfiles/>', cred);
  return parseProfiles(xml);
}
export function parseProfiles(xml: string): Profile[] {
  return blocks(xml, 'Profiles').map(({ attrs, inner }) => {
    const enc = block(inner, 'VideoEncoderConfiguration') ?? '';
    const res = block(enc, 'Resolution') ?? '';
    return {
      token: attr(attrs, 'token') ?? '',
      name: text(inner, 'Name') ?? '',
      width: Number(text(res, 'Width') ?? 0),
      height: Number(text(res, 'Height') ?? 0),
      encoding: text(enc, 'Encoding') ?? '',
      fps: Number(path(enc, 'RateControl', 'FrameRateLimit') ?? 0) || undefined,
      ptz: block(inner, 'PTZConfiguration') !== undefined,
      source: text(block(inner, 'VideoSourceConfiguration') ?? '', 'SourceToken') ?? '',
    };
  });
}

/** Gom profile theo nguồn hình: mỗi nhóm là một camera (đầu ghi NVR trả nhiều nhóm). */
export function groupBySource(list: Profile[]): Profile[][] {
  const map = new Map<string, Profile[]>();
  for (const p of list) {
    const k = p.source || '_';
    map.set(k, [...(map.get(k) ?? []), p]);
  }
  return [...map.values()];
}

/** Chọn luồng chính (lớn nhất) và luồng phụ (nhỏ nhất nhưng không dưới 320 px) cho lưới. */
export function pickProfiles(list: Profile[]): { main?: Profile; sub?: Profile } {
  const video = list.filter((p) => p.token && p.width > 0);
  if (!video.length) return { main: list[0], sub: list[1] ?? list[0] };
  const sorted = [...video].sort((a, b) => b.width * b.height - a.width * a.height);
  const main = sorted[0];
  const small = sorted.filter((p) => p.width >= 320 && p !== main);
  const sub = small.length ? small[small.length - 1] : main;
  return { main, sub };
}

export async function getStreamUri(media: string, cred: Credential, token: string): Promise<string> {
  const body =
    '<trt:GetStreamUri><trt:StreamSetup><tt:Stream>RTP-Unicast</tt:Stream>' +
    '<tt:Transport><tt:Protocol>RTSP</tt:Protocol></tt:Transport></trt:StreamSetup>' +
    `<trt:ProfileToken>${escapeXml(token)}</trt:ProfileToken></trt:GetStreamUri>`;
  const xml = await soap(media, body, cred);
  const uri = path(xml, 'MediaUri', 'Uri');
  if (!uri) throw new Error('Camera không trả đường dẫn luồng');
  return uri;
}

export async function getSnapshotUri(media: string, cred: Credential, token: string): Promise<string | undefined> {
  try {
    const xml = await soap(
      media,
      `<trt:GetSnapshotUri><trt:ProfileToken>${escapeXml(token)}</trt:ProfileToken></trt:GetSnapshotUri>`,
      cred,
    );
    return path(xml, 'MediaUri', 'Uri');
  } catch {
    return undefined;
  }
}

/* ------------------------------------------------------------------ PTZ */

/** Xoay liên tục theo vận tốc (-1..1). Gọi ptzStop khi nhả tay. */
export async function ptzMove(ptz: string, cred: Credential, token: string, x: number, y: number, zoom = 0) {
  const c = (v: number) => Math.max(-1, Math.min(1, v)).toFixed(2);
  const body =
    `<tptz:ContinuousMove><tptz:ProfileToken>${escapeXml(token)}</tptz:ProfileToken><tptz:Velocity>` +
    (x || y ? `<tt:PanTilt x="${c(x)}" y="${c(y)}"/>` : '') +
    (zoom ? `<tt:Zoom x="${c(zoom)}"/>` : '') +
    '</tptz:Velocity></tptz:ContinuousMove>';
  await soap(ptz, body, cred, { timeoutMs: 3000 });
}

export async function ptzStop(ptz: string, cred: Credential, token: string) {
  await soap(
    ptz,
    `<tptz:Stop><tptz:ProfileToken>${escapeXml(token)}</tptz:ProfileToken><tptz:PanTilt>true</tptz:PanTilt><tptz:Zoom>true</tptz:Zoom></tptz:Stop>`,
    cred,
    { timeoutMs: 3000 },
  );
}

export type Preset = { token: string; name: string };

export async function getPresets(ptz: string, cred: Credential, token: string): Promise<Preset[]> {
  const xml = await soap(
    ptz,
    `<tptz:GetPresets><tptz:ProfileToken>${escapeXml(token)}</tptz:ProfileToken></tptz:GetPresets>`,
    cred,
  );
  return parsePresets(xml);
}
export function parsePresets(xml: string): Preset[] {
  return blocks(xml, 'Preset').map(({ attrs, inner }) => ({
    token: attr(attrs, 'token') ?? '',
    name: text(inner, 'Name') ?? '',
  }));
}

export async function gotoPreset(ptz: string, cred: Credential, token: string, preset: string) {
  await soap(
    ptz,
    `<tptz:GotoPreset><tptz:ProfileToken>${escapeXml(token)}</tptz:ProfileToken><tptz:PresetToken>${escapeXml(preset)}</tptz:PresetToken></tptz:GotoPreset>`,
    cred,
  );
}

export async function setPreset(
  ptz: string,
  cred: Credential,
  token: string,
  name: string,
): Promise<string | undefined> {
  const xml = await soap(
    ptz,
    `<tptz:SetPreset><tptz:ProfileToken>${escapeXml(token)}</tptz:ProfileToken><tptz:PresetName>${escapeXml(name)}</tptz:PresetName></tptz:SetPreset>`,
    cred,
  );
  return text(xml, 'PresetToken');
}

/* ------------------------------------------------------------------ Sự kiện (PullPoint) */

export async function createPullPoint(events: string, cred: Credential): Promise<string> {
  const xml = await soap(
    events,
    '<tev:CreatePullPointSubscription><tev:InitialTerminationTime>PT120S</tev:InitialTerminationTime></tev:CreatePullPointSubscription>',
    cred,
    { action: `${NS.tev}/EventPortType/CreatePullPointSubscriptionRequest`, to: events },
  );
  const addr = path(xml, 'SubscriptionReference', 'Address');
  if (!addr) throw new Error('Camera không tạo được kênh sự kiện');
  return addr;
}

export type RawEvent = { topic: string; at: number; items: Record<string, string> };

export async function pullMessages(sub: string, cred: Credential, waitSec = 5): Promise<RawEvent[]> {
  const xml = await soap(
    sub,
    `<tev:PullMessages><tev:Timeout>PT${waitSec}S</tev:Timeout><tev:MessageLimit>32</tev:MessageLimit></tev:PullMessages>`,
    cred,
    { action: `${NS.tev}/PullPointSubscription/PullMessagesRequest`, to: sub, timeoutMs: (waitSec + 5) * 1000 },
  );
  return parseNotifications(xml);
}

export async function renewPullPoint(sub: string, cred: Credential) {
  await soap(sub, '<wsnt:Renew><wsnt:TerminationTime>PT120S</wsnt:TerminationTime></wsnt:Renew>', cred, {
    action: 'http://docs.oasis-open.org/wsn/bw-2/SubscriptionManager/RenewRequest',
    to: sub,
  });
}

export async function unsubscribe(sub: string, cred: Credential) {
  await soap(sub, '<wsnt:Unsubscribe/>', cred, {
    action: 'http://docs.oasis-open.org/wsn/bw-2/SubscriptionManager/UnsubscribeRequest',
    to: sub,
    timeoutMs: 3000,
  }).catch(() => undefined);
}

export function parseNotifications(xml: string): RawEvent[] {
  return blocks(xml, 'NotificationMessage').map(({ inner }) => {
    const topic = text(inner, 'Topic') ?? '';
    const time = /UtcTime\s*=\s*"([^"]+)"/.exec(inner)?.[1];
    const items: Record<string, string> = {};
    for (const { attrs } of blocks(inner, 'SimpleItem')) {
      const name = attr(attrs, 'Name');
      const value = attr(attrs, 'Value');
      if (name) items[name] = value ?? '';
    }
    const at = time ? Date.parse(time) : Date.now();
    return { topic, at: isNaN(at) ? Date.now() : at, items };
  });
}

const TRUE_KEYS = [
  'IsMotion',
  'State',
  'IsInside',
  'IsPeople',
  'IsHuman',
  'IsVehicle',
  'Alarm',
  'IsTamper',
  'IsSoundAlarm',
  'Active',
];

/** Đổi sự kiện ONVIF thô thành loại sự kiện của app; null nếu là sự kiện "kết thúc" hoặc không quan tâm. */
export function classify(ev: RawEvent): EventKind | null {
  const keys = Object.keys(ev.items);
  const on = keys.some((k) => TRUE_KEYS.includes(k) && /^(true|1)$/i.test(ev.items[k]));
  const t = `${ev.topic} ${keys.join(' ')} ${Object.values(ev.items).join(' ')}`;
  if (!on && !/Crossed|LineDetector/i.test(t)) return null;
  if (/People|Human|Person|Face/i.test(t)) return 'person';
  if (/Vehicle|Car\b|Plate/i.test(t)) return 'vehicle';
  if (/Animal|Pet/i.test(t)) return 'animal';
  if (/Tamper|Shelter|VideoLoss/i.test(t)) return 'tamper';
  if (/Audio|Sound/i.test(t)) return 'sound';
  if (/LineDetector|Crossed|FieldDetector|Intrusion/i.test(t)) return 'line';
  if (/Motion|CellMotion|Detector/i.test(t)) return 'motion';
  return null;
}
