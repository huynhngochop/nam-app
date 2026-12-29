/**
 * Mật khẩu đọc được từ nhãn camera (mã QR) chờ màn thêm camera dùng. Chỉ giữ trong bộ nhớ, không qua tham số
 * điều hướng (tham số có thể bị ghi lại), lấy ra một lần rồi xoá; sau 10 phút tự bỏ.
 */
import type { Credential } from './types';

type Pending = { key: string; cred: Credential; at: number };
let pending: Pending | null = null;
const TTL_MS = 10 * 60_000;

/** key: địa chỉ ONVIF (xaddr), IP camera hoặc 'url'. */
export function setPrefill(key: string, cred: Credential) {
  pending = { key, cred, at: Date.now() };
}

export function takePrefill(key: string | undefined): Credential | null {
  const p = pending;
  if (!p || !key || p.key !== key) return null;
  pending = null;
  return Date.now() - p.at < TTL_MS ? p.cred : null;
}
