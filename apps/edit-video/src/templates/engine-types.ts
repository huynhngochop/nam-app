/**
 * BẢN SAO phần kiểu dự án trong src/engine/types.ts (hợp đồng bộ máy video, phần B, schema 1), để phần template
 * chạy được và qua CI trước khi phần B vào main. Khi src/engine/types.ts đã có trên main: xoá file này và đổi
 * mọi import './engine-types' thành '../engine/types'. Đừng sửa riêng ở đây.
 */

export const ENGINE_SCHEMA_VERSION = 1 as const;

/** Tỉ lệ khung hình của video xuất ra. */
export type AspectRatio = '9:16' | '16:9' | '1:1' | '4:5' | '3:4' | '4:3';

/** Nền phía sau clip khi clip không phủ kín khung (fit = 'contain'). */
export type CanvasBackground =
  | { type: 'color'; color: string }
  /** Chính clip đó phóng to phủ kín khung rồi làm mờ (kiểu "nền mờ"). */
  | { type: 'blur'; amount?: number };

export interface Canvas {
  aspect: AspectRatio;
  /** Mặc định { type: 'color', color: '#000000' }. */
  background?: CanvasBackground;
}

// ---------------------------------------------------------------------------------------------
// Bộ lọc màu và điều chỉnh

/** Các thanh chỉnh màu. Mọi giá trị trong -1..1, 0 là không đổi. */
export interface ColorAdjust {
  brightness?: number;
  contrast?: number;
  saturation?: number;
  /** Ấm (+) hoặc lạnh (−). */
  temperature?: number;
  /** Xanh lá (−) hoặc hồng tím (+). */
  tint?: number;
  /** Xoay màu, độ (−180..180). */
  hue?: number;
  /** Tối bốn góc, 0..1. */
  vignette?: number;
}

export interface Filter {
  /** Mã bộ lọc có sẵn trong FILTER_PRESETS (catalog.ts). Có thể bỏ trống nếu chỉ dùng adjust/lut. */
  preset?: string;
  /**
   * LUT 3D dạng ảnh dải ngang PNG/WebP: rộng N*N, cao N (ví dụ 1024×32 hoặc 4096×64), ô (r,g,b) nằm ở
   * x = b*N + r, y = g. Ghi đè lut của preset nếu có.
   */
  lut?: string;
  /** Độ mạnh của preset/LUT, 0..1. Mặc định 1. */
  intensity?: number;
  /** Chỉnh thêm, cộng dồn lên adjust của preset. */
  adjust?: ColorAdjust;
}

// ---------------------------------------------------------------------------------------------
// Chuyển động (pan/zoom) cho ảnh và video

/** Trạng thái biến đổi của clip trên khung. */
export interface TransformState {
  /** 1 = vừa khung theo `fit`. >1 phóng to. Mặc định 1. */
  scale?: number;
  /** Dịch tâm clip theo chiều ngang, tính theo bề rộng khung (0.1 = sang phải 10% khung). Mặc định 0. */
  x?: number;
  /** Dịch tâm clip theo chiều dọc, tính theo chiều cao khung (0.1 = xuống 10% khung). Mặc định 0. */
  y?: number;
  /** Xoay theo chiều kim đồng hồ, độ. Mặc định 0. */
  rotation?: number;
}

export type Easing = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out';

export interface TransformKeyframe extends TransformState {
  /** Thời điểm tính từ đầu clip trên timeline (đã tính tốc độ), ms. */
  atMs: number;
  /** Cách nội suy từ keyframe này tới keyframe sau. Mặc định 'ease-in-out'. */
  easing?: Easing;
}

/**
 * Chuyển động của clip. Có keyframes thì dùng keyframes; không có thì dùng `transform` tĩnh của clip.
 * Phần D (video từ ảnh) tạo keyframes bằng kenBurns() trong timeline.ts.
 */
export interface Motion {
  keyframes: TransformKeyframe[];
}

// ---------------------------------------------------------------------------------------------
// Chuyển cảnh

