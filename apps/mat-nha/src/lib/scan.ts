/**
 * Quét sâu mạng nội bộ — phần thuần (dựng gói, đọc trả lời, gộp kết quả), có test.
 * Native chỉ gửi/nhận byte (`udpProbe`, `scanPorts`, `mdns`); xem `src/scan.ts` cho thứ tự chạy.
 *
 * Nguồn:
 * - ONVIF WS-Discovery (src/onvif/discovery.ts)
 * - Hikvision SADP: XML multicast 239.255.255.250:37020; báo cả máy CHƯA KÍCH HOẠT (Activated=false).
 * - Dahua DHDiscover: UDP 37810, tiêu đề "DHIP" 32 byte + JSON (Dahua, KBVision, Imou bản LAN…).
 * - XMeye (chip Xiongmai, nhiều camera giá rẻ): UDP broadcast 34569, tiêu đề 20 byte + JSON.
 * - SSDP/UPnP: M-SEARCH 239.255.255.250:1900, đọc mô tả thiết bị để lọc camera/đầu ghi.
 * - mDNS: _rtsp._tcp và dịch vụ camera khác.
 * - Cổng TCP: 554/8554 (RTSP), 8000 (Hikvision), 37777 (Dahua), 34567 (XMeye), 8899 (ONVIF XMeye), 2020 (ONVIF Tapo), 80 (web).
 */
import { guessBrand } from '../brands';
import type { BrandId } from '../types';
import { block, text } from './xml';
import { concat, fromUtf8, utf8 } from './hash';

export type ScanSource = 'onvif' | 'sadp' | 'dahua' | 'xmeye' | 'ssdp' | 'mdns' | 'port' | 'web';

export type ScanDevice = {
  ip: string;
  brand: BrandId;
  /** Tên hiển thị (tên đặt trên camera, model). */
  name?: string;
  model?: string;
  serial?: string;
  mac?: string;
  /** Cổng mở đã biết. */
  ports: number[];
  rtspPort?: number;
  httpPort?: number;
  /** Địa chỉ dịch vụ ONVIF nếu camera trả lời WS-Discovery. */
  xaddr?: string;
  /** false = camera chưa kích hoạt / chưa đặt mật khẩu (Hikvision SADP). */
  activated?: boolean;
  sources: ScanSource[];
};

export const SCAN_PORTS = [554, 8554, 8000, 37777, 34567, 8899, 2020, 80];
// 2020: ONVIF của TP-Link Tapo.
const CAMERA_PORTS = new Set([554, 8554, 8000, 37777, 34567, 8899, 2020]);

// ---------- Hikvision SADP ----------

export function sadpProbe(uuid: string): string {
  return `<?xml version="1.0" encoding="utf-8"?><Probe><Uuid>${uuid.toUpperCase()}</Uuid><Types>inquiry</Types></Probe>`;
}

export function parseSadp(xml: string): Partial<ScanDevice> | null {
  const m = block(xml, 'ProbeMatch');
  if (m === undefined) return null;
  const ip = text(m, 'IPv4Address');
  if (!ip || !isIpv4(ip)) return null;
  const num = (t: string) => {
    const v = Number(text(m, t));
    return Number.isFinite(v) && v > 0 ? v : undefined;
  };
  const act = text(m, 'Activated');
  const model = text(m, 'DeviceDescription') ?? text(m, 'DeviceType');
  const httpPort = num('HttpPort');
  const cmd = num('CommandPort');
  return {
    ip,
    brand: guessBrand(model) === 'ezviz' ? 'ezviz' : 'hikvision',
    model,
    serial: text(m, 'DeviceSN'),
    mac: text(m, 'MAC')?.toLowerCase(),
    httpPort,
    ports: [httpPort, cmd].filter((x): x is number => !!x),
    activated: act === undefined ? undefined : act.toLowerCase() === 'true',
    sources: ['sadp'],
  };
}

// ---------- Dahua DHDiscover ----------

function u32le(n: number): Uint8Array {
  return new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);
}

export function dahuaProbe(): Uint8Array {
  const body = utf8('{ "method" : "DHDiscover.search", "params" : { "mac" : "", "uni" : 1 } }\n');
  const z = u32le(0);
  return concat(
    new Uint8Array([0x20, 0, 0, 0]),
    utf8('DHIP'),
    z,
    z,
    u32le(body.length),
    z,
    u32le(body.length),
    z,
    body,
  );
}

