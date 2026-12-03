/**
 * Đọc kho nội dung (data.ts) thành đối tượng, chỉ một lần (lười): lần gọi đầu mới tách chuỗi.
 */
import { GRAMMAR, KANJI, SENTENCES, TEMPLATE_LINES, TEMPLATES, UNITS, WORDS } from './data';
import { plainOf, readingOf, rubyErrors } from '../ruby';

export type Level = 'N0' | 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
export const LEVELS: Level[] = ['N0', 'N5', 'N4', 'N3', 'N2', 'N1'];

export type Unit = { level: Level; n: number; vi: string; en: string; icon: string };
export type Sentence = {
  id: string;
  level: Level;
  unit: number;
  ruby: string;
  romaji: string;
  vi: string;
  en: string;
  words: string[];
  grammar: string[];
};
export type Word = { id: string; level: Level; ruby: string; vi: string; en: string; example: string; tip: string };
export type Grammar = {
  id: string;
  level: Level;
  pattern: string;
  formula: string;
  vi: string;
  en: string;
  note: string;
};
export type Kanji = { ch: string; on: string; kun: string; hv: string; vi: string };
export type TemplateLine = { speaker: string; ruby: string; vi: string; en: string };
export type Template = {
  id: string;
  cat: 'daily' | 'work';
  level: Level;
  vi: string;
  en: string;
  keigo: string;
  ctx: string;
  lines: TemplateLine[];
};

/** Thông tin cấp độ. Số Kanji, từ, mẫu ngữ pháp là con số ước lượng phổ biến (khoảng). */
export const LEVEL_INFO: Record<Level, { vi: string; en: string; goalVi: string; goalEn: string; size: string }> = {
  N0: { vi: 'Nhập môn', en: 'Starter', goalVi: 'Đọc được chữ', goalEn: 'Read kana', size: '92 kana' },
  N5: {
    vi: 'N5 · Sơ cấp 1',
    en: 'N5 · Beginner 1',
    goalVi: 'Hội thoại đơn giản',
    goalEn: 'Simple talk',
    size: '~100 Kanji · ~800 từ',
  },
  N4: {
    vi: 'N4 · Sơ cấp 2',
    en: 'N4 · Beginner 2',
    goalVi: 'Sinh hoạt hằng ngày',
    goalEn: 'Daily life',
    size: '~300 Kanji · ~1.500 từ',
  },
  N3: {
    vi: 'N3 · Trung cấp',
    en: 'N3 · Intermediate',
    goalVi: 'Đọc hiểu đời sống',
    goalEn: 'Everyday reading',
    size: '~650 Kanji · ~3.700 từ',
  },
  N2: {
    vi: 'N2 · Trung cao',
    en: 'N2 · Upper-intermediate',
    goalVi: 'Làm việc tại Nhật',
    goalEn: 'Working in Japan',
    size: '~1.000 Kanji · ~6.000 từ',
  },
  N1: {
    vi: 'N1 · Cao cấp',
    en: 'N1 · Advanced',
    goalVi: 'Như người bản xứ',
    goalEn: 'Near-native',
    size: '~2.000 Kanji · ~10.000 từ',
  },
};

const rows = (src: string) =>
  src
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    // " | " tách trường; "|" trong furigana {駅|えき} không có khoảng trắng phía trước nên không bị tách.
    .map((l) => l.split(/\s\|(?=\s|$)/).map((f) => f.trim()));
const list = (f: string | undefined) =>
  f
    ? f
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

let db: {
  units: Unit[];
  sentences: Sentence[];
  byId: Map<string, Sentence>;
  words: Word[];
  wordById: Map<string, Word>;
  grammar: Grammar[];
  grammarById: Map<string, Grammar>;
  kanji: Kanji[];
  templates: Template[];
} | null = null;

