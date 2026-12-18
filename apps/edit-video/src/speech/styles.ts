/**
 * Kiểu phụ đề tự động và dựng lớp chữ từ dòng phụ đề. File thuần, có test.
 *
 * Mỗi dòng thành một TextOverlay có `words` (thời gian từng chữ): engine tô chữ đang đọc bằng `style.activeColor` và
 * phóng `style.activeScale` kiểu karaoke. Kiểu "Bật từng chữ" thì mỗi chữ một lớp. Phông dùng mã trong
 * `src/templates-fonts.ts` như TEXT_PRESETS (`src/editor/textPresets.ts`); giao diện chép phông ra máy bằng
 * `prepareFonts` rồi truyền `fontUri`.
 */
import { uid } from '@nam/core';
import type { AspectRatio, OverlayAnimation, TextOverlay, TextStyle } from '../engine/types';
import type { CaptionLine } from './types';

export type CaptionMode = 'line' | 'word';
export type CaptionPlacement = 'bottom' | 'center';

export interface CaptionStyle {
  id: string;
  name: string;
  /** Mã phông trong TEMPLATE_FONT_IDS. Bỏ trống: phông hệ thống. */
  fontId?: string;
  /** Kiểu chữ (chưa có fontUri), luôn có activeColor và activeScale. */
  style: TextStyle & { activeColor: string; activeScale: number };
  /** 'line': cả dòng hiện, chữ đang đọc đổi màu. 'word': hiện từng chữ một. */
  mode: CaptionMode;
  placement: CaptionPlacement;
  uppercase?: boolean;
  animationIn?: OverlayAnimation;
  animationOut?: OverlayAnimation;
}

/** Tiền tố id của lớp phụ đề tự động (để giao diện nhận ra và thay cả loạt khi tạo lại). */
export const CAPTION_ID_PREFIX = 'cap-';

/** Lớp phụ đề nằm trên các lớp chữ khác, dưới nhãn "Tạo bằng AI" (z 1000). */
export const CAPTION_Z = 500;

const BLACK_STROKE = { color: '#000000', width: 0.12 };
const SOFT_SHADOW = { color: '#99000000', blur: 0.12, dx: 0.03, dy: 0.05 };
const FADE: OverlayAnimation = { type: 'fade', durationMs: 120 };

export const CAPTION_STYLES: readonly CaptionStyle[] = [
  {
    id: 'karaoke-yellow',
    name: 'Karaoke vàng',
    fontId: 'be-vietnam-pro',
    style: {
      size: 0.05,
      color: '#FFFFFF',
      bold: true,
      stroke: BLACK_STROKE,
      maxWidth: 0.86,
      activeColor: '#FFE14D',
      activeScale: 1.1,
    },
    mode: 'line',
    placement: 'bottom',
    animationIn: FADE,
  },
  {
    id: 'box-dark',
    name: 'Hộp tối',
    fontId: 'lexend',
    style: {
      size: 0.045,
      color: '#FFFFFF',
      box: { color: '#B3000000', padding: 0.3, radius: 0.2 },
      maxWidth: 0.86,
      activeColor: '#4DD8FF',
      activeScale: 1,
    },
    mode: 'line',
    placement: 'bottom',
    animationIn: FADE,
  },
  {
    id: 'bold-pop',
    name: 'Nổi bật',
    fontId: 'montserrat',
    style: {
      size: 0.055,
      color: '#FFFFFF',
      bold: true,
      stroke: { color: '#000000', width: 0.14 },
      maxWidth: 0.86,
      activeColor: '#7CFF4D',
      activeScale: 1.25,
    },
    mode: 'line',
    placement: 'bottom',
    uppercase: true,
    animationIn: { type: 'pop', durationMs: 180 },
  },
  {
    id: 'word-pop',
    name: 'Bật từng chữ',
    fontId: 'montserrat',
    style: {
      size: 0.085,
      color: '#FFFFFF',
      bold: true,
      stroke: { color: '#000000', width: 0.14 },
      shadow: SOFT_SHADOW,
      maxWidth: 0.9,
      activeColor: '#FFE14D',
      activeScale: 1.15,
    },
    mode: 'word',
    placement: 'center',
    uppercase: true,
    animationIn: { type: 'pop', durationMs: 120 },
  },
  {
    id: 'neon',
    name: 'Neon',
    fontId: 'montserrat',
    style: {
      size: 0.055,
      color: '#E3FAFF',
      bold: true,
      shadow: { color: '#21D4FF', blur: 0.5 },
      maxWidth: 0.86,
      activeColor: '#FF2BD6',
      activeScale: 1.1,
    },
    mode: 'line',
    placement: 'bottom',
    animationIn: FADE,
  },
  {
    id: 'minimal',
    name: 'Tối giản',
    fontId: 'lexend',
    style: {
      size: 0.042,
      color: '#FFFFFF',
      shadow: SOFT_SHADOW,
      maxWidth: 0.86,
      activeColor: '#FFD27A',
      activeScale: 1,
    },
    mode: 'line',
    placement: 'bottom',
    animationIn: FADE,
    animationOut: FADE,
  },
  {
    id: 'news',
    name: 'Bản tin',
    fontId: 'oswald',
    style: {
      size: 0.045,
      color: '#FFFFFF',
      box: { color: '#1565C0', padding: 0.25, radius: 0 },
      maxWidth: 0.9,
      activeColor: '#FFEB3B',
      activeScale: 1,
    },
    mode: 'line',
    placement: 'bottom',
  },
  {
    id: 'bubble',
    name: 'Bong bóng',
    fontId: 'nunito',
    style: {
      size: 0.05,
      color: '#111111',
      bold: true,
      box: { color: '#FFFFFF', padding: 0.3, radius: 0.5 },
      maxWidth: 0.86,
      activeColor: '#FF2D55',
      activeScale: 1.05,
    },
    mode: 'line',
    placement: 'bottom',
    animationIn: { type: 'pop', durationMs: 160 },
  },
  {
    id: 'comic',
    name: 'Truyện tranh',
    fontId: 'bungee',
    style: {
      size: 0.05,
      color: '#FFD84D',
      stroke: { color: '#1A1A1A', width: 0.14 },
      maxWidth: 0.88,
      activeColor: '#FF4D6D',
      activeScale: 1.2,
    },
    mode: 'line',
    placement: 'bottom',
    animationIn: { type: 'bounce', durationMs: 200 },
  },
  {
    id: 'cinema',
    name: 'Phụ đề phim',
    fontId: 'oswald',
    style: {
      size: 0.042,
      color: '#F5F5F5',
      letterSpacing: 0.04,
      shadow: SOFT_SHADOW,
      maxWidth: 0.9,
      activeColor: '#F5F5F5',
      activeScale: 1,
    },
    mode: 'line',
    placement: 'bottom',
    animationIn: FADE,
    animationOut: FADE,
  },
  {
    id: 'handwrite',
    name: 'Viết tay',
    fontId: 'patrick-hand',
    style: {
      size: 0.06,
      color: '#FFFFFF',
      shadow: SOFT_SHADOW,
      maxWidth: 0.86,
      activeColor: '#FF7AA8',
      activeScale: 1.1,
    },
    mode: 'line',
    placement: 'bottom',
    animationIn: FADE,
  },
];

