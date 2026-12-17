/**
 * Bộ sinh template tổ hợp, chạy cố định: cùng số thứ tự luôn ra cùng một mẫu, không lưu mẫu nào trong app.
 *
 * Cách chạy:
 * 1. Số thứ tự k (0 ≤ k < GEN_COUNT) chọn tâm trạng theo vòng (k % số tâm trạng), để lưới mẫu xen kẽ phong cách.
 * 2. Trong tâm trạng, j = k / số tâm trạng được xáo bằng một hoán vị Feistel trên toàn bộ không gian tổ hợp của
 *    tâm trạng đó, nên hai mẫu liền nhau khác nhau ở mọi thành phần và không bao giờ trùng (hoán vị là song ánh).
 * 3. Số đã xáo được tách thành các chữ số hệ hỗn hợp: chủ đề, bảng màu, font, bộ lọc, chuyển cảnh, hiệu ứng chữ,
 *    bố cục, chuyển động, nhịp, khung hình. Mỗi chữ số chỉ chọn trong danh sách đã hợp với tâm trạng (styles.ts).
 *
 * Đổi luật hay danh sách ở styles.ts làm đổi mẫu: tăng GEN_VERSION để mã cũ (`g1-…`) không trỏ nhầm mẫu mới.
 * Dự án đã lưu không bị ảnh hưởng vì applyTemplate chép toàn bộ nội dung mẫu vào dự án.
 */
import {
  ASPECTS,
  CAPTION_FONT,
  FILTER_BY_ID,
  MOTION_BY_ID,
  PALETTE_BY_ID,
  TRANSITION_BY_ID,
  type Aspect,
  type Rhythm,
} from './library';
import { MOODS, MOOD_RHYTHMS, MOOD_THEMES, type MoodStyle, type Theme } from './styles';
import type { SlotKind, TemplateDef, TemplateSlot, TemplateText } from './types';

export const GEN_VERSION = 1;
/** Số mẫu sinh hiện trong app. Không gian tổ hợp lớn hơn nhiều (xem generatorStats). */
export const GEN_COUNT = 200_000;
const PREFIX = `g${GEN_VERSION}-`;

type Space = {
  mood: MoodStyle;
  themes: Theme[];
  rhythms: Rhythm[];
  /** Số lựa chọn của từng chữ số, theo thứ tự DIGITS. */
  radix: number[];
  size: number;
};

const DIGITS = ['theme', 'palette', 'font', 'filter', 'transition', 'anim', 'layout', 'motion', 'rhythm', 'aspect'];
const MAX_SPACE = 2 ** 30;

let spaces: Space[] | null = null;
function getSpaces(): Space[] {
  if (spaces) return spaces;
  spaces = MOODS.map((mood) => {
    const themes = MOOD_THEMES.get(mood.id) ?? [];
    const rhythms = MOOD_RHYTHMS.get(mood.id) ?? [];
    const radix = [
      themes.length,
      mood.palettes.length,
      mood.fonts.length,
      mood.filters.length,
      mood.transitions.length,
      mood.anims.length,
      mood.layouts.length,
      mood.motions.length,
      rhythms.length,
      ASPECTS.length,
    ];
    const size = radix.reduce((a, b) => a * b, 1);
    if (size <= 0 || size > MAX_SPACE) throw new Error(`Không gian tổ hợp của ${mood.id} không hợp lệ: ${size}`);
    return { mood, themes, rhythms, radix, size };
  });
  return spaces;
}

/** Trộn bit 32 (lowbias32), dùng cho hoán vị và chọn chữ mẫu. */
export function mix32(x: number): number {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}

/** Hoán vị Feistel 4 vòng trên [0, size), đi vòng (cycle walking) để ở lại trong miền. */
export function permute(i: number, size: number, key: number): number {
  let bits = 2;
  while (2 ** bits < size) bits++;
  if (bits % 2) bits++;
  const half = bits / 2;
  const mask = 2 ** half - 1;
  let x = i;
  do {
    let l = Math.floor(x / 2 ** half);
    let r = x & mask;
    for (let round = 0; round < 4; round++) {
      const f = mix32(r ^ Math.imul(key * 4 + round + 1, 0x9e3779b9)) & mask;
      const nl = r;
      r = (l ^ f) & mask;
      l = nl;
    }
    x = l * 2 ** half + r;
  } while (x >= size);
  return x;
}

export function genId(k: number): string {
  return PREFIX + k;
}

/** Số thứ tự của mã mẫu sinh, hoặc -1 nếu không phải mã hợp lệ của phiên bản này. */
export function parseGenId(id: string): number {
  if (!id.startsWith(PREFIX)) return -1;
  const rest = id.slice(PREFIX.length);
  if (!/^\d{1,7}$/.test(rest)) return -1;
  const k = Number(rest);
  return k < GEN_COUNT ? k : -1;
}

export type GenDigits = {
  space: Space;
  theme: number;
  palette: number;
  font: number;
  filter: number;
  transition: number;
  anim: number;
  layout: number;
  motion: number;
  rhythm: number;
  aspect: number;
};