function load() {
  if (db) return db;
  const units = rows(UNITS).map(([level, n, vi, en, icon]) => ({ level: level as Level, n: Number(n), vi, en, icon }));
  const sentences = rows(SENTENCES).map(([id, level, unit, ruby, romaji, vi, en, words, grammar]) => ({
    id,
    level: level as Level,
    unit: Number(unit),
    ruby,
    romaji,
    vi,
    en,
    words: list(words),
    grammar: list(grammar),
  }));
  const words = rows(WORDS).map(([id, level, ruby, vi, en, example, tip]) => ({
    id,
    level: level as Level,
    ruby,
    vi,
    en,
    example,
    tip: tip ?? '',
  }));
  const grammar = rows(GRAMMAR).map(([id, level, pattern, formula, vi, en, note]) => ({
    id,
    level: level as Level,
    pattern,
    formula,
    vi,
    en,
    note,
  }));
  const kanji = rows(KANJI).map(([ch, on, kun, hv, vi]) => ({ ch, on, kun, hv, vi }));
  const lines = rows(TEMPLATE_LINES);
  const templates = rows(TEMPLATES).map(([id, cat, level, vi, en, keigo, ctx]) => ({
    id,
    cat: cat as Template['cat'],
    level: level as Level,
    vi,
    en,
    keigo,
    ctx,
    lines: lines.filter((l) => l[0] === id).map(([, speaker, ruby, lvi, len]) => ({ speaker, ruby, vi: lvi, en: len })),
  }));
  db = {
    units,
    sentences,
    byId: new Map(sentences.map((s) => [s.id, s])),
    words,
    wordById: new Map(words.map((w) => [w.id, w])),
    grammar,
    grammarById: new Map(grammar.map((g) => [g.id, g])),
    kanji,
    templates,
  };
  return db;
}

export const units = (level?: Level) => load().units.filter((u) => !level || u.level === level);
export const sentences = () => load().sentences;
export const sentence = (id: string) => load().byId.get(id);
export const unitSentences = (level: Level, n: number) =>
  load().sentences.filter((s) => s.level === level && s.unit === n);
export const words = (level?: Level) => load().words.filter((w) => !level || w.level === level);
export const word = (id: string) => load().wordById.get(id);
export const grammarList = (level?: Level) => load().grammar.filter((g) => !level || g.level === level);
export const grammar = (id: string) => load().grammarById.get(id);
export const grammarSentences = (id: string) => load().sentences.filter((s) => s.grammar.includes(id));
export const kanjiList = () => load().kanji;
export const templates = (cat?: Template['cat']) => load().templates.filter((t) => !cat || t.cat === cat);
export const template = (id: string) => load().templates.find((t) => t.id === id);
/** Thứ tự học câu mới: theo cấp rồi theo bài. */
export const learningOrder = () => load().sentences.map((s) => s.id);

/** Đường dẫn file giọng đọc trong gói âm thanh: <loại>/<id>.m4a (xem scripts/tts.mjs). */
export const audioPath = (kind: 'sentence' | 'word' | 'kana' | 'line', id: string) => `${kind}/${id}.m4a`;

/** Kiểm tra kho: id trùng, Kanji thiếu cách đọc, tham chiếu từ / ngữ pháp / câu ví dụ không tồn tại. */
export function validateContent(): string[] {
  const d = load();
  const errs: string[] = [];
  const seen = new Set<string>();
  for (const s of d.sentences) {
    if (seen.has(s.id)) errs.push(`câu trùng id ${s.id}`);
    seen.add(s.id);
    if (!LEVELS.includes(s.level)) errs.push(`${s.id}: cấp sai ${s.level}`);
    if (!d.units.some((u) => u.level === s.level && u.n === s.unit)) errs.push(`${s.id}: không có bài ${s.unit}`);
    if (!s.vi || !s.en || !s.romaji) errs.push(`${s.id}: thiếu nghĩa hoặc romaji`);
    for (const e of rubyErrors(s.ruby)) errs.push(`${s.id}: ${e}`);
    for (const w of s.words) if (!d.wordById.has(w)) errs.push(`${s.id}: không có từ ${w}`);
    for (const g of s.grammar) if (!d.grammarById.has(g)) errs.push(`${s.id}: không có ngữ pháp ${g}`);
  }
  for (const w of d.words) {
    for (const e of rubyErrors(w.ruby)) errs.push(`từ ${w.id}: ${e}`);
    const ex = d.byId.get(w.example);
    if (!ex) errs.push(`từ ${w.id}: không có câu ví dụ ${w.example}`);
    else if (!plainOf(ex.ruby).includes(plainOf(w.ruby).replace(/[るうくい]$/, '')))
      errs.push(`từ ${w.id}: câu ví dụ ${w.example} không chứa từ`);
  }
  for (const g of d.grammar) {
    if (d.sentences.filter((s) => s.grammar.includes(g.id)).length < 2)
      errs.push(`ngữ pháp ${g.id}: cần ít nhất 2 câu`);
  }
  for (const t of d.templates) {
    if (!t.lines.length) errs.push(`văn mẫu ${t.id}: không có câu`);
    for (const l of t.lines) for (const e of rubyErrors(l.ruby)) errs.push(`văn mẫu ${t.id}: ${e}`);
  }
  for (const s of d.sentences) if (!readingOf(s.ruby)) errs.push(`${s.id}: không đọc được`);
  return errs;
}
