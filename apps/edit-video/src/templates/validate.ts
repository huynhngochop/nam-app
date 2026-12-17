/**
 * Kiểm tra một template trước khi đưa vào kho: mã nào cũng phải có trong thư viện, thời lượng hợp lý, chữ nằm
 * trong số ô, chuyển cảnh không dài quá nửa ô ngắn hơn (giới hạn của bộ máy video). Dùng trong test và công cụ
 * tools/template-gen, không chạy lúc mở app.
 */
import {
  ASPECTS,
  FILTER_BY_ID,
  FONT_BY_ID,
  LAYOUT_BY_ID,
  MOTION_BY_ID,
  PALETTE_BY_ID,
  TEXT_ANIM_BY_ID,
  TRANSITION_BY_ID,
} from './library';
import { contrastRatio, ENGINE_FILTER_PRESETS, ENGINE_TEXT_ANIMS, ENGINE_TRANSITIONS } from './render';
import { MOOD_BY_ID, THEME_BY_ID } from './styles';
import type { TemplateDef } from './types';

export const LIMITS = {
  minSlots: 1,
  maxSlots: 30,
  minSlotMs: 300,
  maxSlotMs: 15_000,
  maxDurationMs: 90_000,
  maxTextLength: 60,
  minContrast: 3,
} as const;

export function validateTemplate(t: TemplateDef): string[] {
  const e: string[] = [];
  const at = (m: string) => e.push(`${t.id}: ${m}`);
  if (!t.name.trim()) at('thiếu tên');
  if (!THEME_BY_ID.has(t.theme)) at(`chủ đề lạ ${t.theme}`);
  if (!MOOD_BY_ID.has(t.mood)) at(`tâm trạng lạ ${t.mood}`);
  if (!ASPECTS.includes(t.aspect)) at(`tỉ lệ lạ ${t.aspect}`);
  if (!PALETTE_BY_ID.has(t.palette)) at(`bảng màu lạ ${t.palette}`);
  if (!(t.bpm >= 40 && t.bpm <= 220)) at(`bpm ${t.bpm}`);
  const n = t.slots.length;
  if (n < LIMITS.minSlots || n > LIMITS.maxSlots) at(`${n} ô`);
  let total = 0;
  t.slots.forEach((s, i) => {
    total += s.durationMs;
    if (s.durationMs < LIMITS.minSlotMs || s.durationMs > LIMITS.maxSlotMs) at(`ô ${i} dài ${s.durationMs}ms`);
    if (!MOTION_BY_ID.has(s.motion)) at(`ô ${i} chuyển động lạ ${s.motion}`);
    if (!FILTER_BY_ID.has(s.filter)) at(`ô ${i} bộ lọc lạ ${s.filter}`);
    if (s.transition) {
      if (i === n - 1) at('ô cuối có chuyển cảnh');
      if (!TRANSITION_BY_ID.has(s.transition.id)) at(`ô ${i} chuyển cảnh lạ ${s.transition.id}`);
      const next = t.slots[i + 1];
      if (next && s.transition.durationMs > Math.min(s.durationMs, next.durationMs) / 2)
        at(`ô ${i} chuyển cảnh ${s.transition.durationMs}ms dài hơn nửa ô`);
    }
  });
  if (total !== t.durationMs) at(`tổng ${total} khác durationMs ${t.durationMs}`);
  if (total > LIMITS.maxDurationMs) at(`dài ${total}ms`);
  t.texts.forEach((x, i) => {
    if (!x.text.trim() || x.text.length > LIMITS.maxTextLength) at(`chữ ${i} rỗng hoặc dài quá`);
    if (!(x.fromSlot >= 0 && x.fromSlot <= x.toSlot && x.toSlot < n)) at(`chữ ${i} ngoài số ô`);
    if (!FONT_BY_ID.has(x.font)) at(`chữ ${i} font lạ ${x.font}`);
    if (!TEXT_ANIM_BY_ID.has(x.anim)) at(`chữ ${i} hiệu ứng lạ ${x.anim}`);
    if (!LAYOUT_BY_ID.has(x.layout)) at(`chữ ${i} bố cục lạ ${x.layout}`);
  });
  return e;
}

/** Kiểm tra thư viện hiệu ứng khớp với bộ máy video và bảng màu đọc được chữ. */
export function validateLibrary(): string[] {
  const e: string[] = [];
  for (const t of TRANSITION_BY_ID.values())
    if (!ENGINE_TRANSITIONS.includes(t.engine as never)) e.push(`chuyển cảnh ${t.id} → ${t.engine} bộ máy không có`);
  for (const a of TEXT_ANIM_BY_ID.values())
    if (!ENGINE_TEXT_ANIMS.includes(a.engine as never)) e.push(`hiệu ứng chữ ${a.id} → ${a.engine} bộ máy không có`);
  for (const f of FILTER_BY_ID.values()) {
    if (!ENGINE_FILTER_PRESETS.includes(f.preset)) e.push(`bộ lọc ${f.id} → ${f.preset} bộ máy không có`);
    for (const [k, v] of Object.entries(f.adjust)) {
      const max = k === 'hue' ? 180 : 1;
      if (!(Number.isFinite(v) && Math.abs(v!) <= max)) e.push(`bộ lọc ${f.id} ${k}=${v}`);
    }
  }
  for (const p of PALETTE_BY_ID.values()) {
    for (const c of [p.bg, p.fg, p.accent, p.stroke]) if (!/^#[0-9a-fA-F]{6}$/.test(c)) e.push(`màu ${p.id} ${c}`);
    if (contrastRatio(p.fg, p.stroke) < LIMITS.minContrast) e.push(`bảng màu ${p.id}: chữ và viền quá giống nhau`);
  }
  return e;
}