/** Tách số thứ tự thành lựa chọn từng thành phần, không dựng template (dùng cho chỉ mục tìm kiếm). */
export function genDigits(k: number): GenDigits {
  const all = getSpaces();
  const m = k % all.length;
  const space = all[m];
  let x = permute(Math.floor(k / all.length), space.size, m + 1);
  const d: number[] = [];
  for (const r of space.radix) {
    d.push(x % r);
    x = Math.floor(x / r);
  }
  const out = { space } as GenDigits;
  DIGITS.forEach((name, i) => ((out as unknown as Record<string, number>)[name] = d[i]));
  return out;
}

export function genFacets(k: number): {
  mood: string;
  theme: string;
  aspect: Aspect;
  slotCount: number;
  durationMs: number;
} {
  const d = genDigits(k);
  const r = d.space.rhythms[d.rhythm];
  return {
    mood: d.space.mood.id,
    theme: d.space.themes[d.theme].id,
    aspect: ASPECTS[d.aspect],
    slotCount: r.beats.length,
    durationMs: r.durationMs,
  };
}

/** Độ dài chuyển cảnh: mặc định theo tốc độ, không quá 40% ô ngắn hơn; quá ngắn thì cắt thẳng theo nhịp. */
export function fitTransition(id: string, a: number, b: number): { id: string; durationMs: number } | undefined {
  const t = TRANSITION_BY_ID.get(id);
  if (!t) return undefined;
  const ms = Math.round(Math.min(t.defaultMs, 0.4 * Math.min(a, b)) / 10) * 10;
  return ms >= 150 ? { id, durationMs: ms } : undefined;
}

function pick<T>(list: T[], h: number): T {
  return list[h % list.length];
}

export function generate(k: number): TemplateDef {
  const d = genDigits(k);
  const { mood, themes, rhythms } = d.space;
  const theme = themes[d.theme];
  const rhythm = rhythms[d.rhythm];
  const palette = mood.palettes[d.palette];
  const font = mood.fonts[d.font];
  const filter = mood.filters[d.filter];
  const motion = MOTION_BY_ID.get(mood.motions[d.motion])!;
  const nT = mood.transitions.length;
  const h = mix32(k ^ 0x5bd1e995);
  const t1 = mood.transitions[d.transition];
  const t2 = mood.transitions[(d.transition + 1 + (h % (nT - 1))) % nT];
  const n = rhythm.beats.length;

  const slots: TemplateSlot[] = rhythm.slotMs.map((ms, i) => {
    const beats = rhythm.beats[i];
    const kind: SlotKind = beats >= 4 ? 'video' : beats <= 1 ? 'photo' : 'any';
    const slot: TemplateSlot = { durationMs: ms, kind, motion: i % 2 ? motion.pair : motion.id, filter };
    if (i < n - 1) {
      // Cắt đầu tiên luôn dùng chuyển cảnh chính, để hai mẫu chỉ khác chuyển cảnh chính không bao giờ trùng nhau.
      const tr = fitTransition(i > 0 && rhythm.beats[i + 1] >= 4 ? t2 : t1, ms, rhythm.slotMs[i + 1]);
      if (tr) slot.transition = tr;
    }
    return slot;
  });

  let titleEnd = 0;
  for (let acc = slots[0].durationMs; acc < 1800 && titleEnd < n - 2;) acc += slots[++titleEnd].durationMs;
  const nA = mood.anims.length;
  const texts: TemplateText[] = [
    {
      role: 'title',
      text: pick(theme.titles, h >>> 3),
      fromSlot: 0,
      toSlot: titleEnd,
      font,
      anim: mood.anims[d.anim],
      layout: mood.layouts[d.layout],
    },
  ];
  if (n >= 6) {
    const mid = Math.floor(n / 2);
    texts.push({
      role: 'caption',
      text: pick(theme.captions, h >>> 7),
      fromSlot: mid,
      toSlot: mid,
      font: CAPTION_FONT,
      anim: mood.anims[(d.anim + 2) % nA],
      layout: 'caption-bottom',
    });
  }
  if (n >= 3) {
    texts.push({
      role: 'ending',
      text: pick(theme.endings, h >>> 11),
      fromSlot: n - 1,
      toSlot: n - 1,
      font,
      anim: mood.anims[(d.anim + 1) % nA],
      layout: 'title-center',
    });
  }

  return {
    id: genId(k),
    name: `${theme.name} · ${PALETTE_BY_ID.get(palette)!.name}`,
    source: 'gen',
    theme: theme.id,
    mood: mood.id,
    aspect: ASPECTS[d.aspect],
    palette,
    bpm: rhythm.bpm,
    tags: [mood.name, FILTER_BY_ID.get(filter)!.name],
    slots,
    texts,
    durationMs: rhythm.durationMs,
  };
}

/** Số liệu của bộ sinh: số mẫu hiện trong app và tổng không gian tổ hợp hợp lệ theo luật. */
export function generatorStats(): { version: number; catalog: number; space: number; perMood: Record<string, number> } {
  const perMood: Record<string, number> = {};
  let space = 0;
  for (const s of getSpaces()) {
    perMood[s.mood.id] = s.size;
    space += s.size;
  }
  return { version: GEN_VERSION, catalog: GEN_COUNT, space, perMood };
}
