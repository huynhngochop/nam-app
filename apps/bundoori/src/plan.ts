/** Kế hoạch mỗi ngày và mở cấp mới (đặc tả mục Luồng nhớ câu và lịch ôn). */
import { isLearned, type Card } from './srs';

export type Goal = 5 | 10 | 20;
export const GOALS: Goal[] = [5, 10, 20];
/** Quá ngưỡng câu đến hạn thì hôm đó tạm không thêm câu mới. */
export const MAX_DUE_BEFORE_PAUSE = 60;
/** Tỷ lệ câu đã thuộc để mở cấp tiếp theo. */
export const UNLOCK_RATIO = 0.7;

export type DailyPlan = { reviews: string[]; fresh: string[]; paused: boolean };

export function dailyPlan(order: string[], cards: Record<string, Card>, goal: Goal, now: number): DailyPlan {
  const reviews = Object.entries(cards)
    .filter(([id, c]) => c.reps > 0 && c.due <= now && order.includes(id))
    .sort((a, b) => a[1].due - b[1].due)
    .map(([id]) => id);
  const paused = reviews.length > MAX_DUE_BEFORE_PAUSE;
  const fresh = paused ? [] : order.filter((id) => !cards[id] || cards[id].reps === 0).slice(0, goal);
  return { reviews, fresh, paused };
}

/** Phần trăm câu đã thuộc trong một tập id (0–1). */
export function learnedRatio(ids: string[], cards: Record<string, Card>): number {
  if (!ids.length) return 0;
  return ids.filter((id) => isLearned(cards[id])).length / ids.length;
}

/** Chuỗi ngày học liên tiếp tính đến hôm nay (hoặc hôm qua nếu hôm nay chưa học). */
export function streak(days: string[], today: string, yesterdayOf: (d: string) => string): number {
  const set = new Set(days);
  let d = set.has(today) ? today : yesterdayOf(today);
  let n = 0;
  while (set.has(d)) {
    n++;
    d = yesterdayOf(d);
  }
  return n;
}