/** Mã chuyển cảnh, danh sách đầy đủ và tên tiếng Việt ở TRANSITIONS (catalog.ts). */
export type TransitionType =
  | 'none'
  | 'fade'
  | 'fade-black'
  | 'fade-white'
  | 'flash'
  | 'zoom-in'
  | 'zoom-out'
  | 'slide-left'
  | 'slide-right'
  | 'slide-up'
  | 'slide-down'
  | 'wipe-left'
  | 'wipe-right'
  | 'wipe-up'
  | 'wipe-down'
  | 'circle-open'
  | 'blur'
  | 'spin'
  | 'pixelate'
  | 'glitch'
  /** Bản 1 vẽ giống 'fade' (chưa chồng hình); để sẵn mã cho bản hoà tan thật. */
  | 'dissolve'
  /** Lướt nhanh có nhoè chuyển động. */
  | 'whip'
  /** Phóng nhẹ kèm mờ dần. */
  | 'zoom-fade';

/**
 * Chuyển cảnh nằm ở cuối clip, nối sang clip kế tiếp.
 *
 * Bản 1 (schema 1): chuyển cảnh kiểu "ra rồi vào": nửa đầu chạy trên cuối clip trước, nửa sau trên đầu
 * clip sau, hai clip KHÔNG chồng lên nhau nên tổng độ dài timeline không đổi. Hoà tan chồng hình thật
 * (cross-dissolve) cần hai lớp video, để sau khi Media3 xem trước được nhiều lớp.
 */
export interface Transition {
  type: TransitionType;
  /** Tổng thời gian chuyển cảnh, ms. Mặc định 500. Bị giới hạn bởi nửa độ dài clip ngắn hơn. */
  durationMs?: number;
}

// ---------------------------------------------------------------------------------------------
// Clip trên lớp video chính

interface MainClipBase {
  /** Mã duy nhất trong dự án (dùng nanoid/uuid ngắn). */
  id: string;
  uri: string;
  /** Cách đặt clip vào khung: 'cover' phủ kín (cắt bớt), 'contain' vừa khung (lộ nền). Mặc định 'cover'. */
  fit?: 'cover' | 'contain';
  /** Biến đổi tĩnh. Bị bỏ qua nếu có motion. */
  transform?: TransformState;
  motion?: Motion;
  /** Bộ lọc riêng của clip, áp trước bộ lọc chung của dự án. */
  filter?: Filter;
  /** Chuyển cảnh sang clip kế tiếp. Clip cuối thì bỏ qua (dùng fadeOutMs của dự án nếu muốn). */
  transitionOut?: Transition;
  /** Nền riêng của clip khi clip không phủ kín khung (thu nhỏ, 'contain'). Mặc định theo canvas. */
  background?: CanvasBackground;
}

export interface VideoClip extends MainClipBase {
  type: 'video';
  /** Điểm bắt đầu trong file gốc, ms. Mặc định 0. */
  trimInMs?: number;
  /** Điểm kết thúc trong file gốc, ms (không gồm). Bắt buộc, lấy từ probe().durationMs nếu cắt hết. */
  trimOutMs: number;
  /** 0.25..4. Mặc định 1. Độ dài trên timeline = (trimOut − trimIn) / speed. */
  speed?: number;
  /** Giữ cao độ giọng khi đổi tốc độ. Mặc định true. */
  keepPitch?: boolean;
  /** 0..2 (1 = giữ nguyên, 0 = tắt tiếng). Mặc định 1. */
  volume?: number;
  audioFadeInMs?: number;
  audioFadeOutMs?: number;
  /** Phát ngược. Chưa hỗ trợ ở bản 1: xem capabilities().reverse. */
  reverse?: boolean;
}

export interface ImageClip extends MainClipBase {
  type: 'image';
  /** Thời lượng trên timeline, ms. */
  durationMs: number;
  /**
   * Cạnh dài tối đa khi giải mã ảnh (px), để đỡ tốn bộ nhớ. Mặc định: cạnh dài khung xuất × 1,5
   * (đủ nét khi phóng Ken Burns). Engine luôn xoay ảnh theo EXIF.
   */
  decodeMaxPx?: number;
}

export type MainClip = VideoClip | ImageClip;

// ---------------------------------------------------------------------------------------------
// Lớp chữ và sticker (nằm trên video, đặt theo thời gian dự án)

export type TextAnimationType =
  | 'none'
  | 'fade'
  | 'slide-up'
  | 'slide-down'
  | 'slide-left'
  | 'slide-right'
  | 'zoom'
  | 'pop'
  | 'typewriter'
  | 'bounce'
  | 'blink'
  | 'spin';

export interface OverlayAnimation {
  type: TextAnimationType;
  /** Mặc định 400. */
  durationMs?: number;
}

