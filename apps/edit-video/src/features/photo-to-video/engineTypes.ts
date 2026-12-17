// Bản sao tạm kiểu dự án video của phần B (src/engine/types.ts trên nhánh feat/edit-video-engine).
// Mọi file trong tính năng "video từ ảnh" chỉ nhập kiểu từ đây, nên khi kiểu thật của phần B có,
// chỉ cần đổi file này thành `export * from '../../engine/types'` và sửa chỗ lệch.
// Thời gian tính bằng mili giây (số nguyên). Toạ độ khung cắt chuẩn hoá theo ảnh gốc (0..1).

export type AspectRatio = '9:16' | '1:1' | '16:9' | '4:5';

/** Hình chữ nhật chuẩn hoá theo ảnh gốc. Có thể vượt 0..1 khi để nền mờ hai bên (chế độ vừa khung). */
export interface NormRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Easing = 'linear' | 'easeInOut' | 'easeOut';

/** Một mốc chuyển động máy: t từ 0 (đầu clip) đến 1 (cuối clip), rect là vùng ảnh hiện ra khung. */
export interface TransformKeyframe {
  t: number;
  rect: NormRect;
  easing?: Easing;
}

export interface ImageSource {
  uri: string;
  /** Kích thước ảnh sau khi đã xoay theo EXIF. */
  width: number;
  height: number;
  /** Cạnh dài tối đa cần giải mã; bộ máy giải mã thu nhỏ (inSampleSize) để tiết kiệm bộ nhớ. */
  decodeMaxPx: number;
}

export interface Transition {
  type: string;
  durationMs: number;
}

export interface ImageClip {
  id: string;
  kind: 'image';
  src: ImageSource;
  startMs: number;
  durationMs: number;
  /** Phần ngoài ảnh (khi rect vượt 0..1) được phủ bằng gì. */
  background: 'none' | 'blur' | 'color';
  backgroundColor?: string;
  transform: TransformKeyframe[];
  /** Chuyển cảnh từ clip trước sang clip này, nằm giữa điểm cắt, không làm dài video. */
  transitionIn?: Transition;
  filter?: { id: string; intensity: number };
}

export type TextPosition = 'top' | 'center' | 'bottom';

export interface TextClip {
  id: string;
  kind: 'text';
  text: string;
  startMs: number;
  durationMs: number;
  stylePreset: string;
  position: TextPosition;
  animIn?: string;
  animOut?: string;
}

export interface AudioClip {
  id: string;
  kind: 'audio';
  src: { uri?: string; assetId?: string };
  startMs: number;
  durationMs: number;
  /** Vị trí bắt đầu trong file nhạc. */
  sourceStartMs: number;
  volume: number;
  fadeInMs: number;
  fadeOutMs: number;
  loop: boolean;
}

export interface Project {
  version: 1;
  id: string;
  name: string;
  aspect: AspectRatio;
  width: number;
  height: number;
  fps: number;
  durationMs: number;
  video: ImageClip[];
  text: TextClip[];
  audio: AudioClip[];
  meta?: Record<string, string | number | boolean>;
}
