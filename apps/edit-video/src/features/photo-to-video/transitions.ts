// Chọn chuyển cảnh giữa các ảnh. Mã chuyển cảnh phải khớp danh sách bộ máy video (phần B) hỗ trợ;
// danh sách dưới là bản tạm, đổi theo src/engine khi có.
import type { Rng } from './rng';

export type TransitionMood = 'calm' | 'energetic';
export type TransitionStyle = 'auto' | 'none' | TransitionMood | { fixed: string };

export const CALM_TRANSITIONS = ['fade', 'dissolve', 'blur', 'zoomFade'] as const;
export const ENERGETIC_TRANSITIONS = ['slideLeft', 'slideUp', 'zoomIn', 'whip', 'flash', 'spin'] as const;

/** Chuyển cảnh chiếm tối đa 35% clip ngắn hơn ở hai bên điểm cắt. */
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
): (string | null)[] {
  if (style === 'none') return Array(cuts).fill(null);
  if (typeof style === 'object') return Array(cuts).fill(style.fixed);
  const m = style === 'auto' ? mood : style;
  const list = m === 'calm' ? CALM_TRANSITIONS : ENERGETIC_TRANSITIONS;
  const out: (string | null)[] = [];
  let prev = '';
  for (let i = 0; i < cuts; i++) {
    // Video nhanh xen một số điểm cắt thẳng cho đỡ rối mắt.
    if (m === 'energetic' && rng.next() < 0.3) {
      out.push(null);
      continue;
    }
    let t: string = rng.pick(list);
    if (t === prev) t = list[(list.indexOf(t as never) + 1) % list.length];
    out.push(t);
    prev = t;
  }
  return out;
}
