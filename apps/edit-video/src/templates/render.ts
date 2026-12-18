/**
 * Đổi từ vựng của template (chuyển động, bộ lọc, chuyển cảnh, hiệu ứng chữ, bố cục chữ) sang kiểu dữ liệu bộ máy
 * video hiểu. Mã trong template giữ nguyên mãi; bộ máy có thêm hiệu ứng riêng thì chỉ sửa ở đây và cột `engine`
 * trong library.ts, dự án mới vẽ đẹp hơn mà không phải đổi dữ liệu template.
 */
import type { Filter, Motion, TextAnimationType, TextStyle, TransformKeyframe, TransitionType } from '../engine/types';
import { FILTER_BY_ID, TEXT_ANIM_BY_ID, TRANSITION_BY_ID, type Palette } from './library';
import type { TextRole } from './types';

export const ENGINE_TRANSITIONS: readonly TransitionType[] = [
  'none',
  'fade',
  'fade-black',
  'fade-white',
  'flash',
  'zoom-in',
  'zoom-out',
  'slide-left',
  'slide-right',
  'slide-up',
  'slide-down',
  'wipe-left',
  'wipe-right',
  'wipe-up',
  'wipe-down',
  'circle-open',
  'blur',
  'spin',
  'pixelate',
  'glitch',
  'dissolve',
  'whip',
  'zoom-fade',
];

export const ENGINE_TEXT_ANIMS: readonly TextAnimationType[] = [
  'none',
  'fade',
  'slide-up',
  'slide-down',
  'slide-left',
  'slide-right',
  'zoom',
  'pop',
  'typewriter',
  'bounce',
  'blink',
  'spin',
];

/** FILTER_PRESETS của bộ máy video (src/engine/catalog.ts). */
export const ENGINE_FILTER_PRESETS: readonly string[] = [
  'original',
  'vivid',
  'warm',
  'cool',
  'sunset',
  'fresh',
  'film',
  'fade',
  'mono',
  'noir',
  'sepia',
  'dramatic',
  'bright',
  'moody',
  'pastel',
  'teal-orange',
  'food',
  'nature',
  'portrait',
  'night',
  'retro',
  'cyber',
  'golden',
  'matte',
];

export function engineTransition(id: string): TransitionType {
  return (TRANSITION_BY_ID.get(id)?.engine as TransitionType | undefined) ?? 'fade';
}

export function engineTextAnim(id: string): TextAnimationType {
  return (TEXT_ANIM_BY_ID.get(id)?.engine as TextAnimationType | undefined) ?? 'fade';
}

/** Bộ lọc của template → Filter của bộ máy. `intensity` 0..1 nhân cả preset lẫn phần chỉnh thêm. */
export function engineFilter(id: string, intensity = 1): Filter | undefined {
  const f = FILTER_BY_ID.get(id);
  if (!f || (f.preset === 'original' && !Object.keys(f.adjust).length)) return undefined;
  const out: Filter = { preset: f.preset };
  if (intensity !== 1) out.intensity = intensity;
  const keys = Object.keys(f.adjust) as (keyof typeof f.adjust)[];
  if (keys.length) {
    out.adjust = {};
    for (const k of keys) out.adjust[k] = round3(f.adjust[k]! * intensity);
  }
  return out;
}

/**
 * Chuyển động của ô ảnh → keyframes. Ảnh dùng đủ 12 kiểu; video chỉ nên dùng 'punch' (video đã tự chuyển động).
 * Công thức Ken Burns giống kenBurns() trong src/engine/timeline.ts để ảnh từ template và từ phần D trông như nhau.
 */
