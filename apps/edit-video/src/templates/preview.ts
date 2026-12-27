/**
 * Kịch bản xem trước động cho ô mẫu (không dựng video): các "cảnh" theo ô của mẫu, cảnh sau vào bằng kiểu chuyển cảnh
 * của mẫu, tiêu đề vào bằng hiệu ứng chữ của mẫu. Giao diện vẽ bằng khối màu + Animated (luồng gốc), nên mỗi ô chỉ tốn
 * vài View. Hàm thuần, có test.
 */
import type { TextAnimationType, TransitionType } from '../engine/types';
import { getTemplate } from './catalog';
import { engineTextAnim, engineTransition } from './render';

/** Kiểu vào cảnh mà ô xem trước vẽ được bằng opacity/transform. */
export type PreviewEnter =
  | 'cut'
  | 'fade'
  | 'dip-white'
  | 'dip-black'
  | 'slide-left'
  | 'slide-right'
  | 'slide-up'
  | 'slide-down'
  | 'zoom-in'
  | 'zoom-out'
  | 'spin'
  | 'glitch';

export type PreviewTextAnim =
  | 'fade'
  | 'slide-up'
  | 'slide-down'
  | 'slide-left'
  | 'slide-right'
  | 'zoom'
  | 'pop'
  | 'bounce'
  | 'typewriter'
  | 'blink'
  | 'spin';

export type PreviewScene = {
  startMs: number;
  endMs: number;
  /** Cảnh này vào trong [startMs, startMs + inMs]. Cảnh đầu: 0. */
  inMs: number;
  enter: PreviewEnter;
  /** Ô gợi ý loại nội dung: ảnh hay video. */
  kind: 'photo' | 'video' | 'any';
  /** Chọn cặp màu và hình trang trí, 0..3. */
  tone: number;
  /** Phóng nhẹ trong cảnh (Ken Burns): vào hay ra. */
  zoom: 'in' | 'out';
};

export type PreviewSpec = {
  cycleMs: number;
  /** Khung tĩnh khi ô không chạy: cảnh đầu, tiêu đề đã hiện. */
  restMs: number;
  scenes: PreviewScene[];
  text: { anim: PreviewTextAnim; inStartMs: number; inEndMs: number; outStartMs: number; outEndMs: number };
};

/** Tối đa số cảnh vẽ trong một ô (mẫu nhiều ô hơn thì xem trước 6 ô đầu). */
export const PREVIEW_MAX_SCENES = 6;
const SCENE_MIN = 650;
const SCENE_MAX = 1300;
const CYCLE_MAX = 5200;
const CYCLE_MIN = 1800;

const ENTER_OF: Record<TransitionType, PreviewEnter> = {
  none: 'cut',
  fade: 'fade',
  dissolve: 'fade',
  blur: 'fade',
  pixelate: 'fade',
  'fade-black': 'dip-black',
  'fade-white': 'dip-white',
  flash: 'dip-white',
  'zoom-in': 'zoom-in',
  'zoom-fade': 'zoom-in',
  'circle-open': 'zoom-out',
  'zoom-out': 'zoom-out',
  'slide-left': 'slide-left',
  'wipe-left': 'slide-left',
  whip: 'slide-left',
  'slide-right': 'slide-right',
  'wipe-right': 'slide-right',
  'slide-up': 'slide-up',
  'wipe-up': 'slide-up',
  'slide-down': 'slide-down',
  'wipe-down': 'slide-down',
  spin: 'spin',
  glitch: 'glitch',
  'x-dissolve': 'fade',
  'x-slide-left': 'slide-left',
  'x-slide-right': 'slide-right',
  'x-slide-up': 'slide-up',
  'x-slide-down': 'slide-down',
  'x-zoom': 'zoom-in',
  'x-spin': 'spin',
};

const TEXT_OF: Record<TextAnimationType, PreviewTextAnim> = {
  none: 'fade',
  fade: 'fade',
  'slide-up': 'slide-up',
  'slide-down': 'slide-down',
  'slide-left': 'slide-left',
  'slide-right': 'slide-right',
  zoom: 'zoom',
  pop: 'pop',
  typewriter: 'typewriter',
  bounce: 'bounce',
  blink: 'blink',
  spin: 'spin',
};

export function previewEnterOf(t: TransitionType): PreviewEnter {
  return ENTER_OF[t] ?? 'fade';
}

/** Kịch bản xem trước của một mẫu; null nếu mã sai. Mẫu sinh nằm trong bộ nhớ đệm LRU của catalog. */
export function previewSpec(id: string): PreviewSpec | null {
  const tpl = getTemplate(id);
  if (!tpl || !tpl.slots.length) return null;
  const slots = tpl.slots.slice(0, PREVIEW_MAX_SCENES);
  const real = slots.reduce((s, x) => s + x.durationMs, 0);
  // Co thời lượng thật về một vòng ngắn, giữ tỉ lệ giữa các ô, mỗi cảnh 0,65..1,3 giây.
  const scale = Math.min(1, CYCLE_MAX / Math.max(1, real));
  const scenes: PreviewScene[] = [];
  let t = 0;
  slots.forEach((s, i) => {
    const d = Math.round(Math.max(SCENE_MIN, Math.min(SCENE_MAX, s.durationMs * scale)));
    const prev = i > 0 ? slots[i - 1].transition : undefined;
    const enter = i === 0 ? 'cut' : prev ? previewEnterOf(engineTransition(prev.id)) : 'cut';
    scenes.push({
      startMs: t,
      endMs: t + d,
      inMs: i === 0 || enter === 'cut' ? 0 : Math.round(Math.min(420, d * 0.4)),
      enter,
      kind: s.kind,
      tone: i % 4,
      zoom: i % 2 ? 'out' : 'in',
    });
    t += d;
  });
  // Mẫu ít ô: kéo cảnh cuối để một vòng đủ chỗ cho chữ vào và ra.
  if (t < CYCLE_MIN) {
    scenes[scenes.length - 1].endMs += CYCLE_MIN - t;
    t = CYCLE_MIN;
  }
  const cycleMs = t;
  const title = tpl.texts.find((x) => x.role === 'title') ?? tpl.texts[0];
  const anim = title ? (TEXT_OF[engineTextAnim(title.anim)] ?? 'fade') : 'fade';
  const inStartMs = Math.min(150, Math.round(scenes[0].endMs * 0.15));
  const inEndMs = inStartMs + (anim === 'typewriter' ? 600 : 420);
  const outEndMs = cycleMs - 40;
  const outStartMs = Math.max(inEndMs + 1, outEndMs - 260);
  const restMs = Math.min(scenes[0].endMs - 1, inEndMs + 50);
  return { cycleMs, restMs, scenes, text: { anim, inStartMs, inEndMs, outStartMs, outEndMs } };
}