export const DEFAULT_CAPTION_STYLE_ID = 'karaoke-yellow';

export function findCaptionStyle(id: string): CaptionStyle | undefined {
  return CAPTION_STYLES.find((s) => s.id === id);
}

/**
 * Tâm dòng phụ đề theo khung. Khung dọc chừa khoảng 20% dưới cùng (nút và chữ của mạng xã hội đè lên), khung ngang
 * đặt thấp hơn như phụ đề phim.
 */
export function captionPosition(placement: CaptionPlacement, aspect: AspectRatio = '9:16'): { x: number; y: number } {
  if (placement === 'center') return { x: 0.5, y: aspect === '9:16' ? 0.62 : 0.55 };
  switch (aspect) {
    case '9:16':
      return { x: 0.5, y: 0.76 };
    case '3:4':
    case '4:5':
      return { x: 0.5, y: 0.8 };
    case '1:1':
      return { x: 0.5, y: 0.84 };
    case '4:3':
    case '16:9':
      return { x: 0.5, y: 0.87 };
  }
}

export interface BuildCaptionOptions {
  /** URI phông đã chép ra máy (prepareFonts) cho `style.fontId`. */
  fontUri?: string;
  /** Khung của dự án, để đặt vị trí. Mặc định 9:16. */
  aspect?: AspectRatio;
  /** Đổi vị trí (ví dụ người dùng đã kéo phụ đề lên). */
  position?: { x: number; y: number };
  /** Tạo id. Mặc định `cap-<uid>`. */
  makeId?: () => string;
}

const upper = (s: string) => s.toLocaleUpperCase('vi');

/** Dựng lớp chữ từ dòng phụ đề theo kiểu đã chọn (truyền mã kiểu hoặc chính kiểu). */
export function buildCaptionOverlays(
  lines: readonly CaptionLine[],
  stylePreset: CaptionStyle | string = DEFAULT_CAPTION_STYLE_ID,
  opts: BuildCaptionOptions = {},
): TextOverlay[] {
  const preset =
    typeof stylePreset === 'string'
      ? (findCaptionStyle(stylePreset) ?? findCaptionStyle(DEFAULT_CAPTION_STYLE_ID)!)
      : stylePreset;
  const makeId = opts.makeId ?? (() => `${CAPTION_ID_PREFIX}${uid()}`);
  const position = opts.position ?? captionPosition(preset.placement, opts.aspect);
  const style: TextStyle = { ...preset.style, ...(opts.fontUri ? { fontUri: opts.fontUri } : {}) };
  const fix = preset.uppercase ? upper : (s: string) => s;

  const base = (startMs: number, endMs: number) => ({
    id: makeId(),
    type: 'text' as const,
    startMs: Math.round(startMs),
    endMs: Math.round(Math.max(endMs, startMs + 1)),
    position: { ...position },
    style: { ...style },
    z: CAPTION_Z,
    ...(preset.animationIn ? { animationIn: { ...preset.animationIn } } : {}),
    ...(preset.animationOut ? { animationOut: { ...preset.animationOut } } : {}),
  });

  const out: TextOverlay[] = [];
  for (const line of lines) {
    const words = line.words
      .map((w) => ({ text: fix(w.text.trim()), startMs: Math.round(w.startMs), endMs: Math.round(w.endMs) }))
      .filter((w) => w.text.length > 0);
    if (words.length === 0) continue;
    if (preset.mode === 'word') {
      words.forEach((w, i) => {
        // Chữ hiện tới khi chữ sau bắt đầu (không chớp tắt giữa hai chữ), chữ cuối theo hết dòng.
        const end = i + 1 < words.length ? Math.max(w.endMs, words[i + 1].startMs) : Math.max(w.endMs, line.endMs);
        out.push({ ...base(w.startMs, end), text: w.text, words: [{ ...w, endMs: Math.min(w.endMs, end) }] });
      });
    } else {
      out.push({ ...base(line.startMs, line.endMs), text: words.map((w) => w.text).join(' '), words });
    }
  }
  return out;
}

export function isCaptionOverlay(o: { id: string; type: string }): boolean {
  return o.type === 'text' && o.id.startsWith(CAPTION_ID_PREFIX);
}
