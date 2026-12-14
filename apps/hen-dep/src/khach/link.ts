/** Đọc link tiệm gửi. Không phụ thuộc React Native (chạy được trong test). */

/** Mã tiệm hợp lệ (giống trang đặt lịch web). */
export const validSlug = (s: string) => /^[a-z0-9][a-z0-9-]{2,39}$/.test(s);

/** Lấy mã tiệm, link riêng, mã giới thiệu từ một link tiệm gửi (web hoặc hendep://). */
export function parseLink(text: string): { slug: string; token?: string; ref?: string } | null {
  const t = text.trim();
  if (validSlug(t.toLowerCase())) return { slug: t.toLowerCase() };
  const q = t.split('?')[1];
  if (!q) return null;
  const p = new URLSearchParams(q.split('#')[0]);
  const slug = (p.get('s') ?? '').toLowerCase();
  if (!validSlug(slug)) return null;
  const token = p.get('t') ?? undefined;
  const ref = (p.get('ref') ?? '').toUpperCase();
  return {
    slug,
    token: token && /^[A-Za-z0-9_-]{16,64}$/.test(token) ? token : undefined,
    ref: /^[A-Z2-9]{6}$/.test(ref) ? ref : undefined,
  };
}
