/** Đọc gói trả lời WS-Discovery (ProbeMatch) thành thông tin camera tìm thấy. */
import { guessBrand } from '../brands';
import { block, decode, text } from '../lib/xml';
import { hostOf } from '../lib/net';
import type { BrandId } from '../types';

export type Found = {
  ip: string;
  /** Địa chỉ dịch vụ device ONVIF, ưu tiên cùng IP với gói trả lời. */
  xaddr: string;
  name?: string;
  hardware?: string;
  brand: BrandId;
};

export function parseProbeMatch(ip: string, xml: string): Found | null {
  const match = block(xml, 'ProbeMatch');
  if (match === undefined) return null;
  const xaddrs = (text(match, 'XAddrs') ?? '').split(/\s+/).filter((u) => /^https?:\/\//i.test(u));
  if (!xaddrs.length) return null;
  const sameIp = xaddrs.find((u) => hostOf(u) === ip) ?? xaddrs.find((u) => !/\[|::/.test(u)) ?? xaddrs[0];
  const scopes = (text(match, 'Scopes') ?? '').split(/\s+/);
  const scope = (key: string) => {
    const s = scopes.find((x) => x.toLowerCase().includes(`onvif.org/${key}/`));
    if (!s) return undefined;
    try {
      return decodeURIComponent(decode(s.slice(s.toLowerCase().indexOf(`/${key}/`) + key.length + 2))).replace(
        /_/g,
        ' ',
      );
    } catch {
      return s;
    }
  };
  const name = scope('name');
  const hardware = scope('hardware');
  return { ip, xaddr: sameIp, name, hardware, brand: guessBrand(name, hardware, scopes.join(' ')) };
}

/** Gộp kết quả (một camera có thể trả lời nhiều lần), giữ thứ tự IP tăng dần. */
export function mergeFound(list: Found[]): Found[] {
  const map = new Map<string, Found>();
  for (const f of list) if (!map.has(f.ip)) map.set(f.ip, f);
  const key = (ip: string) =>
    ip
      .split('.')
      .map((n) => n.padStart(3, '0'))
      .join('.');
  return [...map.values()].sort((a, b) => key(a.ip).localeCompare(key(b.ip)));
}

/** Danh sách IP trong mạng /24 của điện thoại (bỏ IP của chính nó), để quét cổng RTSP. */
export function subnetHosts(ip: string | null | undefined, prefix: number): string[] {
  if (!ip || !/^\d+\.\d+\.\d+\.\d+$/.test(ip) || prefix < 16) return [];
  const parts = ip.split('.');
  const base = parts.slice(0, 3).join('.');
  const out: string[] = [];
  for (let i = 1; i < 255; i++) if (String(i) !== parts[3]) out.push(`${base}.${i}`);
  return out;
}
