/**
 * Đợt 6 (thước đo CapCut, `CAPCUT-PARITY.md`): thao tác thuần, có test ở `tests/edit-video-round6.test.ts`.
 * - Quay chậm: đặt nhanh tốc độ chậm kèm chế độ mượt (hoà khung), bật tắt chế độ mượt.
 */
import { setClipSpeed } from '../engine/timeline';
import type { MainClip, Project } from '../engine/types';

const touch = (p: Project, now: number): Project => ({ ...p, updatedAt: now });

/** Các mức quay chậm gợi ý ở bảng Tốc độ. */
export const SLOW_MO_PRESETS: readonly { speed: number; name: string }[] = [
  { speed: 0.5, name: 'Chậm 0,5x' },
  { speed: 0.33, name: 'Chậm 0,33x' },
  { speed: 0.25, name: 'Rất chậm 0,25x' },
];

/** Đoạn có chỗ chạy dưới 1x (tốc độ đều hoặc một điểm của đường cong). */
export function isSlow(c: MainClip): boolean {
  if (c.type !== 'video') return false;
  if (c.speedCurve?.length && !c.reverse) return c.speedCurve.some((x) => x.speed < 0.99);
  return (c.speed ?? 1) < 0.99;
}

/** Bật hoặc tắt quay chậm mượt cho đoạn video. Không đổi gì thì trả lại đúng dự án cũ. */
export function setSmoothSlow(p: Project, id: string, on: boolean, now: number): Project {
  const c = p.main.find((x) => x.id === id);
  if (!c || c.type !== 'video' || !!c.smoothSlow === on) return p;
  return touch(
    { ...p, main: p.main.map((x) => (x.id === id && x.type === 'video' ? { ...x, smoothSlow: on || undefined } : x)) },
    now,
  );
}

/** Một chạm quay chậm: tốc độ đều `speed`, bỏ đường cong, bật chế độ mượt. */
export function applySlowMo(p: Project, id: string, speed: number, now: number): Project {
  const c = p.main.find((x) => x.id === id);
  if (!c || c.type !== 'video') return p;
  if ((c.speed ?? 1) === speed && !c.speedCurve && c.smoothSlow) return p;
  const sped = setClipSpeed(p, id, speed);
  return touch(
    { ...sped, main: sped.main.map((x) => (x.id === id && x.type === 'video' ? { ...x, smoothSlow: true } : x)) },
    now,
  );
}
