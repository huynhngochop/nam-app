/**
 * Luật tần suất quảng cáo xen kẽ, hàm thuần để dễ kiểm thử. Bộ đếm (số lần đã làm việc, lần hiện gần nhất) app tự lưu.
 */
export type InterstitialRule = {
  /** Bỏ qua bấy nhiêu lần đầu (người mới chưa thấy quảng cáo xen kẽ). */
  skipFirst: number;
  /** Cách lần hiện trước ít nhất bấy nhiêu ms. */
  minGapMs: number;
};

export function shouldShowInterstitial(
  rule: InterstitialRule,
  counters: { done: number; lastShownAt: number },
  now: number,
): boolean {
  if (counters.done <= rule.skipFirst) return false;
  if (counters.lastShownAt > 0 && now - counters.lastShownAt < rule.minGapMs) return false;
  return true;
}
