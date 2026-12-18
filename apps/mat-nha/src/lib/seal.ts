/**
 * Mã hoá đầu-cuối cho chia sẻ gia đình (hàm thuần, kiểm thử được):
 * id tra cứu = sha256(mã + ":id"), khoá = sha256(mã + ":key"), mã hoá bằng dòng khoá HMAC-SHA256 (CTR) + thẻ HMAC.
 */
import { base64, concat, fromBase64, fromUtf8, hex, hmacSha256, randomBytes, sha256, utf8 } from './hash';

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function newShareCode(): string {
  return Array.from(randomBytes(10), (b) => ALPHA[b % ALPHA.length]).join('');
}
export const normalizeCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

export const shareIdOf = (code: string) => hex(sha256(utf8(`${normalizeCode(code)}:id`)));
const keyOf = (code: string) => sha256(utf8(`${normalizeCode(code)}:key`));

function stream(key: Uint8Array, nonce: Uint8Array, n: number): Uint8Array {
  const out = new Uint8Array(n);
  for (let i = 0, ctr = 0; i < n; ctr++) {
    const block = hmacSha256(
      key,
      concat(nonce, Uint8Array.of(ctr >>> 24, (ctr >>> 16) & 255, (ctr >>> 8) & 255, ctr & 255)),
    );
    for (let j = 0; j < block.length && i < n; j++, i++) out[i] = block[j];
  }
  return out;
}

export function seal(code: string, plain: string): string {
  const key = keyOf(code);
  const nonce = randomBytes(16);
  const data = utf8(plain);
  const ks = stream(key, nonce, data.length);
  const ct = data.map((b, i) => b ^ ks[i]);
  const tag = hmacSha256(key, concat(utf8('tag'), nonce, ct)).slice(0, 16);
  return base64(concat(nonce, tag, ct));
}

export function open(code: string, sealed: string): string {
  const key = keyOf(code);
  const all = fromBase64(sealed);
  const nonce = all.slice(0, 16);
  const tag = all.slice(16, 32);
  const ct = all.slice(32);
  const want = hmacSha256(key, concat(utf8('tag'), nonce, ct)).slice(0, 16);
  if (hex(want) !== hex(tag)) throw new Error('Mã chia sẻ không đúng');
  const ks = stream(key, nonce, ct.length);
  return fromUtf8(ct.map((b, i) => b ^ ks[i]));
}
