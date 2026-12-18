// Chuyển động máy cho ảnh tĩnh (zoom chậm, lướt ngang/dọc), tính sẵn thành 2 mốc keyframe cho bộ máy video.
import { rectToTransform, type NormRect } from '../../engine/timeline';
import type { Easing, TransformKeyframe } from '../../engine/types';
import { zoomRect } from './geometry';
import type { Rng } from './rng';

export type MotionKind = 'none' | 'zoomIn' | 'zoomOut' | 'panLeft' | 'panRight' | 'panUp' | 'panDown';
export type MotionStyle = 'auto' | 'subtle' | 'none' | MotionKind;

export const MOTION_KINDS: readonly MotionKind[] = ['zoomIn', 'zoomOut', 'panLeft', 'panRight', 'panUp', 'panDown'];

/** Một mốc chuyển động dạng "vùng ảnh hiện ra": t từ 0 (đầu clip) đến 1 (cuối clip). */
export interface RectKeyframe {
  t: number;
  rect: NormRect;
  easing?: Easing;
}

/** Đổi mốc dạng vùng ảnh thành keyframe của bộ máy video (scale, x, y theo khung). */
export function toEngineKeyframes(
  frames: RectKeyframe[],
  durationMs: number,
  srcAspect: number,
  canvasAspect: number,
): TransformKeyframe[] {
  const r = (v: number) => Math.round(v * 1e5) / 1e5;
  return frames.map((f) => {
    const tr = rectToTransform(f.rect, srcAspect, canvasAspect);
    const k: TransformKeyframe = { atMs: Math.round(f.t * durationMs), scale: r(tr.scale), x: r(tr.x), y: r(tr.y) };
    if (f.easing) k.easing = f.easing;
    return k;
  });
}

/** Độ zoom theo độ dài clip: clip dài zoom nhiều hơn một chút để chuyển động vẫn thấy rõ, tối đa 1,18. */
export function zoomFor(durationMs: number, subtle: boolean): number {
  const base = subtle ? 1.04 : 1.08;
  const extra = Math.min(durationMs / 1000, 6) * (subtle ? 0.006 : 0.017);
  return Math.min(base + extra, 1.18);
}

/** Zoom lớn nhất mà buildMotion có thể dùng, để tính kích thước giải mã ảnh. */
export const MAX_ZOOM = 1.18;

/**
 * Chọn kiểu chuyển động hợp với ảnh: ảnh có dư chiều ngang thì lướt ngang, dư chiều dọc thì lướt dọc,
 * còn lại zoom. Không lặp lại kiểu của ảnh trước.
 */
export function chooseMotion(crop: NormRect, letterboxed: boolean, prev: MotionKind | undefined, rng: Rng): MotionKind {
  if (letterboxed) return prev === 'zoomIn' ? 'zoomOut' : 'zoomIn';
  const spareX = 1 - crop.w;
  const spareY = 1 - crop.h;
  const options: MotionKind[] = ['zoomIn', 'zoomOut'];
  if (spareX > 0.15) options.push('panLeft', 'panRight', 'panLeft', 'panRight');
  if (spareY > 0.15) options.push('panUp', 'panDown', 'panUp', 'panDown');
  const filtered = options.filter((k) => k !== prev);
  return rng.pick(filtered.length ? filtered : options);
}

/**
 * Hai mốc đầu và cuối clip. Rect luôn cùng tỉ lệ với khung (chỉ nhân cùng hệ số) và nằm trong vùng cắt,
 * nên không bao giờ lộ mép ảnh; riêng ảnh để nền mờ thì zoom quanh tâm.
 */
export function buildMotion(crop: NormRect, kind: MotionKind, durationMs: number, subtle: boolean): RectKeyframe[] {
  if (kind === 'none') return [{ t: 0, rect: crop }];
  const z = zoomFor(durationMs, subtle);
  const cx = crop.x + crop.w / 2;
  const cy = crop.y + crop.h / 2;
  if (kind === 'zoomIn' || kind === 'zoomOut') {
    const inner = zoomRect(crop, z, cx, cy);
    const [a, b] = kind === 'zoomIn' ? [crop, inner] : [inner, crop];
    return [
      { t: 0, rect: a, easing: 'ease-out' },
      { t: 1, rect: b },
    ];
  }
  // Lướt: dùng toàn bộ ảnh theo chiều lướt nếu vùng cắt hẹp hơn ảnh, rồi đi từ mép này sang mép kia.
  const horizontal = kind === 'panLeft' || kind === 'panRight';
  const area: NormRect = horizontal ? { x: 0, y: crop.y, w: 1, h: crop.h } : { x: crop.x, y: 0, w: crop.w, h: 1 };
  // Vẫn zoom nhẹ để lướt có chỗ chạy cả khi ảnh vừa khít khung.
  const pz = Math.max(1.06, z - 0.04);
  const w = crop.w / pz;
  const h = crop.h / pz;
  const mid = horizontal ? cx : cy;
  const lo = horizontal ? area.x : area.y;
  const hi = horizontal ? area.x + area.w - w : area.y + area.h - h;
  const size = horizontal ? w : h;
  // Quãng lướt tối đa bằng 1/4 khung (dài hơn thì nhìn vội), và không quá phần ảnh còn dư.
  const travel = Math.max(0, Math.min(hi - lo, size * 0.25 * Math.min(durationMs / 2500, 1.6)));
  let s = mid - size / 2 - travel / 2;
  s = Math.min(Math.max(s, lo), hi - travel);
  const e = s + travel;
  const forward = kind === 'panRight' || kind === 'panDown';
  const [p0, p1] = forward ? [s, e] : [e, s];
  const at = (p: number): NormRect =>
    horizontal ? { x: p, y: crop.y + (crop.h - h) / 2, w, h } : { x: crop.x + (crop.w - w) / 2, y: p, w, h };
  return [
    { t: 0, rect: at(p0), easing: 'ease-in-out' },
    { t: 1, rect: at(p1) },
  ];
}
