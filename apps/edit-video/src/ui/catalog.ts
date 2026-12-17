/**
 * Danh sách để giao diện hiện cho người chọn. Bộ lọc, chuyển cảnh và hiệu ứng chữ lấy thẳng từ bộ máy video
 * (`src/engine/catalog.ts`), nên chỉ hiện những gì engine vẽ được. Phần còn lại (màu chữ, tốc độ, màu nền) là của giao diện.
 */
import { FILTER_PRESETS, TEXT_ANIMATIONS, TRANSITIONS, type FilterPreset } from '../engine/catalog';

export type EffectItem = { id: string; name: string; swatch?: string };

/** Màu gợi ý cho ô bộ lọc, tính từ tham số màu (không phải ảnh mẫu, nên không tốn dung lượng). */
function swatchOf(f: FilterPreset): string {
  const a = f.adjust;
  const sat = 1 + (a.saturation ?? 0);
  const warm = a.temperature ?? 0;
  const light = 0.55 + (a.brightness ?? 0) * 0.6 - (a.vignette ?? 0) * 0.1;
  const r = 150 + warm * 90 + (a.tint ?? 0) * 40;
  const g = 130 - (a.tint ?? 0) * 40;
  const b = 150 - warm * 90;
  const mean = (r + g + b) / 3;
  const ch = (v: number) =>
    Math.round(Math.max(0, Math.min(255, (mean + (v - mean) * sat) * (light / 0.55))))
      .toString(16)
      .padStart(2, '0');
  return `#${ch(r)}${ch(g)}${ch(b)}`;
}

export const FILTERS: EffectItem[] = FILTER_PRESETS.map((f) => ({ id: f.id, name: f.name, swatch: swatchOf(f) }));
export const TRANSITION_CHOICES: EffectItem[] = TRANSITIONS.map((x) => ({ id: x.id, name: x.name }));
export const TEXT_ANIM_CHOICES: EffectItem[] = TEXT_ANIMATIONS.map((x) => ({ id: x.id, name: x.name }));

export const TEXT_COLORS = ['#FFFFFF', '#111111', '#FFD84D', '#FF7A45', '#FF4D6D', '#A996FF', '#4DD8C0', '#7AD14D'];

export const SPEED_PRESETS = [0.25, 0.5, 1, 1.5, 2, 3, 4];

export const BG_COLORS = ['#000000', '#FFFFFF', '#1A1530', '#F6E7D8', '#2B4A6B', '#FF7A45'];

export function effectName(list: EffectItem[], id: string | undefined): string | undefined {
  return id ? list.find((x) => x.id === id)?.name : undefined;
}
