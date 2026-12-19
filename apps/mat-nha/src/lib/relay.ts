/**
 * Phần thuần (không native) của xem từ xa qua Hub: phòng relay, tách/đổi địa chỉ RTSP, có cùng mạng không.
 * Xem `modules/cam-kit/.../Tunnel.kt` cho đường hầm.
 */
import { sha256Hex } from './hash';
import { normalizeCode } from './seal';

/** Phòng trên relay: không lộ mã chia sẻ, chỉ người có mã mới tính ra được. */
export const relayRoom = (code: string) => sha256Hex(`${normalizeCode(code)}:relay`);

/** host và cổng của một địa chỉ rtsp:// (cổng mặc định 554). null nếu không phải RTSP. */
export function rtspHostPort(url: string): { host: string; port: number } | null {
  const m = /^rtsps?:\/\/(?:[^@/]*@)?(\[[^\]]+\]|[^:/?#]+)(?::(\d+))?/i.exec(url);
  if (!m) return null;
  return { host: m[1].replace(/^\[|\]$/g, ''), port: m[2] ? Number(m[2]) : 554 };
}

/** Đổi host:cổng của địa chỉ RTSP sang 127.0.0.1:port (giữ tài khoản, đường dẫn). */
export function toLocalTunnel(url: string, port: number): string {
  return url.replace(/^(rtsps?:\/\/(?:[^@/]*@)?)(\[[^\]]+\]|[^:/?#]+)(?::\d+)?/i, `$1127.0.0.1:${port}`);
}

function ipNum(ip: string): number | null {
  const p = ip.split('.');
  if (p.length !== 4) return null;
  let n = 0;
  for (const x of p) {
    const v = Number(x);
    if (!/^\d{1,3}$/.test(x) || v > 255) return null;
    n = n * 256 + v;
  }
  return n;
}

/** Hai địa chỉ IPv4 có cùng mạng (theo độ dài tiền tố) không. Không biết thì coi như khác mạng. */
export function sameSubnet(a: string | null, b: string, prefix: number): boolean {
  const x = a ? ipNum(a) : null;
  const y = ipNum(b);
  if (x === null || y === null || prefix <= 0 || prefix > 32) return false;
  const size = 2 ** (32 - prefix);
  return Math.floor(x / size) === Math.floor(y / size);
}

/** Danh sách "ip:port" mà Hub cho phép mở, từ địa chỉ RTSP các camera của một địa điểm. */
export function allowedTargets(urls: (string | null | undefined)[]): string[] {
  const out = new Set<string>();
  for (const u of urls) {
    const hp = u ? rtspHostPort(u) : null;
    if (hp) out.add(`${hp.host}:${hp.port}`);
  }
  return [...out];
}
