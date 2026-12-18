/**
 * Điểm an ninh 0–100 và việc cần làm. Chạy trên máy, không gửi gì đi.
 * Mật khẩu chỉ được kiểm tra với danh sách mật khẩu mặc định phổ biến, không lưu kết quả kèm mật khẩu.
 */
import type { Camera, CamEvent, Credential } from '../types';

export const COMMON_PASSWORDS = [
  '',
  'admin',
  '12345',
  '123456',
  '1234',
  '888888',
  '666666',
  '00000000',
  'password',
  'admin123',
  'Admin123',
  '123456789',
  '1111',
  '111111',
  'abc123',
];

export type Issue = { id: string; camId?: string; title: string; fix: string; weight: number };

export function weakPassword(c: Credential | null | undefined): boolean {
  if (!c) return false;
  return COMMON_PASSWORDS.includes(c.pass) || c.pass.length < 6 || c.pass.toLowerCase() === c.user.toLowerCase();
}

export function securityReport(opts: {
  cams: Camera[];
  creds: Record<string, Credential | null>;
  events: CamEvent[];
  appLock: boolean;
  now?: number;
}): { score: number; issues: Issue[] } {
  const now = opts.now ?? Date.now();
  const issues: Issue[] = [];
  for (const c of opts.cams) {
    if ((c.connector === 'onvif' || c.connector === 'rtsp') && weakPassword(opts.creds[c.id])) {
      issues.push({
        id: `weak-${c.id}`,
        camId: c.id,
        title: `${c.name}: mật khẩu yếu hoặc mặc định`,
        fix: 'Đổi mật khẩu trong app của hãng hoặc trang quản trị camera, rồi cập nhật trong Mắt Nhà.',
        weight: 12,
      });
    }
    const last = opts.events.find((e) => e.camId === c.id && (e.kind === 'offline' || e.kind === 'online'));
    if (last?.kind === 'offline' && now - last.at < 86_400_000) {
      issues.push({
        id: `off-${c.id}`,
        camId: c.id,
        title: `${c.name}: đang mất kết nối`,
        fix: 'Kiểm tra nguồn điện và Wi‑Fi của camera.',
        weight: 8,
      });
    }
    if (
      c.host &&
      !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(c.host) &&
      c.connector !== 'ezviz' &&
      c.connector !== 'imou' &&
      c.connector !== 'tuya'
    ) {
      issues.push({
        id: `public-${c.id}`,
        camId: c.id,
        title: `${c.name}: đang xem qua địa chỉ internet công khai`,
        fix: 'Camera mở cổng ra internet rất dễ bị dò mật khẩu. Nên tắt mở cổng trên router và xem từ xa qua Hub.',
        weight: 15,
      });
    }
  }
  if (!opts.appLock && opts.cams.length) {
    issues.push({
      id: 'applock',
      title: 'Chưa khoá app',
      fix: 'Bật khoá bằng vân tay để người khác cầm máy không xem được camera.',
      weight: 6,
    });
  }
  const score = Math.max(0, Math.min(100, 100 - issues.reduce((n, i) => n + i.weight, 0)));
  return { score: opts.cams.length ? score : 0, issues: issues.sort((a, b) => b.weight - a.weight) };
}
