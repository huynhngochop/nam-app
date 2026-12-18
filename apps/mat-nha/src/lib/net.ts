/**
 * Mạng: ghép tài khoản vào URL luồng, ẩn mật khẩu khi hiển thị, HTTP có hỗ trợ xác thực Digest
 * (nhiều camera chỉ nhận Digest cho ảnh chụp và ONVIF), hết giờ chờ.
 */
import { base64, hex, md5, randomBytes, utf8 } from './hash';
import type { Credential } from '../types';

export function withCredentials(url: string, cred?: Credential | null): string {
  if (!cred || (!cred.user && !cred.pass)) return url;
  const m = /^([a-z][a-z0-9+.-]*:\/\/)(?:[^@/]*@)?(.*)$/i.exec(url);
  if (!m) return url;
  const user = encodeURIComponent(cred.user);
  const pass = cred.pass ? `:${encodeURIComponent(cred.pass)}` : '';
  return `${m[1]}${user}${pass}@${m[2]}`;
}

/** Bỏ tài khoản khỏi URL (để lưu và hiển thị). */
export function stripCredentials(url: string): string {
  return url.replace(/^([a-z][a-z0-9+.-]*:\/\/)[^@/]*@/i, '$1');
}

/** Tài khoản nằm sẵn trong URL người dùng dán vào. */
export function credentialsIn(url: string): Credential | null {
  const m = /^[a-z][a-z0-9+.-]*:\/\/([^@/:]*)(?::([^@/]*))?@/i.exec(url);
  if (!m) return null;
  const dec = (s: string) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  };
  return { user: dec(m[1] ?? ''), pass: dec(m[2] ?? '') };
}

export function rtspUrl(host: string, port: number | undefined, path: string): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  const h = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
  return `rtsp://${h}${port && port !== 554 ? `:${port}` : ''}${p}`;
}

/** Thay host trong URL camera trả về (nhiều camera trả IP nội bộ khác, hoặc 0.0.0.0). */
export function replaceHost(url: string, host: string): string {
  try {
    const m = /^([a-z][a-z0-9+.-]*:\/\/)(?:[^@/]*@)?([^/:?#]+)(.*)$/i.exec(url);
    if (!m) return url;
    return `${m[1]}${host}${m[3]}`;
  } catch {
    return url;
  }
}

export function hostOf(url: string): string | undefined {
  return /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/]*@)?\[?([^\]/:?#]+)/i.exec(url)?.[1];
}

export function isPrivateIp(ip: string): boolean {
  return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|127\.)/.test(ip);
}

export class TimeoutError extends Error {
  constructor() {
    super('Hết thời gian chờ');
  }
}

type Init = { method?: string; body?: string; headers?: Record<string, string>; timeoutMs?: number };

async function timed(url: string, init: Init, extra: Record<string, string> = {}): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), init.timeoutMs ?? 6000);
  try {
    return await fetch(url, {
      method: init.method ?? 'GET',
      body: init.body,
      headers: { ...(init.headers ?? {}), ...extra },
      signal: ctrl.signal,
    });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw new TimeoutError();
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export function parseChallenge(h: string): Record<string, string> {
  const out: Record<string, string> = {};
  const body = h.replace(/^\s*Digest\s+/i, '');
  const re = /([a-z0-9_-]+)\s*=\s*(?:"([^"]*)"|([^,\s]+))/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) out[m[1].toLowerCase()] = m[2] ?? m[3] ?? '';
  return out;
}

/** Chuỗi Authorization Digest (RFC 7616, MD5, qop=auth). nc/cnonce truyền vào để test được. */
export function digestHeader(
  method: string,
  uri: string,
  cred: Credential,
  ch: Record<string, string>,
  nc = '00000001',
  cnonce = hex(randomBytes(8)),
): string {
  const ha1 = hex(md5(utf8(`${cred.user}:${ch.realm ?? ''}:${cred.pass}`)));
  const ha2 = hex(md5(utf8(`${method}:${uri}`)));
  const qop = (ch.qop ?? '')
    .split(',')
    .map((s) => s.trim())
    .includes('auth')
    ? 'auth'
    : '';
  const response = qop
    ? hex(md5(utf8(`${ha1}:${ch.nonce}:${nc}:${cnonce}:${qop}:${ha2}`)))
    : hex(md5(utf8(`${ha1}:${ch.nonce}:${ha2}`)));
  const parts = [
    `username="${cred.user}"`,
    `realm="${ch.realm ?? ''}"`,
    `nonce="${ch.nonce ?? ''}"`,
    `uri="${uri}"`,
    `response="${response}"`,
    'algorithm=MD5',
  ];
  if (ch.opaque) parts.push(`opaque="${ch.opaque}"`);
  if (qop) parts.push(`qop=${qop}`, `nc=${nc}`, `cnonce="${cnonce}"`);
  return `Digest ${parts.join(', ')}`;
}

function pathOf(url: string) {
  const m = /^[a-z]+:\/\/[^/]+(\/[^#]*)?/i.exec(url);
  return m?.[1] || '/';
}

/** fetch có tự xử lý 401 Basic/Digest. URL không kèm tài khoản. */
export async function httpFetch(url: string, init: Init = {}, cred?: Credential | null): Promise<Response> {
  const first = await timed(url, init);
  if (first.status !== 401 || !cred) return first;
  const challenge = first.headers.get('www-authenticate') ?? '';
  if (/^\s*digest/i.test(challenge)) {
    const ch = parseChallenge(challenge);
    return timed(url, init, { authorization: digestHeader(init.method ?? 'GET', pathOf(url), cred, ch) });
  }
  return timed(url, init, { authorization: `Basic ${base64(utf8(`${cred.user}:${cred.pass}`))}` });
}
