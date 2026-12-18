/** Chữ ký API cloud của hãng (hàm thuần, kiểm thử được). */
import { base64, hex, hmacSha256, md5Hex, sha256Hex, utf8 } from './hash';

/** Imou: bản mới HMAC-SHA256 (khoá = sha256 hex của appSecret) + Base64; bản cũ MD5 hex. */
export function imouSign(time: number, nonce: string, secret: string, mode: 'hmac' | 'md5'): string {
  const raw = `time:${time},nonce:${nonce},appSecret:${secret}`;
  if (mode === 'md5') return md5Hex(raw);
  return base64(hmacSha256(utf8(sha256Hex(secret)), utf8(raw)));
}

/** stringToSign = METHOD \n sha256(body) \n (headers rỗng) \n path?query (query sắp theo khoá). */
export function tuyaStringToSign(method: string, path: string, body: string): string {
  const [p, q] = path.split('?');
  const query = q ? q.split('&').filter(Boolean).sort().join('&') : '';
  return `${method.toUpperCase()}\n${sha256Hex(body)}\n\n${p}${query ? `?${query}` : ''}`;
}

export function tuyaSign(
  clientId: string,
  secret: string,
  t: string,
  nonce: string,
  sts: string,
  accessToken = '',
): string {
  return hex(hmacSha256(utf8(secret), utf8(`${clientId}${accessToken}${t}${nonce}${sts}`))).toUpperCase();
}
