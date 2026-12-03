/**
 * Câu tiếng Nhật kèm furigana viết gọn: `{駅|えき}までどうやって{行|い}きますか。`
 * Mỗi cụm Kanji nằm trong `{chữ|cách đọc}`, phần còn lại là kana.
 * Một chuỗi duy nhất cho cả chữ hiển thị, furigana và cách đọc gửi đi tạo giọng (đọc đúng Kanji nhiều âm).
 */
export type RubySeg = { t: string; r?: string };

const cache = new Map<string, RubySeg[]>();
const KANJI = /[㐀-鿿豈-﫿々〆]/;

export function parseRuby(src: string): RubySeg[] {
  const hit = cache.get(src);
  if (hit) return hit;
  const out: RubySeg[] = [];
  const re = /\{([^|{}]+)\|([^|{}]+)\}/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    if (m.index > last) out.push({ t: src.slice(last, m.index) });
    out.push({ t: m[1], r: m[2] });
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push({ t: src.slice(last) });
  cache.set(src, out);
  return out;
}

/** Chữ hiển thị, không furigana. */
export const plainOf = (src: string) =>
  parseRuby(src)
    .map((s) => s.t)
    .join('');

/** Cách đọc toàn câu bằng kana (dùng để chấm phát âm và gửi kèm khi tạo giọng). */
export const readingOf = (src: string) =>
  parseRuby(src)
    .map((s) => s.r ?? s.t)
    .join('');

/** Lỗi định dạng: Kanji nằm ngoài ngoặc (thiếu cách đọc), ngoặc không đóng, cách đọc không phải kana. */
export function rubyErrors(src: string): string[] {
  const errs: string[] = [];
  const stripped = src.replace(/\{[^|{}]+\|[^|{}]+\}/g, '');
  if (/[{}|]/.test(stripped)) errs.push('ngoặc furigana sai');
  if (KANJI.test(stripped)) errs.push(`Kanji thiếu cách đọc: ${stripped.match(KANJI)?.[0]}`);
  for (const s of parseRuby(src)) {
    if (s.r && !/^[぀-ヿー]+$/.test(s.r)) errs.push(`cách đọc không phải kana: ${s.r}`);
  }
  return errs;
}
