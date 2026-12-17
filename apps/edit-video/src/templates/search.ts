/**
 * Tìm và lọc template. Mẫu sinh có chỉ mục dạng mảng byte (5 byte mỗi mẫu, ~1 MB cho 200.000 mẫu), dựng từng
 * khúc sau khi màn đầu hiện ra (warmTemplateIndex) để không chặn giao diện. Kết quả trả về là danh sách mã theo
 * trang; giao diện chỉ dựng thẻ cho mẫu đang hiện (templateCard).
 *
 * Tìm bằng chữ: câu tìm được bỏ dấu, các cụm khớp chủ đề, tâm trạng, khung hình, độ dài thành bộ lọc
 * ("sinh nhat doc ngan" → chủ đề Sinh nhật, khung 9:16, ≤ 12 giây). Từ còn lại chỉ khớp tên và thẻ mẫu tay.
 */
import { handTemplates } from './catalog';
import { GEN_COUNT, genDigits, genId } from './generator';
import { ASPECTS, type Aspect } from './library';
import { MOODS, THEMES } from './styles';
import { fold } from './text';
import type { TemplateDef } from './types';

export type TemplateQuery = {
  text?: string;
  theme?: string;
  mood?: string;
  aspect?: Aspect;
  minSlots?: number;
  maxSlots?: number;
  minDurationMs?: number;
  maxDurationMs?: number;
  /** Chỉ mẫu nổi bật (thiết kế tay). */
  featuredOnly?: boolean;
};

export type TemplatePage = { ids: string[]; total: number };

type Facets = Omit<TemplateQuery, 'text'>;

// ---------- Chỉ mục mẫu sinh ----------

type GenIndex = { theme: Uint8Array; mood: Uint8Array; aspect: Uint8Array; slots: Uint8Array; dur: Uint8Array };
let index: GenIndex | null = null;
let warming: Promise<GenIndex> | null = null;

const THEME_POS = new Map(THEMES.map((t, i) => [t.id, i]));
const MOOD_POS = new Map(MOODS.map((m, i) => [m.id, i]));

const nextTick = () => new Promise<void>((r) => setTimeout(r, 0));

/**
 * Dựng chỉ mục mẫu sinh theo từng khúc, nhường luồng JS giữa các khúc. Gọi sau khi màn đầu hiện ra:
 * `InteractionManager.runAfterInteractions(() => warmTemplateIndex())`. Gọi nhiều lần chỉ dựng một lần.
 */
export function warmTemplateIndex(chunk = 4000, yieldFn: () => Promise<void> = nextTick): Promise<void> {
  if (!warming) {
    warming = (async () => {
      const idx: GenIndex = {
        theme: new Uint8Array(GEN_COUNT),
        mood: new Uint8Array(GEN_COUNT),
        aspect: new Uint8Array(GEN_COUNT),
        slots: new Uint8Array(GEN_COUNT),
        dur: new Uint8Array(GEN_COUNT),
      };
      for (let start = 0; start < GEN_COUNT; start += chunk) {
        const end = Math.min(GEN_COUNT, start + chunk);
        for (let k = start; k < end; k++) {
          const d = genDigits(k);
          const r = d.space.rhythms[d.rhythm];
          idx.theme[k] = THEME_POS.get(d.space.themes[d.theme].id)!;
          idx.mood[k] = MOOD_POS.get(d.space.mood.id)!;
          idx.aspect[k] = d.aspect;
          idx.slots[k] = r.beats.length;
          idx.dur[k] = Math.min(255, Math.round(r.durationMs / 1000));
        }
        if (end < GEN_COUNT) await yieldFn();
      }
      index = idx;
      return idx;
    })();
  }
  return warming.then(() => undefined);
}

export function isTemplateIndexReady(): boolean {
  return index !== null;
}

// ---------- Hiểu câu tìm ----------

type Rule = { phrase: string; apply: (f: Facets) => void };
let rules: Rule[] | null = null;

