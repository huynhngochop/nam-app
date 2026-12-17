import type { ColorAdjust, TextAnimationType, TransitionType } from './types';

/**
 * Danh mục hiệu ứng engine vẽ được. Phần C (template) và A (giao diện) chỉ dùng mã có ở đây.
 * Thêm mã mới: thêm vào kiểu trong types.ts, vào danh sách này, rồi vào native (VideoEffects.kt).
 */

export interface CatalogItem<T extends string> {
  id: T;
  /** Tên hiện cho người dùng. */
  name: string;
}

export const TRANSITIONS: readonly CatalogItem<TransitionType>[] = [
  { id: 'none', name: 'Không' },
  { id: 'fade', name: 'Mờ dần' },
  { id: 'fade-black', name: 'Qua màn đen' },
  { id: 'fade-white', name: 'Qua màn trắng' },
  { id: 'flash', name: 'Loé sáng' },
  { id: 'zoom-in', name: 'Phóng vào' },
  { id: 'zoom-out', name: 'Thu ra' },
  { id: 'slide-left', name: 'Trượt trái' },
  { id: 'slide-right', name: 'Trượt phải' },
  { id: 'slide-up', name: 'Trượt lên' },
  { id: 'slide-down', name: 'Trượt xuống' },
  { id: 'wipe-left', name: 'Lau trái' },
  { id: 'wipe-right', name: 'Lau phải' },
  { id: 'wipe-up', name: 'Lau lên' },
  { id: 'wipe-down', name: 'Lau xuống' },
  { id: 'circle-open', name: 'Mở tròn' },
  { id: 'blur', name: 'Nhoè' },
  { id: 'spin', name: 'Xoay' },
  { id: 'pixelate', name: 'Ô vuông' },
  { id: 'glitch', name: 'Nhiễu sóng' },
  { id: 'dissolve', name: 'Hoà tan' },
  { id: 'whip', name: 'Lướt nhanh' },
  { id: 'zoom-fade', name: 'Phóng mờ' },
];

/** Vị trí chữ hay dùng (tâm lớp chữ, tỉ lệ khung). */
export const TEXT_POSITIONS = {
  top: { x: 0.5, y: 0.15 },
  center: { x: 0.5, y: 0.5 },
  bottom: { x: 0.5, y: 0.82 },
} as const;

export const TEXT_ANIMATIONS: readonly CatalogItem<TextAnimationType>[] = [
  { id: 'none', name: 'Không' },
  { id: 'fade', name: 'Hiện dần' },
  { id: 'slide-up', name: 'Trượt lên' },
  { id: 'slide-down', name: 'Trượt xuống' },
  { id: 'slide-left', name: 'Trượt sang trái' },
  { id: 'slide-right', name: 'Trượt sang phải' },
  { id: 'zoom', name: 'Phóng to' },
  { id: 'pop', name: 'Bật ra' },
  { id: 'typewriter', name: 'Đánh máy' },
  { id: 'bounce', name: 'Nảy' },
  { id: 'blink', name: 'Nhấp nháy' },
  { id: 'spin', name: 'Xoay vào' },
];

export interface FilterPreset {
  id: string;
  name: string;
  adjust: ColorAdjust;
}

/**
 * Bộ lọc có sẵn. Tất cả là tham số màu (không cần file ảnh), nên gần như không tốn dung lượng.
 * LUT dạng ảnh (nếu sau này cần) đặt qua Filter.lut.
 */
export const FILTER_PRESETS: readonly FilterPreset[] = [
  { id: 'original', name: 'Gốc', adjust: {} },
  { id: 'vivid', name: 'Rực rỡ', adjust: { saturation: 0.35, contrast: 0.12 } },
  { id: 'warm', name: 'Ấm áp', adjust: { temperature: 0.35, saturation: 0.08 } },
  { id: 'cool', name: 'Mát lạnh', adjust: { temperature: -0.35, saturation: 0.05 } },
  { id: 'sunset', name: 'Hoàng hôn', adjust: { temperature: 0.5, tint: 0.15, contrast: 0.1, saturation: 0.15 } },
  { id: 'fresh', name: 'Tươi mát', adjust: { brightness: 0.06, saturation: 0.2, temperature: -0.1, tint: -0.08 } },
  { id: 'film', name: 'Phim cũ', adjust: { contrast: -0.12, saturation: -0.25, temperature: 0.2, vignette: 0.35 } },
  { id: 'fade', name: 'Phai màu', adjust: { contrast: -0.25, brightness: 0.06, saturation: -0.2 } },
  { id: 'mono', name: 'Đen trắng', adjust: { saturation: -1, contrast: 0.1 } },
  { id: 'noir', name: 'Noir', adjust: { saturation: -1, contrast: 0.4, vignette: 0.5 } },
  { id: 'sepia', name: 'Nâu cổ', adjust: { saturation: -0.75, temperature: 0.55, contrast: 0.05 } },
  { id: 'dramatic', name: 'Kịch tính', adjust: { contrast: 0.4, saturation: -0.1, vignette: 0.45 } },
  { id: 'bright', name: 'Sáng trong', adjust: { brightness: 0.15, contrast: -0.05, saturation: 0.05 } },
  { id: 'moody', name: 'Trầm', adjust: { brightness: -0.1, contrast: 0.15, saturation: -0.3, temperature: -0.15 } },
  { id: 'pastel', name: 'Pastel', adjust: { brightness: 0.1, contrast: -0.3, saturation: -0.1, tint: 0.1 } },
  { id: 'teal-orange', name: 'Xanh cam', adjust: { contrast: 0.15, saturation: 0.15, temperature: 0.2, tint: -0.1 } },
  { id: 'food', name: 'Món ngon', adjust: { saturation: 0.25, temperature: 0.2, brightness: 0.05 } },
  { id: 'nature', name: 'Thiên nhiên', adjust: { saturation: 0.3, tint: -0.15, contrast: 0.08 } },
  { id: 'portrait', name: 'Chân dung', adjust: { brightness: 0.05, contrast: -0.05, temperature: 0.12, tint: 0.05 } },
  { id: 'night', name: 'Đêm', adjust: { brightness: -0.12, temperature: -0.4, saturation: -0.15, vignette: 0.4 } },
  {
    id: 'retro',
    name: 'Retro',
    adjust: { contrast: 0.1, saturation: -0.15, temperature: 0.3, tint: 0.12, vignette: 0.3 },
  },
  { id: 'cyber', name: 'Neon', adjust: { contrast: 0.25, saturation: 0.4, tint: 0.35, temperature: -0.25 } },
  { id: 'golden', name: 'Nắng vàng', adjust: { temperature: 0.45, brightness: 0.08, saturation: 0.1 } },
  { id: 'matte', name: 'Lì', adjust: { contrast: -0.35, saturation: -0.05 } },
];

export const DEFAULT_TRANSITION_MS = 500;
export const DEFAULT_ANIMATION_MS = 400;
export const MIN_CLIP_MS = 100;
export const MIN_SPEED = 0.25;
export const MAX_SPEED = 4;

export function findFilterPreset(id: string | undefined): FilterPreset | undefined {
  if (!id) return undefined;
  return FILTER_PRESETS.find((p) => p.id === id);
}
