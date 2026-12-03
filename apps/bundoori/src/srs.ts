/**
 * Lịch ôn lặp lại ngắt quãng, tính hoàn toàn trên máy.
 * Bản đầu dùng thuật toán kiểu SM-2 rút gọn (không thêm thư viện). Có thể thay bằng ts-fsrs sau
 * mà không đổi giao diện: chỉ cần giữ hàm `review` và kiểu `Card`.
 */
export type Grade = 1 | 2 | 3 | 4; // Quên · Khó · Nhớ · Dễ
export type Card = {
  /** Lần ôn kế tiếp (ms). */
  due: number;
  /** Khoảng cách hiện tại (ngày). 0 = đang học trong buổi. */
  ivl: number;
  ease: number;
  reps: number;
  lapses: number;
  /** Điểm phát âm gần nhất (0–100), nếu có. */
  lastScore?: number;
};

export const DAY = 86_400_000;
export const LEARNED_DAYS = 21;
const MIN_EASE = 1.3;

export const newCard = (now: number): Card => ({ due: now, ivl: 0, ease: 2.5, reps: 0, lapses: 0 });

/** Lần đầu: Quên = ôn lại ngay trong buổi, Khó 1 ngày, Nhớ 3 ngày, Dễ 7 ngày (đặc tả, mục Lịch ôn). */
const FIRST: Record<Grade, number> = { 1: 0, 2: 1, 3: 3, 4: 7 };

export function review(card: Card, g: Grade, now: number): Card {
  let { ivl, ease, lapses } = card;
  if (g === 1) {
    lapses += card.reps > 0 ? 1 : 0;
    ease = Math.max(MIN_EASE, ease - 0.2);
    return { ...card, ivl: 0, ease, lapses, reps: card.reps + 1, due: now + 10 * 60_000 };
  }
  if (card.reps === 0 || ivl === 0) ivl = FIRST[g];
  else if (g === 2) ivl = Math.max(1, Math.round(ivl * 1.2));
  else if (g === 3) ivl = Math.max(ivl + 1, Math.round(ivl * ease));
  else ivl = Math.max(ivl + 2, Math.round(ivl * ease * 1.3));
  if (g === 2) ease = Math.max(MIN_EASE, ease - 0.15);
  if (g === 4) ease += 0.15;
  return { ...card, ivl, ease, reps: card.reps + 1, due: startOfDayMs(now) + ivl * DAY };
}

/** Thuộc câu = lần ôn kế cách từ 21 ngày trở lên. */
export const isLearned = (c: Card | undefined) => !!c && c.ivl >= LEARNED_DAYS;

/** Nút gợi ý theo điểm phát âm: dưới 60 Quên, dưới 75 Khó, dưới 90 Nhớ, còn lại Dễ. */
export function suggestGrade(score: number): Grade {
  return score < 60 ? 1 : score < 75 ? 2 : score < 90 ? 3 : 4;
}

/** Khoảng ôn kế tiếp nếu chọn nút g, để hiện dưới mỗi nút ("1 ngày", "3 ngày"…). */
export function previewDays(card: Card | undefined, g: Grade, now: number): number {
  const next = review(card ?? newCard(now), g, now);
  return next.ivl;
}

function startOfDayMs(ms: number) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
