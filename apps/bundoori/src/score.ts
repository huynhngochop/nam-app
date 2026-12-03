/**
 * Chấm đọc theo (Tầng 1, trên máy): so cách đọc kana của câu mẫu với câu người học nói
 * (chữ do bộ nhận dạng giọng nói trả về, đã đổi ra kana). Không cần mạng, không tốn phí.
 */

/** Katakana → hiragana, bỏ dấu câu, khoảng trắng. Giữ trường âm ー. */
export function normalizeKana(s: string): string {
  let out = '';
  for (const ch of s) {
    const code = ch.codePointAt(0)!;
    if (code >= 0x30a1 && code <= 0x30f6) out += String.fromCodePoint(code - 0x60);
    else if ((code >= 0x3041 && code <= 0x3096) || ch === 'ー') out += ch;
  }
  return out;
}

export type ScoreResult = {
  /** 0–100 */
  score: number;
  /** Từng chữ kana của câu mẫu: true = người học đọc đúng chữ đó. */
  marks: { ch: string; ok: boolean }[];
};

/** Điểm = phần chung dài nhất (LCS) so với độ dài lớn hơn của hai câu, để đọc thừa cũng bị trừ. */
export function scoreReading(expected: string, heard: string): ScoreResult {
  const a = Array.from(normalizeKana(expected));
  const b = Array.from(normalizeKana(heard));
  if (!a.length) return { score: 0, marks: [] };
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ok = new Array<boolean>(a.length).fill(false);
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      ok[i] = true;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  const score = Math.round((dp[0][0] / Math.max(a.length, b.length)) * 100);
  return { score, marks: a.map((ch, k) => ({ ch, ok: ok[k] })) };
}

/** Mức đánh giá theo đặc tả: ≥85 tốt, 60–84 được, <60 nghe lại bản chậm. */
export function band(score: number): 'good' | 'ok' | 'retry' {
  return score >= 85 ? 'good' : score >= 60 ? 'ok' : 'retry';
}
