/**
 * Luật kiếm tiền bằng quảng cáo, hàm thuần (kiểm thử ở tests/edit-video-p0.test.ts).
 *
 * Miễn phí mãi: xuất 1080p 30 khung hình, không hình mờ, nhạc trong máy, mẫu tay và phần lớn mẫu sinh, 4 phông.
 * Mở 24 giờ bằng một quảng cáo có thưởng (người dùng tự bấm "Xem quảng cáo để mở"):
 * - gói mẫu cao cấp (mẫu sinh tâm trạng Sang trọng và Điện ảnh),
 * - xuất 2K (1440p) và 60 khung hình/giây,
 * - 8 phông chữ thêm.
 * Chữ đã dùng phông thêm vẫn giữ sau khi hết hạn; dự án làm từ mẫu cao cấp vẫn mở và xuất bình thường.
 */
import type { InterstitialRule } from '@nam/ads';

export const PERK_MS = 24 * 60 * 60 * 1000;

/** Quảng cáo xen kẽ sau khi xuất: bỏ qua 2 video đầu, cách nhau ít nhất 3 phút. */
export const AFTER_EXPORT_INTERSTITIAL: InterstitialRule = { skipFirst: 2, minGapMs: 3 * 60 * 1000 };

/** Khung quảng cáo giữa màn xuất chỉ hiện khi lượt xuất đã chạy quá chừng này (video ngắn xuất xong là thôi). */
export const EXPORT_MREC_AFTER_MS = 5000;

const PREMIUM_MOODS = new Set(['sang-trong', 'dien-anh']);

export function isPremiumTemplate(card: { featured: boolean; mood: string }): boolean {
  return !card.featured && PREMIUM_MOODS.has(card.mood);
}

/** Phông miễn phí (id trong src/templates/library.ts FONTS). Các phông còn lại cần mở quyền lợi. */
export const FREE_FONT_IDS = ['be-vietnam-pro', 'montserrat', 'lexend', 'nunito'] as const;

export function isPremiumFont(id: string): boolean {
  return !(FREE_FONT_IDS as readonly string[]).includes(id);
}

/** Quyền lợi còn hạn không. `free`: không có quảng cáo có thưởng (ẩn quảng cáo, chưa có mã) thì mở sẵn cho mọi người. */
export function perksActive(perksUntil: number, now: number, free: boolean): boolean {
  return free || perksUntil > now;
}

/** Hạn mới sau khi xem xong một quảng cáo có thưởng (cộng dồn từ hạn cũ nếu còn, tối đa 48 giờ tính từ bây giờ). */
export function extendPerks(perksUntil: number, now: number): number {
  return Math.min(Math.max(perksUntil, now) + PERK_MS, now + 2 * PERK_MS);
}

export type ExportQuality = 720 | 1080 | 1440;

export function isPremiumExport(height: ExportQuality, fps: number): boolean {
  return height > 1080 || fps > 30;
}
