/**
 * Từ kết quả thô của Whisper ra các dòng phụ đề có thời gian từng chữ. File thuần, có test.
 *
 * Whisper trả "đoạn" dài tới ~30 giây; ở đây chia lại thành dòng ngắn vừa khung hình: ngắt ở chỗ ngừng nói, cuối câu,
 * khi dòng quá dài hay quá lâu. Chiều dài dòng tính bằng số ký tự (tiếng Việt: chữ có dấu vẫn là một ký tự).
 */
import type { AspectRatio, CaptionWord } from '../engine/types';
import { bufferRangeToProject, type AudioPlan } from './timing';
import type { CaptionLine, RawSegment, RawTranscript } from './types';

/** Chữ trên timeline dự án kèm độ tin cậy. */
export interface TimedWord extends CaptionWord {
  p: number;
}

export interface LineOptions {
  /** Số ký tự tối đa mỗi dòng. Mặc định theo khung hình (maxCharsFor). */
  maxChars?: number;
  /** Một dòng không hiện quá lâu, ms. Mặc định 4500. */
  maxMs?: number;
  /** Ngừng nói lâu hơn thế thì sang dòng mới, ms. Mặc định 700. */
  gapMs?: number;
  /** Dòng hiện ít nhất, ms. Mặc định 700. */
  minMs?: number;
  /** Giữ dòng thêm sau chữ cuối (nếu chưa tới dòng sau), ms. Mặc định 250. */
  lingerMs?: number;
}

/** Khung dọc hẹp thì dòng ngắn hơn. */
export function maxCharsFor(aspect: AspectRatio): number {
  switch (aspect) {
    case '9:16':
      return 26;
    case '3:4':
    case '4:5':
      return 30;
    case '1:1':
      return 32;
    case '4:3':
      return 38;
    case '16:9':
      return 44;
  }
}

