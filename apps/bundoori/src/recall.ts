/** Bước 2 của luồng nhớ câu: ẩn 30–50% câu, ưu tiên cụm Kanji (thường là từ mới) rồi đến kana. */
import { parseRuby, type RubySeg } from './ruby';

export type MaskedSeg = RubySeg & { hidden: boolean };

export function maskSentence(src: string): MaskedSeg[] {
  const segs = parseRuby(src);
  const total = segs.reduce((n, s) => n + s.t.length, 0);
  const target = Math.max(1, Math.round(total * 0.4));
  let hidden = 0;
  const out: MaskedSeg[] = segs.map((s) => ({ ...s, hidden: false }));
  // Cụm Kanji trước, xen kẽ để câu vẫn còn điểm tựa.
  out.forEach((s, i) => {
    if (s.r && hidden < target && i % 2 === 0) {
      s.hidden = true;
      hidden += s.t.length;
    }
  });
  out.forEach((s) => {
    if (s.r && !s.hidden && hidden < target) {
      s.hidden = true;
      hidden += s.t.length;
    }
  });
  if (hidden >= target) return out;
  // Câu chỉ có kana: ẩn đoạn giữa, chừa dấu câu cuối.
  const res: MaskedSeg[] = [];
  for (const s of out) {
    if (s.hidden || s.r) {
      res.push(s);
      continue;
    }
    const chars = Array.from(s.t);
    const body = chars.length - (/[。？！、]$/.test(s.t) ? 1 : 0);
    const need = Math.min(target - hidden, body);
    const from = Math.max(0, Math.floor((body - need) / 2));
    if (need <= 0) {
      res.push(s);
      continue;
    }
    if (from > 0) res.push({ t: chars.slice(0, from).join(''), hidden: false });
    res.push({ t: chars.slice(from, from + need).join(''), hidden: true });
    if (from + need < chars.length) res.push({ t: chars.slice(from + need).join(''), hidden: false });
    hidden += need;
  }
  return res;
}