function getRules(): Rule[] {
  if (rules) return rules;
  const list: Rule[] = [];
  for (const t of THEMES)
    for (const p of [t.name, t.id.replace(/-/g, ' '), ...t.keywords])
      list.push({ phrase: fold(p), apply: (f) => (f.theme ??= t.id) });
  for (const m of MOODS)
    for (const p of [m.name, m.id.replace(/-/g, ' ')]) list.push({ phrase: fold(p), apply: (f) => (f.mood ??= m.id) });
  const aspectWords: [string, Aspect][] = [
    ['doc', '9:16'],
    ['9:16', '9:16'],
    ['ngang', '16:9'],
    ['16:9', '16:9'],
    ['vuong', '1:1'],
    ['1:1', '1:1'],
    ['4:5', '4:5'],
  ];
  for (const [p, a] of aspectWords) list.push({ phrase: p, apply: (f) => (f.aspect ??= a) });
  list.push({ phrase: 'ngan', apply: (f) => (f.maxDurationMs ??= 12_000) });
  list.push({ phrase: 'dai', apply: (f) => (f.minDurationMs ??= 20_000) });
  // Cụm dài khớp trước ("sinh nhat" trước "nhat").
  list.sort((a, b) => b.phrase.length - a.phrase.length);
  rules = list;
  return list;
}

/** Tách câu tìm thành bộ lọc và các từ còn lại (đã bỏ dấu). */
export function parseQuery(text: string): { facets: Facets; words: string[] } {
  const facets: Facets = {};
  let rest = ` ${fold(text).replace(/[^\p{L}\p{N}:]+/gu, ' ')} `;
  for (const r of getRules()) {
    const needle = ` ${r.phrase} `;
    if (r.phrase && rest.includes(needle)) {
      r.apply(facets);
      rest = rest.split(needle).join(' ');
    }
  }
  return { facets, words: rest.split(' ').filter(Boolean) };
}

// ---------- Lọc ----------

function mergeFacets(q: TemplateQuery): { f: Facets; words: string[] } {
  const parsed = q.text ? parseQuery(q.text) : { facets: {}, words: [] };
  const { text: _text, ...explicit } = q;
  const f: Facets = { ...parsed.facets };
  for (const [k, v] of Object.entries(explicit)) if (v !== undefined) (f as Record<string, unknown>)[k] = v;
  return { f, words: parsed.words };
}

const handText = new WeakMap<TemplateDef, string>();
function handHaystack(t: TemplateDef): string {
  let s = handText.get(t);
  if (s === undefined) {
    s = fold([t.name, ...t.tags, ...t.texts.map((x) => x.text)].join(' '));
    handText.set(t, s);
  }
  return s;
}

function handMatches(t: TemplateDef, f: Facets, words: string[]): boolean {
  if (f.theme && t.theme !== f.theme) return false;
  if (f.mood && t.mood !== f.mood) return false;
  if (f.aspect && t.aspect !== f.aspect) return false;
  if (f.minSlots && t.slots.length < f.minSlots) return false;
  if (f.maxSlots && t.slots.length > f.maxSlots) return false;
  if (f.minDurationMs && t.durationMs < f.minDurationMs) return false;
  if (f.maxDurationMs && t.durationMs > f.maxDurationMs) return false;
  if (words.length) {
    const h = handHaystack(t);
    return words.every((w) => h.includes(w));
  }
  return true;
}

