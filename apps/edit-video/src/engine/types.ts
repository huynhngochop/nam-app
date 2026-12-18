/**
 * Hợp đồng dữ liệu của bộ máy video (phần B). Các phần khác (A giao diện, C template, D video từ ảnh)
 * viết code theo file này. Đổi gì thì ghi vào CONTRACT.md cùng thư mục và tăng ENGINE_SCHEMA_VERSION
 * nếu thay đổi làm hỏng dự án cũ.
 *
 * Quy ước chung:
 * - Thời gian luôn tính bằng mili giây (số nguyên). Native tự đổi sang micro giây.
 * - Toạ độ trên khung hình là tỉ lệ 0..1 tính từ góc trên bên trái của khung (canvas), không phải pixel,
 *   để cùng một dự án xuất được 720p hay 1080p mà không đổi dữ liệu.
 * - Màu là chuỗi '#RRGGBB' hoặc '#AARRGGBB'.
 * - Đường dẫn file là URI ('file://…', 'content://…'). Tài sản đóng trong app (font, LUT, sticker) do
 *   phần sở hữu tài sản copy ra file trước (expo-asset) rồi đưa URI file vào đây.
 * - Mọi trường không bắt buộc đều có giá trị mặc định ở `timeline.ts` (normalizeProject), để dự án JSON
 *   gọn và dự án cũ vẫn mở được khi thêm trường mới.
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
// Hiệu ứng hình (shader, không tốn dung lượng) và hoạt ảnh vào/ra của clip. Thêm 12/2026 (đợt 2).

/** Mã hiệu ứng hình, tên tiếng Việt và nhóm ở VIDEO_EFFECTS (catalog.ts). Engine vẽ trong cùng lượt GPU của clip. */
export type VideoEffectType =
  | 'shake'
  | 'zoom-pulse'
  | 'heartbeat'
  | 'rgb-split'
  | 'glitch'
  | 'vhs'
  | 'grain'
  | 'old-film'
  | 'blur'
  | 'soft-glow'
  | 'mirror'
  | 'mirror-4'
  | 'pixelate'
  | 'posterize'
  | 'toon'
  | 'sketch'
  | 'neon'
  | 'invert'
  | 'strobe'
  | 'bw-flash'
  | 'light-leak'
  | 'rainbow';

export interface VideoEffect {
  type: VideoEffectType;
  /** Độ mạnh 0..1. Mặc định 0.6. */
  intensity?: number;
  /** Tốc độ nhịp của hiệu ứng có chuyển động (rung, nhấp nháy), 0.25..4. Mặc định 1. */
  speed?: number;
}

/**
 * Hiệu ứng nằm trên "rãnh hiệu ứng" của dự án: áp cho cả khung hình trong một khoảng thời gian, như lớp hiệu ứng
 * của các app dựng phim. Engine vẽ ở lượt dùng chung (sau bộ lọc chung). Tối đa 3 hiệu ứng cùng lúc, thừa thì bỏ.
 */
export interface TimedEffect extends VideoEffect {
  id: string;
  /** Thời điểm trên timeline dự án, ms. */
  startMs: number;
  /** Không gồm, ms. */
  endMs: number;
}

/** Hoạt ảnh vào/ra của clip trên lớp chính, tên ở CLIP_ANIMATIONS (catalog.ts). */
export type ClipAnimationType =
  | 'none'
  | 'fade'
  | 'zoom-in'
  | 'zoom-out'
  | 'slide-left'
  | 'slide-right'
  | 'slide-up'
  | 'slide-down'
  | 'spin'
  | 'shake'
  | 'bounce'
  | 'blur-in';

export interface ClipAnimation {
  type: ClipAnimationType;
  /** Mặc định 500. Bị giới hạn bởi nửa độ dài clip. */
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
  /** Lật ngang / lật dọc (áp trước transform). Mặc định false. */
  flipH?: boolean;
  flipV?: boolean;
  /** Hiệu ứng hình riêng của clip, áp theo thứ tự, tối đa 3. */
  effects?: VideoEffect[];
  /** Hoạt ảnh lúc clip bắt đầu / kết thúc. Chạy cùng chuyển cảnh nếu có. */
  animationIn?: ClipAnimation;
  animationOut?: ClipAnimation;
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
  /**
   * Chuyển động của lớp theo keyframe. atMs tính từ startMs của lớp. x, y cộng vào position (tỉ lệ khung), scale nhân
   * với scale, rotation cộng với rotation. Dùng cho ảnh 3D (lớp người chạy ngược nền) và chữ/sticker di chuyển.
   */
  motion?: Motion;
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
  /** Rãnh hiệu ứng: hiệu ứng hình cho cả khung trong một khoảng thời gian. */
  effects?: TimedEffect[];
  /** Mờ dần hình và tiếng ở đầu và cuối cả video, ms. */
  fadeInMs?: number;
  fadeOutMs?: number;
  /** Do phần A ghi, engine không đọc. */
  createdAt?: number;
  updatedAt?: number;
  /** Nguồn gốc dự án (template, ảnh…), engine không đọc. */
  meta?: Record<string, unknown>;
}