export interface TextStyle {
  /** URI file font .ttf/.otf. Bỏ trống thì dùng font hệ thống (sans-serif). */
  fontUri?: string;
  /** Cỡ chữ theo chiều cao khung (0.05 = 5% chiều cao). Mặc định 0.06. */
  size?: number;
  /** Mặc định '#FFFFFF'. */
  color?: string;
  bold?: boolean;
  italic?: boolean;
  /** Mặc định 'center'. */
  align?: 'left' | 'center' | 'right';
  /** Giãn chữ, em. Mặc định 0. */
  letterSpacing?: number;
  /** Giãn dòng, hệ số. Mặc định 1.15. */
  lineHeight?: number;
  /** Viền chữ. width tính theo cỡ chữ (0.08 = 8% cỡ chữ). */
  stroke?: { color: string; width: number };
  /** Bóng đổ. blur và offset tính theo cỡ chữ. */
  shadow?: { color: string; blur?: number; dx?: number; dy?: number };
  /** Hộp nền sau chữ. padding và radius tính theo cỡ chữ. */
  box?: { color: string; padding?: number; radius?: number };
  /** Bề rộng tối đa trước khi xuống dòng, theo bề rộng khung. Mặc định 0.9. */
  maxWidth?: number;
}

interface OverlayBase {
  id: string;
  /** Thời điểm xuất hiện trên timeline dự án, ms. */
  startMs: number;
  /** Thời điểm biến mất (không gồm), ms. */
  endMs: number;
  /** Tâm của lớp, tỉ lệ khung 0..1. Mặc định { x: 0.5, y: 0.5 }. */
  position?: { x: number; y: number };
  /** Mặc định 1. */
  scale?: number;
  /** Độ, theo chiều kim đồng hồ. Mặc định 0. */
  rotation?: number;
  /** 0..1. Mặc định 1. */
  opacity?: number;
  animationIn?: OverlayAnimation;
  animationOut?: OverlayAnimation;
  /** Lớp cao hơn vẽ sau. Mặc định theo thứ tự trong mảng. */
  z?: number;
}

export interface TextOverlay extends OverlayBase {
  type: 'text';
  /** Cho phép xuống dòng bằng '\n'. */
  text: string;
  style?: TextStyle;
}

export interface StickerOverlay extends OverlayBase {
  type: 'sticker';
  /** Ảnh PNG/WebP có nền trong suốt (sticker vector phải dựng ra ảnh trước). */
  uri: string;
  /** Bề rộng sticker theo bề rộng khung, khi scale = 1. Mặc định 0.3. */
  width?: number;
}

export type Overlay = TextOverlay | StickerOverlay;

// ---------------------------------------------------------------------------------------------
// Âm thanh (nhạc nền, thu âm, hiệu ứng âm thanh)

export interface AudioClip {
  id: string;
  uri: string;
  kind?: 'music' | 'voice' | 'sfx';
  /** Vị trí bắt đầu trên timeline dự án, ms. */
  startMs: number;
  /** Đoạn dùng trong file gốc. trimOutMs bắt buộc (lấy từ probe() nếu dùng hết). */
  trimInMs?: number;
  trimOutMs: number;
  /**
   * Độ dài trên timeline, ms. Mặc định: trimOut − trimIn, hoặc tới hết video nếu loop.
   * Ngắn hơn đoạn nguồn thì bị cắt; dài hơn mà không loop thì phần thừa im lặng.
   */
  durationMs?: number;
  /** 0..2. Mặc định 1. */
  volume?: number;
  fadeInMs?: number;
  fadeOutMs?: number;
  /** Lặp lại cho tới hết video. Mặc định false. */
  loop?: boolean;
}

// ---------------------------------------------------------------------------------------------
// Dự án

export interface Project {
  schemaVersion: typeof ENGINE_SCHEMA_VERSION;
  id: string;
  name?: string;
  canvas: Canvas;
  /** 24, 25, 30 hoặc 60. Mặc định 30. */
  fps?: number;
  /** Lớp video chính: các clip nối tiếp nhau, không có khoảng trống. */
  main: MainClip[];
  overlays?: Overlay[];
  audio?: AudioClip[];
  /** Bộ lọc chung cho cả video, áp sau bộ lọc của từng clip. */
  filter?: Filter;
  /** Mờ dần hình và tiếng ở đầu và cuối cả video, ms. */
  fadeInMs?: number;
  fadeOutMs?: number;
  /** Do phần A ghi, engine không đọc. */
  createdAt?: number;
  updatedAt?: number;
  /** Nguồn gốc dự án (template, ảnh…), engine không đọc. */
  meta?: Record<string, unknown>;
}