function scanGen(idx: GenIndex, f: Facets): Int32Array {
  const theme = f.theme !== undefined ? (THEME_POS.get(f.theme) ?? -1) : -2;
  const mood = f.mood !== undefined ? (MOOD_POS.get(f.mood) ?? -1) : -2;
  const aspect = f.aspect ? ASPECTS.indexOf(f.aspect) : -2;
  if (theme === -1 || mood === -1 || aspect === -1) return new Int32Array(0);
  const minS = f.minSlots ?? 0;
  const maxS = f.maxSlots ?? 255;
  const minD = f.minDurationMs ? Math.ceil(f.minDurationMs / 1000) : 0;
  const maxD = f.maxDurationMs ? Math.floor(f.maxDurationMs / 1000) : 255;
  const out = new Int32Array(GEN_COUNT);
  let n = 0;
  for (let k = 0; k < GEN_COUNT; k++) {
    if (theme >= 0 && idx.theme[k] !== theme) continue;
    if (mood >= 0 && idx.mood[k] !== mood) continue;
    if (aspect >= 0 && idx.aspect[k] !== aspect) continue;
    const s = idx.slots[k];
    if (s < minS || s > maxS) continue;
    const d = idx.dur[k];
    if (d < minD || d > maxD) continue;
    out[n++] = k;
  }
  return out.slice(0, n);
}

const resultCache = new Map<string, { hand: string[]; gen: Int32Array }>();

async function run(q: TemplateQuery): Promise<{ hand: string[]; gen: Int32Array }> {
  const key = JSON.stringify(q);
  const hit = resultCache.get(key);
  if (hit) return hit;
  const { f, words } = mergeFacets(q);
  const hand = handTemplates()
    .filter((t) => handMatches(t, f, words))
    .map((t) => t.id);
  let gen: Int32Array = new Int32Array(0);
  if (!f.featuredOnly && !words.length) {
    await warmTemplateIndex();
    gen = scanGen(index!, f);
  }
  const res = { hand, gen };
  resultCache.set(key, res);
  if (resultCache.size > 6) resultCache.delete(resultCache.keys().next().value as string);
  return res;
}

/** Trang kết quả: mẫu tay trước, rồi mẫu sinh. Dùng `offset`/`limit` để cuộn vô tận trong FlashList. */
export async function listTemplates(q: TemplateQuery = {}, offset = 0, limit = 40): Promise<TemplatePage> {
  const { hand, gen } = await run(q);
  const total = hand.length + gen.length;
  const ids: string[] = [];
  for (let i = offset; i < Math.min(total, offset + limit); i++)
    ids.push(i < hand.length ? hand[i] : genId(gen[i - hand.length]));
  return { ids, total };
}

/** Số mẫu theo chủ đề (cho thanh danh mục). */
export async function themeCounts(): Promise<{ id: string; name: string; count: number }[]> {
  await warmTemplateIndex();
  const counts = new Array(THEMES.length).fill(0);
  for (let k = 0; k < GEN_COUNT; k++) counts[index!.theme[k]]++;
  for (const t of handTemplates()) counts[THEME_POS.get(t.theme) ?? 0]++;
  return THEMES.map((t, i) => ({ id: t.id, name: t.name, count: counts[i] }));
}

/**
 * Gợi ý template cho một bộ ảnh/video (tạo video từ ảnh): ưu tiên mẫu có số ô bằng số tệp, rồi lệch dần.
 * Mẫu tay đứng đầu mỗi mức lệch.
 */
export async function suggestForMedia(opts: {
  count: number;
  aspect?: Aspect;
  theme?: string;
  mood?: string;
  limit?: number;
}): Promise<string[]> {
  const limit = opts.limit ?? 20;
  const { hand, gen } = await run({ aspect: opts.aspect, theme: opts.theme, mood: opts.mood });
  await warmTemplateIndex();
  const handDefs = handTemplates();
  const out: string[] = [];
  for (let diff = 0; diff <= 16 && out.length < limit; diff++) {
    for (const id of hand) {
      const t = handDefs.find((x) => x.id === id)!;
      if (Math.abs(t.slots.length - opts.count) === diff && out.length < limit) out.push(id);
    }
    for (let i = 0; i < gen.length && out.length < limit; i++)
      if (Math.abs(index!.slots[gen[i]] - opts.count) === diff) out.push(genId(gen[i]));
  }
  return out;
}

/** Chỉ dùng trong test: xóa chỉ mục và bộ nhớ đệm. */
export function __resetSearch(): void {
  index = null;
  warming = null;
  resultCache.clear();
}
