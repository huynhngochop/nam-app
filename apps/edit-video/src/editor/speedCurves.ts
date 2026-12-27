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