function jsonAfterHeader(b: Uint8Array, minHeader: number): unknown {
  let s = fromUtf8(b.subarray(Math.min(minHeader, b.length)));
  const i = s.indexOf('{');
  if (i < 0) return null;
  s = s
    .slice(i)
    .replace(/\u0000+$/g, '')
    .trim();
  const j = s.lastIndexOf('}');
  try {
    return JSON.parse(s.slice(0, j + 1));
  } catch {
    return null;
  }
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | undefined => (v && typeof v === 'object' ? (v as Obj) : undefined);
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const port = (v: unknown) => (typeof v === 'number' && v > 0 && v < 65536 ? v : undefined);

export function parseDahua(b: Uint8Array, fromIp?: string): Partial<ScanDevice> | null {
  const j = obj(jsonAfterHeader(b, 32));
  const info = obj(obj(j?.params)?.deviceInfo);
  if (!info) return null;
  // Gói tìm kiếm của chính máy khác (method DHDiscover.search) không có deviceInfo nên đã bị loại ở trên.
  const ip = str(obj(info.IPv4Address)?.IPAddress) ?? fromIp;
  if (!ip || !isIpv4(ip)) return null;
  const model = str(info.DeviceType) ?? str(info.DetailType);
  const vendor = str(info.Vendor);
  const g = guessBrand(vendor, model);
  const sdk = port(info.Port);
  const httpPort = port(info.HttpPort);
  return {
    ip,
    brand: g === 'generic' ? 'dahua' : g,
    name: str(info.MachineName),
    model,
    serial: str(info.SerialNo),
    mac: str(info.Mac)?.toLowerCase(),
    httpPort,
    ports: [sdk, httpPort].filter((x): x is number => !!x),
    sources: ['dahua'],
  };
}

// ---------- XMeye ----------

export function xmProbe(): Uint8Array {
  // 0xFF, phiên bản 0, 2 byte dự phòng, phiên 4 byte, số thứ tự 4 byte, 2 byte, mã lệnh 1530 (LE), độ dài 0.
  const b = new Uint8Array(20);
  b[0] = 0xff;
  b[14] = 0xfa;
  b[15] = 0x05;
  return b;
}

/** "0x6401A8C0" (little-endian) → "192.168.1.100". */
export function xmIp(h: string | undefined): string | undefined {
  if (!h || !/^0x[0-9a-f]{8}$/i.test(h)) return undefined;
  const n = parseInt(h.slice(2), 16);
  return [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255].join('.');
}

export function parseXm(b: Uint8Array, fromIp?: string): Partial<ScanDevice> | null {
  if (b[0] !== 0xff) return null;
  const j = obj(jsonAfterHeader(b, 20));
  const net = obj(j?.['NetWork.NetCommon']);
  if (!net) return null;
  const ip = xmIp(str(net.HostIP)) ?? fromIp;
  if (!ip || !isIpv4(ip)) return null;
  const tcp = port(net.TCPPort);
  const httpPort = port(net.HttpPort);
  const model = str(net.DeviceType) ?? str(net.HostName);
  const g = guessBrand(model);
  return {
    ip,
    brand: g,
    model: model && model !== 'LocalHost' ? model : 'Camera XMeye',
    serial: str(net.SN),
    mac: str(net.MAC)?.toLowerCase(),
    httpPort,
    ports: [tcp, httpPort].filter((x): x is number => !!x),
    sources: ['xmeye'],
  };
}

// ---------- SSDP ----------

export const SSDP_SEARCH =
  'M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: ssdp:all\r\n\r\n';

export type SsdpReply = { location?: string; server?: string; usn?: string; st?: string };

export function parseSsdp(raw: string): SsdpReply | null {
  if (!/^(HTTP\/1\.1 200|NOTIFY )/i.test(raw)) return null;
  const h: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/).slice(1)) {
    const i = line.indexOf(':');
    if (i > 0) h[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  return { location: h.location, server: h.server, usn: h.usn, st: h.st ?? h.nt };
}

const CAM_WORDS = /camera|ipc|ip cam|nvr|dvr|xvr|video ?server|webcam|netsurveillance|doorbell/i;

/** Đọc mô tả thiết bị UPnP; null nếu không giống camera/đầu ghi (TV, router, máy in… bị bỏ). */
export function parseUpnpDescription(xml: string, ip: string, hints = ''): Partial<ScanDevice> | null {
  const dev = block(xml, 'device') ?? xml;
  const manufacturer = text(dev, 'manufacturer');
  const model = text(dev, 'modelName') ?? text(dev, 'modelDescription');
  const name = text(dev, 'friendlyName');
  const all = [manufacturer, model, name, text(dev, 'deviceType'), hints].filter(Boolean).join(' ');
  const brand = guessBrand(all);
  if (brand === 'generic' && !CAM_WORDS.test(all)) return null;
  if (brand === 'xiaomi' && !CAM_WORDS.test(all)) return null;
  return { ip, brand, name, model: [manufacturer, model].filter(Boolean).join(' ') || undefined, sources: ['ssdp'] };
}

// ---------- mDNS ----------

export const MDNS_TYPES = ['_rtsp._tcp.', '_axis-video._tcp.', '_hap._tcp.'];

export function parseMdns(s: { name: string; type: string; host?: string | null; port?: number }) {
  if (!s.host || !isIpv4(s.host)) return null;
  const isRtsp = s.type.includes('_rtsp');
  if (!isRtsp && !s.type.includes('axis') && !CAM_WORDS.test(s.name) && !/cam/i.test(s.name)) return null;
  const brand = s.type.includes('axis') ? 'generic' : guessBrand(s.name);
  const p = port(s.port);
  return {
    ip: s.host,
    brand,
    name: s.name.replace(/\\032/g, ' '),
    ports: p ? [p] : [],
    rtspPort: isRtsp ? p : undefined,
    sources: ['mdns'],
  } satisfies Partial<ScanDevice>;
}

// ---------- Cổng & trang web ----------

/** Hãng đoán theo cổng mở: 8000 Hikvision, 37777 Dahua, 34567 XMeye. */
export function brandFromPorts(ports: number[]): BrandId {
  if (ports.includes(37777)) return 'dahua';
  if (ports.includes(8000) && ports.includes(554)) return 'hikvision';
  if (ports.includes(2020) && ports.includes(554)) return 'tapo';
  return 'generic';
}

export function looksLikeCamera(ports: number[]): boolean {
  return ports.some((p) => CAMERA_PORTS.has(p));
}

/** Nhận hãng từ tiêu đề Server và đầu trang web của camera. */
export function brandFromWeb(server: string | null | undefined, html: string): { brand: BrandId; camera: boolean } {
  const s = `${server ?? ''} ${html.slice(0, 4000)}`;
  if (/App-webs|DNVRS-Webs|hikvision|ISAPI/i.test(s)) return { brand: 'hikvision', camera: true };
  if (/ezviz/i.test(s)) return { brand: 'ezviz', camera: true };
  if (/dahua|\/RPC2_Login|WEB SERVICE<\/title>/i.test(s)) return { brand: 'dahua', camera: true };
  if (/kbvision/i.test(s)) return { brand: 'kbvision', camera: true };
  if (/reolink/i.test(s)) return { brand: 'reolink', camera: true };
  if (/uniview|unv/i.test(s)) return { brand: 'uniview', camera: true };
  if (/NETSurveillance|xmeye/i.test(s)) return { brand: 'generic', camera: true };
  const b = guessBrand(s);
  return { brand: b, camera: b !== 'generic' && b !== 'xiaomi' ? true : CAM_WORDS.test(s) };
}

// ---------- Gộp ----------

const RANK: Record<ScanSource, number> = { onvif: 0, sadp: 1, dahua: 2, xmeye: 3, ssdp: 4, mdns: 5, web: 6, port: 7 };

/** Gộp nhiều nguồn về một máy theo IP; nguồn đáng tin hơn thắng khi trùng trường. */
export function mergeScan(parts: Partial<ScanDevice>[]): ScanDevice[] {
  const map = new Map<string, ScanDevice>();
  const sorted = [...parts].sort(
    (a, b) =>
      Math.min(...(a.sources ?? ['port']).map((x) => RANK[x])) -
      Math.min(...(b.sources ?? ['port']).map((x) => RANK[x])),
  );
  for (const p of sorted) {
    if (!p.ip) continue;
    const cur = map.get(p.ip);
    if (!cur) {
      map.set(p.ip, {
        ip: p.ip,
        brand: p.brand ?? 'generic',
        name: p.name,
        model: p.model,
        serial: p.serial,
        mac: p.mac,
        ports: [...new Set(p.ports ?? [])].sort((a, b) => a - b),
        rtspPort: p.rtspPort,
        httpPort: p.httpPort,
        xaddr: p.xaddr,
        activated: p.activated,
        sources: [...new Set(p.sources ?? [])],
      });
      continue;
    }
    if (cur.brand === 'generic' && p.brand && p.brand !== 'generic') cur.brand = p.brand;
    cur.name ??= p.name;
    cur.model ??= p.model;
    cur.serial ??= p.serial;
    cur.mac ??= p.mac;
    cur.rtspPort ??= p.rtspPort;
    cur.httpPort ??= p.httpPort;
    cur.xaddr ??= p.xaddr;
    if (p.activated === false) cur.activated = false;
    else cur.activated ??= p.activated;
    cur.ports = [...new Set([...cur.ports, ...(p.ports ?? [])])].sort((a, b) => a - b);
    cur.sources = [...new Set([...cur.sources, ...(p.sources ?? [])])];
  }
  for (const d of map.values()) {
    if (d.brand === 'generic') d.brand = brandFromPorts(d.ports);
    d.rtspPort ??= d.ports.includes(554) ? 554 : d.ports.includes(8554) ? 8554 : undefined;
    if (d.brand === 'tapo' && d.ports.includes(2020)) d.httpPort ??= 2020;
  }
  const key = (ip: string) =>
    ip
      .split('.')
      .map((n) => n.padStart(3, '0'))
      .join('.');
  return [...map.values()].sort((a, b) => key(a.ip).localeCompare(key(b.ip)));
}

export function isIpv4(ip: string): boolean {
  const p = ip.split('.');
  return p.length === 4 && p.every((x) => /^\d{1,3}$/.test(x) && Number(x) <= 255);
}
