/**
 * Mật khẩu camera và khoá bí mật tài khoản cloud: chỉ nằm trong SecureStore
 * (Android Keystore / iOS Keychain), không bao giờ vào store thường hay lên máy chủ ở dạng đọc được.
 * Giữ bản sao trong bộ nhớ để lưới 16 ô không phải đọc Keystore 16 lần.
 */
import * as SecureStore from 'expo-secure-store';
import type { Credential } from './types';

const cache = new Map<string, string | null>();
const keyOf = (kind: 'cam' | 'cloud', id: string) => `mn_${kind}_${id.replace(/[^A-Za-z0-9._-]/g, '_')}`;

async function read(key: string): Promise<string | null> {
  if (cache.has(key)) return cache.get(key) ?? null;
  let v: string | null = null;
  try {
    v = await SecureStore.getItemAsync(key);
  } catch {
    v = null;
  }
  cache.set(key, v);
  return v;
}

async function write(key: string, v: string | null) {
  cache.set(key, v);
  try {
    if (v === null) await SecureStore.deleteItemAsync(key);
    else await SecureStore.setItemAsync(key, v);
  } catch {
    // Máy không có Keystore (web): chỉ giữ trong bộ nhớ phiên này.
  }
}

export async function getCredential(camId: string): Promise<Credential | null> {
  const raw = await read(keyOf('cam', camId));
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as Credential;
    return { user: c.user ?? '', pass: c.pass ?? '' };
  } catch {
    return null;
  }
}

export function setCredential(camId: string, cred: Credential | null) {
  return write(keyOf('cam', camId), cred ? JSON.stringify({ user: cred.user, pass: cred.pass }) : null);
}

export async function getCloudSecret(accountId: string): Promise<string | null> {
  return read(keyOf('cloud', accountId));
}

export function setCloudSecret(accountId: string, secret: string | null) {
  return write(keyOf('cloud', accountId), secret);
}

/** Token tạm (access token của cloud hãng) — cũng để trong SecureStore. */
export async function getToken(accountId: string): Promise<{ token: string; exp: number; extra?: string } | null> {
  const raw = await read(keyOf('cloud', `${accountId}_token`));
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
export function setToken(accountId: string, t: { token: string; exp: number; extra?: string } | null) {
  return write(keyOf('cloud', `${accountId}_token`), t ? JSON.stringify(t) : null);
}
