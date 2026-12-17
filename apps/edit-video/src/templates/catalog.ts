/**
 * Kho template: mẫu tay đọc một lần khi cần, mẫu sinh dựng theo yêu cầu và giữ trong bộ nhớ đệm nhỏ (LRU),
 * không bao giờ dựng cả 200.000 mẫu cùng lúc.
 */
import handA from './data/hand-a';
import handB from './data/hand-b';
import { parseHandTemplates } from './dsl';
import { GEN_COUNT, generate, genId, parseGenId } from './generator';
import { PALETTE_BY_ID } from './library';
import { MOOD_BY_ID, THEME_BY_ID } from './styles';
import type { TemplateCard, TemplateDef } from './types';

const HAND_SOURCES = [handA, handB];

let hand: { list: TemplateDef[]; byId: Map<string, TemplateDef>; errors: string[] } | null = null;

/** Mẫu tay theo thứ tự biên tập (hiện đầu lưới). Đọc và kiểm cú pháp ở lần gọi đầu. */
export function handTemplates(): TemplateDef[] {
  return loadHand().list;
}

export function handParseErrors(): string[] {
  return loadHand().errors;
}

function loadHand() {
  if (!hand) {
    const list: TemplateDef[] = [];
    const errors: string[] = [];
    for (const src of HAND_SOURCES) {
      const r = parseHandTemplates(src);
      list.push(...r.templates);
      errors.push(...r.errors);
    }
    hand = { list, byId: new Map(list.map((t) => [t.id, t])), errors };
  }
  return hand;
}

const CACHE_MAX = 300;
const cache = new Map<string, TemplateDef>();

/** Template theo mã (`h-001`, `g1-123`), hoặc null nếu mã không tồn tại. */
export function getTemplate(id: string): TemplateDef | null {
  const h = loadHand().byId.get(id);
  if (h) return h;
  const hit = cache.get(id);
  if (hit) {
    cache.delete(id);
    cache.set(id, hit);
    return hit;
  }
  const k = parseGenId(id);
  if (k < 0) return null;
  const t = generate(k);
  cache.set(id, t);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
  return t;
}

export function templateCard(id: string): TemplateCard | null {
  const t = getTemplate(id);
  if (!t) return null;
  const p = PALETTE_BY_ID.get(t.palette)!;
  const title = t.texts.find((x) => x.role === 'title') ?? t.texts[0];
  return {
    id: t.id,
    name: t.name,
    featured: t.source === 'hand',
    theme: t.theme,
    themeName: THEME_BY_ID.get(t.theme)?.name ?? t.theme,
    mood: t.mood,
    moodName: MOOD_BY_ID.get(t.mood)?.name ?? t.mood,
    aspect: t.aspect,
    slotCount: t.slots.length,
    durationMs: t.durationMs,
    colors: { bg: p.bg, fg: p.fg, accent: p.accent, stroke: p.stroke },
    title: title?.text ?? t.name,
    font: title?.font ?? 'be-vietnam-pro',
  };
}

/** Tổng số template duyệt được trong app (mẫu tay + mẫu sinh). */
export function templateCount(): { hand: number; generated: number; total: number } {
  const n = handTemplates().length;
  return { hand: n, generated: GEN_COUNT, total: n + GEN_COUNT };
}

export { genId };