// ---------------------------------------------------------------------------------------------
// API engine: kiểu dữ liệu vào ra

export interface ProbeResult {
  kind: 'video' | 'image' | 'audio';
  /** Kích thước sau khi đã xoay theo metadata (đúng chiều người xem thấy). */
  width: number;
  height: number;
  /** 0 với ảnh. */
  durationMs: number;
  hasAudio: boolean;
  /** Có thể là 0 nếu file không ghi. */
  fps: number;
  rotation: number;
  mimeType?: string;
}

export interface ThumbnailRequest {
  uri: string;
  /** Các thời điểm trong file gốc, ms. Ảnh tĩnh thì bỏ qua. */
  timesMs: number[];
  /** Chiều cao ảnh nhỏ, px. Mặc định 120. */
  height?: number;
}

export interface Thumbnail {
  timeMs: number;
  /** URI file JPEG trong bộ nhớ đệm của app. */
  uri: string;
  width: number;
  height: number;
}

export interface WaveformRequest {
  uri: string;
  trimInMs?: number;
  trimOutMs?: number;
  /** Số cột muốn lấy. Mặc định 200, tối đa 4000. */
  buckets?: number;
}

/** Biên độ đỉnh mỗi cột, 0..1. */
export type Waveform = number[];

export type ExportResolution = '480p' | '720p' | '1080p' | '1440p' | '2160p';

export interface ExportOptions {
  /** Cạnh ngắn của video. Mặc định '1080p'. */
  resolution?: ExportResolution;
  /** Mặc định theo project.fps. */
  fps?: number;
  /** bit/giây. Bỏ trống thì engine tự chọn theo độ phân giải và fps. */
  videoBitrate?: number;
  /** 'h264' (mặc định, chạy mọi máy) hoặc 'hevc' (nhỏ hơn, máy mới). */
  codec?: 'h264' | 'hevc';
  /** Đường dẫn file .mp4 đầu ra. Bỏ trống thì engine ghi vào bộ nhớ đệm và trả về đường dẫn. */
  outputPath?: string;
}

export interface ExportProgress {
  jobId: string;
  /** 0..100. -1 nếu chưa biết. */
  percent: number;
}

export interface ExportResult {
  jobId: string;
  /** URI 'file://…' của video. Màn xuất chép vào thư viện ảnh bằng saveToGallery (MediaStore, không cần quyền đọc thư viện). */
  uri: string;
  durationMs: number;
  sizeBytes: number;
  width: number;
  height: number;
}

export type PlaybackState = 'idle' | 'buffering' | 'ready' | 'ended';

export interface PlaybackStatus {
  state: PlaybackState;
  isPlaying: boolean;
  positionMs: number;
  durationMs: number;
}

export interface EngineError {
  /** Mã lỗi ổn định để giao diện dịch ra lời: xem ENGINE_ERROR_CODES. */
  code: EngineErrorCode;
  message: string;
  jobId?: string;
}

export type EngineErrorCode =
  | 'UNAVAILABLE'
  | 'INVALID_PROJECT'
  | 'FILE_NOT_FOUND'
  | 'UNSUPPORTED_FORMAT'
  | 'DECODER_ERROR'
  | 'ENCODER_ERROR'
  | 'OUT_OF_MEMORY'
  | 'NO_SPACE'
  | 'CANCELLED'
  | 'BUSY'
  | 'UNKNOWN';

/** Những gì bản engine đang chạy làm được, để giao diện ẩn nút chưa hỗ trợ. */
export interface EngineCapabilities {
  platform: 'android' | 'ios' | 'none';
  engineVersion: string;
  schemaVersion: number;
  maxExportResolution: ExportResolution;
  hevc: boolean;
  reverse: boolean;
  /** Chuyển cảnh chồng hình (cross-dissolve) thật. Bản 1: false. */
  overlappingTransitions: boolean;
  transitions: TransitionType[];
  textAnimations: TextAnimationType[];
  /** Máy yếu: giao diện nên đề xuất 720p và tắt bớt hiệu ứng nặng khi xem trước. */
  lowEndDevice: boolean;
  /** Đợt 2 (bản engine 0.2): hiệu ứng hình, hoạt ảnh clip, lật, chuyển động lớp chữ/sticker. Bản cũ: [] / false. */
  effects?: VideoEffectType[];
  clipAnimations?: ClipAnimationType[];
  overlayMotion?: boolean;
}