const SENTENCE_END = /[.?!…。？！]["'”’)]*$/;
const SOFT_BREAK = /[,;:，、]["'”’)]*$/;
/** Chữ chỉ có dấu câu (Whisper đôi khi tách riêng). */
const PUNCT_ONLY = /^[\s.,;:!?…"'“”‘’()[\]{}«»\-–—]+$/;

/**
 * Câu Whisper hay "bịa" khi gặp nhạc nền hoặc im lặng (học từ phụ đề video trên mạng). Chỉ bỏ khi Whisper cũng không
 * chắc (độ tin cậy thấp hoặc khả năng không có tiếng nói cao), vì người nói thật vẫn có thể nói các câu này.
 */
const HALLUCINATIONS = [
  'hãy subscribe',
  'đăng ký kênh',
  'ghiền mì gõ',
  'cảm ơn các bạn đã theo dõi',
  'hẹn gặp lại các bạn trong những video tiếp theo',
  'thank you for watching',
  'thanks for watching',
  'please subscribe',
  'subtitles by',
  'amara.org',
];

function segmentText(seg: RawSegment): string {
  return seg.words.map((w) => w.w).join(' ');
}

function meanP(seg: RawSegment): number {
  if (seg.words.length === 0) return 0;
  return seg.words.reduce((s, w) => s + w.p, 0) / seg.words.length;
}

/** Bỏ đoạn gần như chắc chắn là chữ bịa. */
export function isLikelyHallucination(seg: RawSegment): boolean {
  const p = meanP(seg);
  if (seg.ns > 0.6 && p < 0.5) return true;
  const text = segmentText(seg).toLowerCase();
  if (HALLUCINATIONS.some((h) => text.includes(h)) && (p < 0.7 || seg.ns > 0.3)) return true;
  // Một chữ lặp lại liên tục (vòng lặp giải mã).
  if (seg.words.length >= 8) {
    const counts = new Map<string, number>();
    for (const w of seg.words) counts.set(w.w.toLowerCase(), (counts.get(w.w.toLowerCase()) ?? 0) + 1);
    const top = Math.max(...counts.values());
    if (top / seg.words.length > 0.6) return true;
  }
  return false;
}

/**
 * Đổi chữ của Whisper (thời gian trong file ghép) sang timeline dự án; bỏ đoạn bịa, chữ rỗng; gộp dấu câu đứng riêng
 * vào chữ trước; sắp theo thời gian; chữ không chồng lên nhau.
 */
export function wordsFromTranscript(raw: RawTranscript, plan: AudioPlan): TimedWord[] {
  const out: TimedWord[] = [];
  for (const seg of raw.segments) {
    if (isLikelyHallucination(seg)) continue;
    for (const w of seg.words) {
      const text = w.w.replace(/\s+/g, ' ').trim();
      if (!text) continue;
      const { startMs, endMs } = bufferRangeToProject(plan, w.t0, w.t1);
      if (PUNCT_ONLY.test(text) && out.length > 0) {
        const prev = out[out.length - 1];
        prev.text += text;
        prev.endMs = Math.max(prev.endMs, endMs);
        continue;
      }
      out.push({ text, startMs, endMs, p: w.p });
    }
  }
  return normalizeWords(out);
}

/** Sắp theo thời gian, đảm bảo mỗi chữ dài ít nhất 60 ms và không chồng chữ sau; khe nhỏ thì nối liền cho mượt. */
export function normalizeWords<T extends CaptionWord>(words: T[]): T[] {
  const ws = words
    .filter((w) => w.text.trim().length > 0)
    .map((w) => ({ ...w, text: w.text.trim(), startMs: Math.round(w.startMs), endMs: Math.round(w.endMs) }))
    .sort((a, b) => a.startMs - b.startMs);
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    const next = ws[i + 1];
    if (w.endMs < w.startMs + 60) w.endMs = w.startMs + 60;
    if (next) {
      if (next.startMs < w.startMs) next.startMs = w.startMs;
      if (w.endMs > next.startMs) w.endMs = Math.max(w.startMs + 1, next.startMs);
      else if (next.startMs - w.endMs < 250) w.endMs = next.startMs;
    }
  }
  return ws;
}

function lineLength(words: CaptionWord[]): number {
  return words.reduce((n, w, i) => n + [...w.text].length + (i > 0 ? 1 : 0), 0);
}

/** Chia chữ thành dòng phụ đề. Mỗi dòng: `text` = các chữ nối bằng một dấu cách. */
export function splitLines(words: CaptionWord[], opts: LineOptions = {}): CaptionLine[] {
  const maxChars = Math.max(8, opts.maxChars ?? 32);
  const maxMs = opts.maxMs ?? 4500;
  const gapMs = opts.gapMs ?? 700;
  const minMs = opts.minMs ?? 700;
  const lingerMs = opts.lingerMs ?? 250;

  const groups: CaptionWord[][] = [];
  let cur: CaptionWord[] = [];
  const close = () => {
    if (cur.length) groups.push(cur);
    cur = [];
  };
  for (const w of words) {
    if (cur.length) {
      const last = cur[cur.length - 1];
      const len = lineLength(cur);
      const wouldBe = len + 1 + [...w.text].length;
      if (
        w.startMs - last.endMs >= gapMs ||
        wouldBe > maxChars ||
        w.endMs - cur[0].startMs > maxMs ||
        SENTENCE_END.test(last.text) ||
        (SOFT_BREAK.test(last.text) && len >= maxChars * 0.6)
      ) {
        close();
      }
    }
    cur.push({ text: w.text, startMs: w.startMs, endMs: w.endMs });
  }
  close();

  // Một chữ lẻ cuối câu: kéo về dòng trước nếu vẫn vừa (dư tối đa 6 ký tự) và không có khoảng ngừng dài.
  for (let i = groups.length - 1; i > 0; i--) {
    const g = groups[i];
    const prev = groups[i - 1];
    if (g.length !== 1 || SENTENCE_END.test(prev[prev.length - 1].text)) continue;
    if (g[0].startMs - prev[prev.length - 1].endMs >= gapMs) continue;
    if (lineLength(prev) + 1 + [...g[0].text].length > maxChars + 6) continue;
    prev.push(g[0]);
    groups.splice(i, 1);
  }

  const lines: CaptionLine[] = groups.map((g) => ({
    startMs: g[0].startMs,
    endMs: g[g.length - 1].endMs,
    text: g.map((w) => w.text).join(' '),
    words: g,
  }));
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const nextStart = lines[i + 1]?.startMs ?? Number.POSITIVE_INFINITY;
    const want = Math.max(l.endMs + lingerMs, l.startMs + minMs);
    l.endMs = Math.max(l.endMs, Math.min(want, nextStart));
  }
  return lines;
}

/** Cả quy trình thuần: kết quả thô → dòng phụ đề trên timeline dự án. */
export function captionLinesFromTranscript(
  raw: RawTranscript,
  plan: AudioPlan,
  opts: LineOptions = {},
): CaptionLine[] {
  return splitLines(wordsFromTranscript(raw, plan), opts);
}
