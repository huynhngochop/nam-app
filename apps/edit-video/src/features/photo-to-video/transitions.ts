// Chọn chuyển cảnh giữa các ảnh, chỉ dùng mã có trong TRANSITIONS của bộ máy video (engine/catalog.ts).
import type { TransitionType } from '../../engine/types';
import type { Rng } from './rng';

export type TransitionMood = 'calm' | 'energetic';
export type TransitionStyle = 'auto' | 'none' | TransitionMood | { fixed: TransitionType };

export const CALM_TRANSITIONS: readonly TransitionType[] = ['fade', 'dissolve', 'blur', 'zoom-fade'];
export const ENERGETIC_TRANSITIONS: readonly TransitionType[] = [
  'slide-left',
  'slide-up',
  'zoom-in',
  'whip',
  'flash',
  'spin',
];

/** Chuyển cảnh chiếm tối đa 35% clip ngắn hơn ở hai bên điểm cắt (engine cho tới 50%, để dư cho ảnh kịp hiện rõ). */
export const MAX_TRANSITION_SHARE = 0.35;

export function transitionDuration(mood: TransitionMood, prevMs: number, nextMs: number): number {
  const want = mood === 'calm' ? 600 : 300;
  return Math.round(Math.min(want, Math.min(prevMs, nextMs) * MAX_TRANSITION_SHARE));
}

/** Mã chuyển cảnh cho từng điểm cắt (n ảnh có n-1 điểm cắt). null là cắt thẳng. */
export function chooseTransitions(
  cuts: number,
  style: TransitionStyle,
  mood: TransitionMood,
  rng: Rng,
): (TransitionType | null)[] {
  if (style === 'none') return Array(cuts).fill(null);
  if (typeof style === 'object') return Array(cuts).fill(style.fixed);
  const m = style === 'auto' ? mood : style;
  const list = m === 'calm' ? CALM_TRANSITIONS : ENERGETIC_TRANSITIONS;
  const out: (TransitionType | null)[] = [];
  let prev: TransitionType | null = null;
  for (let i = 0; i < cuts; i++) {
    // Video nhanh xen một số điểm cắt thẳng cho đỡ rối mắt.
    if (m === 'energetic' && rng.next() < 0.3) {
      out.push(null);
      continue;
    }
    let t = rng.pick(list);
    if (t === prev) t = list[(list.indexOf(t) + 1) % list.length];
    out.push(t);
    prev = t;
  }
  return out;
}
