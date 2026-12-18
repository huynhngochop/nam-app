/**
 * "Xu hướng" trên trang chủ: bộ mẫu xoay vòng theo tuần, không cần mạng. Cùng tuần luôn ra cùng danh sách; tuần sau
 * đổi. Trộn mẫu thiết kế tay (sau nhóm "nổi bật") với mẫu sinh rải đều trong kho. Hàm thuần, có test.
 */
import { handTemplates } from './catalog';
import { GEN_COUNT, genId } from './generator';
import { THEMES } from './styles';

/** Số thứ tự tuần theo lịch của máy (thứ Hai đầu tuần), không phụ thuộc múi giờ UTC. */
export function weekIndex(d: Date): number {
  const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
  // 1/1/1970 là thứ Năm: dời 3 ngày để tuần bắt đầu từ thứ Hai.
  return Math.floor((day + 3) / 7);
}

function mix(x: number): number {
  let h = (x ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** Mã mẫu xu hướng của tuần `week`: `n` mã không trùng, bỏ qua `skipHand` mẫu tay đầu (đã ở mục nổi bật). */
export function trendingIds(week: number, n: number, skipHand = 10): string[] {
  const hand = handTemplates()
    .slice(skipHand)
    .map((t) => t.id);
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (id: string) => {
    if (!seen.has(id) && out.length < n) {
      seen.add(id);
      out.push(id);
    }
  };
  const handTake = Math.min(hand.length, Math.ceil(n / 2));
  const start = hand.length ? mix(week) % hand.length : 0;
  for (let i = 0; i < n; i++) {
    // Xen kẽ: mẫu tay, mẫu sinh, mẫu tay...
    if (i % 2 === 0 && i / 2 < handTake) push(hand[(start + i / 2) % hand.length]);
    else push(genId(mix(week * 131 + i) % GEN_COUNT));
  }
  for (let i = 0; out.length < n && i < n * 4; i++) push(genId(mix(week * 977 + i + n) % GEN_COUNT));
  return out;
}

/** Chủ đề nổi trong tuần (xoay vòng), cho hàng chip ở mục Xu hướng. */
export function trendingThemes(week: number, n = 6): { id: string; name: string }[] {
  const k = THEMES.length;
  const start = mix(week + 7) % k;
  return Array.from({ length: Math.min(n, k) }, (_, i) => {
    const t = THEMES[(start + i) % k];
    return { id: t.id, name: t.name };
  });
}