export function engineMotion(id: string, durationMs: number, strength = 1): Motion | undefined {
  const d = Math.max(1, Math.round(durationMs));
  const z = 1 + 0.3 * strength;
  const p = 0.12 * strength;
  const zp = 1 + p * 2.2;
  const two = (a: Omit<TransformKeyframe, 'atMs'>, b: Omit<TransformKeyframe, 'atMs'>): Motion => ({
    keyframes: [
      { atMs: 0, easing: 'linear', ...a },
      { atMs: d, ...b },
    ],
  });
  switch (id) {
    case 'ken-in':
      return two({ scale: 1 }, { scale: z });
    case 'ken-out':
      return two({ scale: z }, { scale: 1 });
    case 'pan-left':
      return two({ scale: zp, x: p }, { scale: zp, x: -p });
    case 'pan-right':
      return two({ scale: zp, x: -p }, { scale: zp, x: p });
    case 'pan-up':
      return two({ scale: zp, y: p }, { scale: zp, y: -p });
    case 'pan-down':
      return two({ scale: zp, y: -p }, { scale: zp, y: p });
    case 'tilt-left':
      return two({ scale: 1, x: 0 }, { scale: z, x: -p / 2, rotation: -2 * strength });
    case 'tilt-right':
      return two({ scale: 1, x: 0 }, { scale: z, x: p / 2, rotation: 2 * strength });
    case 'drift':
      return two({ scale: 1.06, x: -0.02 }, { scale: 1.12, x: 0.02 });
    case 'punch': {
      const hit = Math.min(260, Math.round(d / 3));
      return {
        keyframes: [
          { atMs: 0, scale: 1.14, easing: 'ease-out' },
          { atMs: hit, scale: 1 },
          { atMs: d, scale: 1 },
        ],
      };
    }
    case 'shake': {
      const kf: TransformKeyframe[] = [];
      const step = 90;
      const n = Math.min(8, Math.floor(Math.min(d, 720) / step));
      for (let i = 0; i < n; i++)
        kf.push({ atMs: i * step, scale: 1.06, x: i % 2 ? -0.012 : 0.012, rotation: i % 2 ? -0.6 : 0.6 });
      kf.push({ atMs: n * step, scale: 1.06, x: 0, rotation: 0 });
      if (n * step < d) kf.push({ atMs: d, scale: 1.06, x: 0, rotation: 0 });
      return { keyframes: kf };
    }
    default:
      return undefined;
  }
}

const SIZE: Record<TextRole, number> = { title: 0.07, caption: 0.045, ending: 0.065 };

/** Vị trí, cỡ và kiểu chữ theo bố cục. Toạ độ là tâm lớp chữ, tỉ lệ khung 0..1. */
export function engineTextLayout(
  layout: string,
  role: TextRole,
  palette: Palette,
  fontUri?: string,
): { position: { x: number; y: number }; style: TextStyle } {
  const style: TextStyle = {
    size: SIZE[role],
    color: palette.fg,
    stroke: { color: palette.stroke, width: 0.08 },
  };
  if (fontUri) style.fontUri = fontUri;
  let position = { x: 0.5, y: 0.5 };
  switch (layout) {
    case 'title-top':
    case 'split':
      position = { x: 0.5, y: 0.15 };
      break;
    case 'title-bottom':
      position = { x: 0.5, y: 0.82 };
      break;
    case 'lower-third':
      position = { x: 0.5, y: 0.72 };
      style.shadow = { color: '#80000000', blur: 0.2, dy: 0.05 };
      break;
    case 'caption-bottom':
      position = { x: 0.5, y: 0.85 };
      style.size = Math.min(style.size!, 0.045);
      style.stroke = undefined;
      style.box = { color: withAlpha(palette.stroke, 'B3'), padding: 0.35, radius: 0.3 };
      break;
    case 'corner-tl':
      position = { x: 0.3, y: 0.12 };
      style.align = 'left';
      style.maxWidth = 0.55;
      break;
    case 'corner-br':
      position = { x: 0.7, y: 0.88 };
      style.align = 'right';
      style.maxWidth = 0.55;
      break;
    case 'big-stroke':
      style.size = role === 'caption' ? 0.06 : 0.1;
      style.stroke = { color: palette.stroke, width: 0.12 };
      break;
    case 'band':
      position = { x: 0.5, y: 0.5 };
      style.stroke = undefined;
      style.color = readableOn(palette.accent, palette.fg, palette.stroke);
      style.box = { color: palette.accent, padding: 0.5, radius: 0 };
      style.maxWidth = 1;
      break;
  }
  if (!style.stroke) delete style.stroke;
  return { position, style };
}

function withAlpha(hex: string, aa: string): string {
  return hex.length === 7 ? `#${aa}${hex.slice(1)}` : hex;
}

function luminance(hex: string): number {
  const v = hex.slice(-6);
  const c = [0, 2, 4].map((i) => {
    const x = parseInt(v.slice(i, i + 2), 16) / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** Tỉ lệ tương phản WCAG giữa hai màu '#RRGGBB'. */
export function contrastRatio(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Chọn màu chữ đọc rõ hơn trên nền `bg`. */
export function readableOn(bg: string, a: string, b: string): string {
  return contrastRatio(bg, a) >= contrastRatio(bg, b) ? a : b;
}

function round3(x: number): number {
  return Math.round(x * 1000) / 1000;
}
