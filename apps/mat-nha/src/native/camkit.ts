/**
 * API JS của module native cam-kit. Màn hình chỉ gọi qua file này.
 * Không có module (web, Expo Go, iOS chưa build) thì camkitAvailable = false và các hàm trả giá trị rỗng
 * hoặc ném lỗi rõ ràng, để app vẫn mở được.
 */
import type { BleAd } from '../lib/nearby';
import { requireOptionalNativeModule } from 'expo-modules-core';

type Sub = { remove(): void };

export type ProbeReply = { ip: string; xml: string };
export type RecordResult = {
  id: string;
  uri: string | null;
  durationMs: number;
  bytes: number;
  hasAudio: boolean;
  reason?: 'user' | 'limit' | 'ended' | 'error';
  code?: string | null;
};

export type DeviceInfo = {
  totalMemMb: number;
  lowRam: boolean;
  cores: number;
  /** Số luồng H.264 giải mã phần cứng cùng lúc tối đa (0 = không rõ). */
  maxAvc: number;
  maxHevc: number;
  sdk: number;
};

export type TalkState = {
  state: 'connecting' | 'talking' | 'stopped' | 'error';
  code?: string | null;
  message?: string | null;
};

export type UdpReply = { ip: string; port: number; data: string };
export type MdnsService = { name: string; type: string; host?: string | null; port?: number };
export type WifiSeen = { ssid: string; bssid: string; level: number; freq?: number };

interface NativeCamKit {
  requestMic(): Promise<{ granted: boolean }>;
  talkProbe(url: string): Promise<string | null>;
  talkStart(url: string): Promise<boolean>;
  talkStop(): Promise<boolean>;
  hubTunnelSet(relay: string, rooms: Record<string, string[]>): Promise<boolean>;
  hubTunnelStatus(): Promise<number>;
  viewTunnel(relay: string, room: string, host: string, port: number): Promise<number>;
  viewTunnelCloseAll(): Promise<boolean>;
  deviceInfo(): Promise<DeviceInfo>;
  discover(timeoutMs: number): Promise<ProbeReply[]>;
  udpProbe(probes: { dest: string; port: number; data: string }[], timeoutMs: number): Promise<UdpReply[]>;
  mdns(types: string[], timeoutMs: number): Promise<MdnsService[]>;
  requestNearby(): Promise<{ granted: boolean; canAskAgain?: boolean }>;
  nearbyState(): Promise<{ wifi: boolean; bluetooth: boolean }>;
  wifiScan(waitMs: number): Promise<WifiSeen[]>;
  bleScan(ms: number): Promise<BleAd[]>;
  localNetwork(): Promise<{ ip: string | null; prefix: number }>;
  scanPorts(hosts: string[], ports: number[], timeoutMs: number): Promise<{ host: string; port: number }[]>;
  scanCode(): Promise<string | null>;
  openApp(pkg: string): Promise<boolean>;
  recordStart(id: string, url: string, tcp: boolean, maxSeconds: number): Promise<{ id: string; path: string }>;
  recordStop(id: string): Promise<RecordResult>;
  recordingIds(): Promise<string[]>;
  enterPip(w: number, h: number): Promise<boolean>;
  setOrientation(mode: 'landscape' | 'portrait' | 'auto'): Promise<void>;
  hubStart(text: string): Promise<boolean>;
  hubStop(): Promise<boolean>;
  hubRunning(): Promise<boolean>;
  updateWidget(json: string): Promise<number>;
  addListener(event: string, cb: (payload: never) => void): Sub;
}

const native = requireOptionalNativeModule<NativeCamKit>('CamKit');

export const camkitAvailable = !!native;

export class CamKitUnavailable extends Error {
  constructor() {
    super('Tính năng này cần bản cài Android của Mắt Nhà');
  }
}

function need(): NativeCamKit {
  if (!native) throw new CamKitUnavailable();
  return native;
}

let infoCache: Promise<DeviceInfo | null> | null = null;

