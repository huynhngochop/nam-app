/**
 * Tìm từ và câu "Bố mẹ cùng học" ngay trong máy: không dấu, không phân biệt hoa thường,
 * khớp chữ ngoại ngữ, romaji hoặc nghĩa tiếng Việt. Hàm thuần để test được bằng Node.
 */
import type { Content } from '../content/types';

export type Hit = {
  kind: 'word' | 'phrase';
  /** id từ (chủ đề.từ) hoặc id câu (tình huống.số). */
  id: string;
  text: string;
  romaji?: string;
  vi: string;
  emoji: string;
  /** Chủ đề hoặc tình huống chứa mục này. */
  group: string;
  /** Vị trí trong chủ đề (để mở màn từ). */
  index: number;
  who?: 'P' | 'C';
};

/** Bỏ dấu tiếng Việt và dấu trường âm romaji (ō → o) để gõ không dấu vẫn ra. */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[.,!?'"“”…、。！？「」~-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

type Row = Hit & { keys: string[] };

const indexCache = new WeakMap<Content, Row[]>();

/** Dựng chỉ mục một lần cho mỗi bộ nội dung (gần 2.200 mục), lần tìm sau chỉ lọc mảng. */
function buildIndex(content: Content): Row[] {
  const cached = indexCache.get(content);
  if (cached) return cached;
  const rows: Row[] = [];
  for (const t of content.topics)
    t.words.forEach((w, index) =>
      rows.push({
        kind: 'word',
        id: w.id,
        text: w.text,
        romaji: w.romaji,
        vi: w.vi,
        emoji: w.emoji,
        group: t.id,
        index,
        keys: [fold(w.text), fold(w.romaji ?? ''), fold(w.vi)],
      }),
    );
  for (const s of content.phrases)
    s.phrases.forEach((p, index) =>
      rows.push({
        kind: 'phrase',
        id: p.id,
        text: p.text,
        romaji: p.romaji,
        vi: p.vi,
        emoji: s.emoji,
        group: s.id,
        index,
        who: p.who,
        keys: [fold(p.text), fold(p.romaji ?? ''), fold(p.vi)],
      }),
    );
  indexCache.set(content, rows);
  return rows;
}

/**
 * Kết quả xếp theo độ khớp: trùng hẳn > bắt đầu bằng > có chứa; từ đứng trước câu khi bằng điểm.
 */
export function search(content: Content, query: string, limit = 60): Hit[] {
  const q = fold(query);
  if (!q) return [];
  const scored: { row: Row; score: number }[] = [];
  for (const row of buildIndex(content)) {
    let best = 0;
    for (const k of row.keys) {
      if (!k) continue;
      if (k === q) best = Math.max(best, 3);
      else if (k.startsWith(q) || k.includes(` ${q}`)) best = Math.max(best, 2);
      else if (k.includes(q)) best = Math.max(best, 1);
    }
    if (best) scored.push({ row, score: best * 2 + (row.kind === 'word' ? 1 : 0) });
  }
  scored.sort((a, b) => b.score - a.score || a.row.text.length - b.row.text.length);
  return scored.slice(0, limit).map(({ row: { keys: _k, ...hit } }) => hit);
}

/** Lấy lại các mục đã lưu (theo id) để hiện trong danh sách "Đã lưu", giữ thứ tự mới lưu trước. */
export function savedItems(content: Content, ids: string[]): Hit[] {
  const byId = new Map(buildIndex(content).map((r) => [r.id, r]));
  return ids.flatMap((id) => {
    const r = byId.get(id);
    if (!r) return [];
    const { keys: _k, ...hit } = r;
    return [hit];
  });
}
