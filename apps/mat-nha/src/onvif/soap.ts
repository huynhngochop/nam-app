/**
 * Gọi SOAP tới camera ONVIF: phong bì SOAP 1.2, chữ ký WS-Security UsernameToken (PasswordDigest),
 * tự bù lệch giờ giữa điện thoại và camera (camera từ chối chữ ký nếu giờ lệch nhiều),
 * thử lại bằng HTTP Digest khi camera đòi.
 */
import { base64, concat, randomBytes, sha1, utf8 } from '../lib/hash';
import { httpFetch } from '../lib/net';
import { escapeXml, fault, text } from '../lib/xml';
import type { Credential } from '../types';

export const NS = {
  s: 'http://www.w3.org/2003/05/soap-envelope',
  tds: 'http://www.onvif.org/ver10/device/wsdl',
  trt: 'http://www.onvif.org/ver10/media/wsdl',
  tptz: 'http://www.onvif.org/ver20/ptz/wsdl',
  tt: 'http://www.onvif.org/ver10/schema',
  tev: 'http://www.onvif.org/ver10/events/wsdl',
  wsnt: 'http://docs.oasis-open.org/wsn/b-2',
  wsa: 'http://www.w3.org/2005/08/addressing',
  trp: 'http://www.onvif.org/ver10/replay/wsdl',
  trc: 'http://www.onvif.org/ver10/recording/wsdl',
};

const NS_ATTRS = Object.entries(NS)
  .map(([k, v]) => `xmlns:${k}="${v}"`)
  .join(' ');

export class OnvifError extends Error {
  constructor(
    msg: string,
    public code: 'AUTH' | 'NETWORK' | 'FAULT' | 'HTTP',
    public detail?: string,
  ) {
    super(msg);
  }
}

/** Độ lệch giờ (ms) camera − điện thoại, theo host. */
const clockOffset = new Map<string, number>();
export const setClockOffset = (host: string, ms: number) => clockOffset.set(host, ms);

function hostKey(url: string) {
  return /^[a-z]+:\/\/([^/]+)/i.exec(url)?.[1] ?? url;
}

/** Phần chữ ký WS-Security. nonce/created truyền vào để test đúng với giá trị chuẩn. */
export function securityHeader(cred: Credential, created: string, nonce: Uint8Array): string {
  const digest = base64(sha1(concat(nonce, utf8(created), utf8(cred.pass))));
  return (
    '<wsse:Security s:mustUnderstand="1" xmlns:wsse="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd" ' +
    'xmlns:wsu="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd">' +
    `<wsse:UsernameToken><wsse:Username>${escapeXml(cred.user)}</wsse:Username>` +
    '<wsse:Password Type="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest">' +
    `${digest}</wsse:Password>` +
    '<wsse:Nonce EncodingType="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-soap-message-security-1.0#Base64Binary">' +
    `${base64(nonce)}</wsse:Nonce><wsu:Created>${created}</wsu:Created></wsse:UsernameToken></wsse:Security>`
  );
}

export function envelope(body: string, header = ''): string {
  return `<?xml version="1.0" encoding="UTF-8"?><s:Envelope ${NS_ATTRS}><s:Header>${header}</s:Header><s:Body>${body}</s:Body></s:Envelope>`;
}

export type SoapOpts = {
  timeoutMs?: number;
  /** Thêm header WS-Addressing (PullMessages cần To = địa chỉ subscription). */
  action?: string;
  to?: string;
};

export async function soap(url: string, body: string, cred?: Credential | null, opts: SoapOpts = {}): Promise<string> {
  const host = hostKey(url);
  const build = () => {
    let header = '';
    if (opts.action) header += `<wsa:Action>${opts.action}</wsa:Action>`;
    if (opts.to) header += `<wsa:To>${escapeXml(opts.to)}</wsa:To>`;
    if (cred && cred.user) {
      const created = new Date(Date.now() + (clockOffset.get(host) ?? 0)).toISOString().replace(/\.\d+Z$/, 'Z');
      header += securityHeader(cred, created, randomBytes(16));
    }
    return envelope(body, header);
  };
  const send = async () => {
    let res: Response;
    try {
      res = await httpFetch(
        url,
        {
          method: 'POST',
          body: build(),
          headers: { 'content-type': 'application/soap+xml; charset=utf-8' },
          timeoutMs: opts.timeoutMs ?? 6000,
        },
        cred,
      );
    } catch (e) {
      throw new OnvifError('Không kết nối được camera', 'NETWORK', (e as Error)?.message);
    }
    return { status: res.status, xml: await res.text() };
  };

  let r = await send();
  let f = fault(r.xml);
  // Lệch giờ: đọc giờ camera (không cần đăng nhập) rồi ký lại một lần.
  if (cred?.user && (r.status === 400 || r.status === 401 || r.status === 500) && f && isAuthFault(f.code + f.reason)) {
    const camTime = await getSystemTime(url).catch(() => null);
    if (camTime) {
      setClockOffset(host, camTime.getTime() - Date.now());
      r = await send();
      f = fault(r.xml);
    }
  }
  if (f) {
    if (isAuthFault(f.code + f.reason) || r.status === 401)
      throw new OnvifError('Sai tài khoản hoặc mật khẩu', 'AUTH', f.code);
    throw new OnvifError(f.reason || f.code, 'FAULT', f.code);
  }
  if (r.status === 401) throw new OnvifError('Sai tài khoản hoặc mật khẩu', 'AUTH');
  if (r.status >= 400) throw new OnvifError(`Camera trả lỗi HTTP ${r.status}`, 'HTTP', String(r.status));
  return r.xml;
}

function isAuthFault(s: string) {
  return /NotAuthorized|Sender.*auth|authority|FailedAuthentication|Unauthorized|InvalidSecurity/i.test(s);
}

/** Giờ của camera (UTC). Không cần đăng nhập theo chuẩn ONVIF. */
export async function getSystemTime(deviceUrl: string): Promise<Date | null> {
  const res = await httpFetch(deviceUrl, {
    method: 'POST',
    body: envelope('<tds:GetSystemDateAndTime/>'),
    headers: { 'content-type': 'application/soap+xml; charset=utf-8' },
    timeoutMs: 4000,
  });
  return parseSystemTime(await res.text());
}

export function parseSystemTime(xml: string): Date | null {
  const utc = /<(?:\w+:)?UTCDateTime>([\s\S]*?)<\/(?:\w+:)?UTCDateTime>/.exec(xml)?.[1];
  if (!utc) return null;
  const n = (k: string) => Number(text(utc, k) ?? NaN);
  const d = new Date(Date.UTC(n('Year'), n('Month') - 1, n('Day'), n('Hour'), n('Minute'), n('Second')));
  return isNaN(d.getTime()) ? null : d;
}
