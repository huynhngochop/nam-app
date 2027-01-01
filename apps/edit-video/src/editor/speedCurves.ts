/**
 * B9 đường cong tốc độ: mẫu có sẵn (kiểu CapCut: dựng nhanh, anh hùng, đạn bay…). Điểm theo vị trí trong đoạn nguồn.
 * Thuần TS, có test.
 */
import type { SpeedPoint } from '../engine/types';

export type SpeedCurvePreset = { id: string; name: string; points: SpeedPoint[] };

const P = (...xs: [number, number][]): SpeedPoint[] => xs.map(([at, speed]) => ({ at, speed }));

export const SPEED_CURVE_PRESETS: SpeedCurvePreset[] = [
  { id: 'montage', name: 'Dựng nhanh', points: P([0, 1], [0.15, 2.5], [0.35, 0.6], [0.55, 2.5], [0.8, 0.6], [1, 1]) },
  { id: 'hero', name: 'Anh hùng', points: P([0, 1], [0.35, 1.5], [0.45, 0.25], [0.6, 0.25], [0.7, 1.5], [1, 1]) },
  { id: 'bullet', name: 'Đạn bay', points: P([0, 2.5], [0.4, 2.5], [0.5, 0.3], [0.6, 2.5], [1, 2.5]) },
  { id: 'jump', name: 'Nhảy cắt', points: P([0, 0.8], [0.3, 0.8], [0.4, 4], [0.6, 4], [0.7, 0.8], [1, 0.8]) },
  { id: 'flash-in', name: 'Vào nhanh', points: P([0, 4], [0.4, 1], [1, 1]) },
  { id: 'flash-out', name: 'Ra nhanh', points: P([0, 1], [0.6, 1], [1, 4]) },
];

/** Mẫu trùng với đường cong đang dùng (để đánh dấu), hoặc null. */
export function presetOf(points: SpeedPoint[] | undefined): string | null {
  if (!points) return null;
  const hit = SPEED_CURVE_PRESETS.find(
    (p) =>
      p.points.length === points.length &&
      p.points.every((q, i) => Math.abs(q.at - points[i].at) < 1e-3 && Math.abs(q.speed - points[i].speed) < 1e-3),
  );
  return hit?.id ?? null;
}

/* ------------------------------------------------------------------ Tự chỉnh (đợt 5) */

const MIN = 0.25;
const MAX = 4;
const r2 = (v: number) => Math.round(v * 100) / 100;

/** Đường cong phẳng 1x để bắt đầu tự chỉnh: ba điểm đầu, giữa, cuối. */
export const FLAT_CURVE: SpeedPoint[] = P([0, 1], [0.5, 1], [1, 1]);

/** Tốc độ sang vị trí thanh kéo 0..1 theo thang log2 (0,25x ở 0, 1x ở giữa, 4x ở 1). */
export const speedToUnit = (speed: number): number =>
  (Math.log2(Math.max(MIN, Math.min(MAX, speed))) - Math.log2(MIN)) / (Math.log2(MAX) - Math.log2(MIN));

/** Vị trí thanh kéo 0..1 sang tốc độ, làm tròn 0,05x (dưới 1x) hay 0,1x (từ 1x). */
export function unitToSpeed(u: number): number {
  const v = 2 ** (Math.log2(MIN) + Math.max(0, Math.min(1, u)) * (Math.log2(MAX) - Math.log2(MIN)));
  const step = v < 1 ? 0.05 : 0.1;
  return r2(Math.max(MIN, Math.min(MAX, Math.round(v / step) * step)));
}

/** Đổi tốc độ của điểm thứ i. */
export function setCurvePoint(points: SpeedPoint[], i: number, speed: number): SpeedPoint[] {
  if (i < 0 || i >= points.length) return points;
  const s = r2(Math.max(MIN, Math.min(MAX, speed)));
  if (points[i].speed === s) return points;
  return points.map((p, k) => (k === i ? { ...p, speed: s } : p));
}

/** Thêm một điểm vào giữa khoảng rộng nhất, tốc độ bằng trung bình hai điểm hai bên. Tối đa 10 điểm. */
export function addCurvePoint(points: SpeedPoint[]): SpeedPoint[] {
  if (points.length < 2 || points.length >= 10) return points;
  let best = 0;
  for (let i = 1; i < points.length - 1; i++)
    if (points[i + 1].at - points[i].at > points[best + 1].at - points[best].at) best = i;
  const a = points[best];
  const b = points[best + 1];
  const mid: SpeedPoint = { at: r2((a.at + b.at) / 2), speed: r2((a.speed + b.speed) / 2) };
  return [...points.slice(0, best + 1), mid, ...points.slice(best + 1)];
}

/** Bỏ điểm thứ i. Giữ điểm đầu và cuối, và ít nhất hai điểm. */
export function removeCurvePoint(points: SpeedPoint[], i: number): SpeedPoint[] {
  if (points.length <= 2 || i <= 0 || i >= points.length - 1) return points;
  return points.filter((_, k) => k !== i);
}