export const camkit = {
  deviceInfo: (): Promise<DeviceInfo | null> =>
    (infoCache ??= native ? native.deviceInfo().catch(() => null) : Promise.resolve(null)),
  discover: (timeoutMs = 3000) => (native ? native.discover(timeoutMs) : Promise.resolve([] as ProbeReply[])),
  udpProbe: (probes: { dest: string; port: number; data: string }[], timeoutMs = 2500) =>
    native ? native.udpProbe(probes, timeoutMs).catch(() => [] as UdpReply[]) : Promise.resolve([] as UdpReply[]),
  mdns: (types: string[], timeoutMs = 3000) =>
    native ? native.mdns(types, timeoutMs).catch(() => [] as MdnsService[]) : Promise.resolve([] as MdnsService[]),
  requestNearby: async () => (native ? (await native.requestNearby()).granted : false),
  nearbyState: () => (native ? native.nearbyState() : Promise.resolve({ wifi: false, bluetooth: false })),
  wifiScan: (waitMs = 4000) =>
    native ? native.wifiScan(waitMs).catch(() => [] as WifiSeen[]) : Promise.resolve([] as WifiSeen[]),
  bleScan: (ms = 6000) => (native ? native.bleScan(ms).catch(() => [] as BleAd[]) : Promise.resolve([] as BleAd[])),
  localNetwork: () => (native ? native.localNetwork() : Promise.resolve({ ip: null, prefix: 0 })),
  scanPorts: (hosts: string[], ports: number[], timeoutMs = 400) =>
    native ? native.scanPorts(hosts, ports, timeoutMs) : Promise.resolve([] as { host: string; port: number }[]),
  /** Quét mã QR trên nhãn camera (trình quét của Google Play services). null = người dùng huỷ. */
  scanCode: () => need().scanCode(),
  /** Mở app của hãng nếu đã cài. false = chưa cài (mở Google Play thay thế). */
  openApp: (pkg: string) => (native ? native.openApp(pkg).catch(() => false) : Promise.resolve(false)),
  recordStart: (id: string, url: string, tcp: boolean, maxSeconds: number) =>
    need().recordStart(id, url, tcp, maxSeconds),
  recordStop: (id: string) => need().recordStop(id),
  recordingIds: () => (native ? native.recordingIds() : Promise.resolve([] as string[])),
  enterPip: (w: number, h: number) => (native ? native.enterPip(w, h) : Promise.resolve(false)),
  setOrientation: (mode: 'landscape' | 'portrait' | 'auto') =>
    native ? native.setOrientation(mode) : Promise.resolve(),
  hubStart: (text: string) => need().hubStart(text),
  hubStop: () => (native ? native.hubStop() : Promise.resolve(false)),
  hubRunning: () => (native ? native.hubRunning() : Promise.resolve(false)),
  updateWidget: (items: { id: string; name: string; path: string }[]) =>
    native ? native.updateWidget(JSON.stringify(items.slice(0, 4))) : Promise.resolve(0),
  requestMic: async () => (native ? (await native.requestMic()).granted : false),
  /** Mã âm của kênh nói (PCMU/PCMA) nếu camera hỗ trợ đàm thoại ONVIF, null nếu không. */
  talkProbe: (url: string) => (native ? native.talkProbe(url).catch(() => null) : Promise.resolve(null)),
  talkStart: (url: string) => need().talkStart(url),
  hubTunnelSet: (relay: string, rooms: Record<string, string[]>) =>
    native ? native.hubTunnelSet(relay, rooms) : Promise.resolve(false),
  /** Số địa điểm Hub đang nối được tới relay. */
  hubTunnelStatus: () => (native ? native.hubTunnelStatus() : Promise.resolve(0)),
  viewTunnel: (relay: string, room: string, host: string, port: number) => need().viewTunnel(relay, room, host, port),
  viewTunnelCloseAll: () => (native ? native.viewTunnelCloseAll() : Promise.resolve(true)),
  talkStop: () => (native ? native.talkStop() : Promise.resolve(true)),
  onTalkState: (cb: (s: TalkState) => void): Sub =>
    native ? native.addListener('onTalkState', cb as (p: never) => void) : { remove() {} },
  onRecordEnd: (cb: (r: RecordResult) => void): Sub =>
    native ? native.addListener('onRecordEnd', cb as (p: never) => void) : { remove() {} },
};
