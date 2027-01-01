import type {
  BlendMode,
  ClipAnimationType,
  ColorAdjust,
  MaskShape,
  OverlayLoopType,
  TextAnimationType,
  TransitionType,
  VideoEffectType,
} from './types';

/**
 * Danh mục hiệu ứng engine vẽ được. Phần C (template) và A (giao diện) chỉ dùng mã có ở đây.
 * Thêm mã mới: thêm vào kiểu trong types.ts, vào danh sách này, rồi vào native (VideoEffects.kt).
 */

export interface CatalogItem<T extends string> {
  id: T;
  /** Tên hiện cho người dùng. */
  name: string;
}

export const TRANSITIONS: readonly CatalogItem<TransitionType>[] = [
  { id: 'none', name: 'Không' },
  { id: 'fade', name: 'Mờ dần' },
  { id: 'fade-black', name: 'Qua màn đen' },
  { id: 'fade-white', name: 'Qua màn trắng' },
  { id: 'flash', name: 'Loé sáng' },
  { id: 'zoom-in', name: 'Phóng vào' },
  { id: 'zoom-out', name: 'Thu ra' },
  { id: 'slide-left', name: 'Trượt trái' },
  { id: 'slide-right', name: 'Trượt phải' },
  { id: 'slide-up', name: 'Trượt lên' },
  { id: 'slide-down', name: 'Trượt xuống' },
  { id: 'wipe-left', name: 'Lau trái' },
  { id: 'wipe-right', name: 'Lau phải' },
  { id: 'wipe-up', name: 'Lau lên' },
  { id: 'wipe-down', name: 'Lau xuống' },
  { id: 'circle-open', name: 'Mở tròn' },
  { id: 'blur', name: 'Nhoè' },
  { id: 'spin', name: 'Xoay' },
  { id: 'pixelate', name: 'Ô vuông' },
  { id: 'glitch', name: 'Nhiễu sóng' },
  { id: 'dissolve', name: 'Hoà tan' },
  { id: 'whip', name: 'Lướt nhanh' },
  { id: 'zoom-fade', name: 'Phóng mờ' },
  { id: 'x-dissolve', name: 'Hoà tan chồng' },
  { id: 'x-slide-left', name: 'Đè trượt trái' },
  { id: 'x-slide-right', name: 'Đè trượt phải' },
  { id: 'x-slide-up', name: 'Đè trượt lên' },
  { id: 'x-slide-down', name: 'Đè trượt xuống' },
  { id: 'x-zoom', name: 'Đè phóng mờ' },
  { id: 'x-spin', name: 'Đè xoay mờ' },
];

/** Vị trí chữ hay dùng (tâm lớp chữ, tỉ lệ khung). */
export const TEXT_POSITIONS = {
  top: { x: 0.5, y: 0.15 },
  center: { x: 0.5, y: 0.5 },
  bottom: { x: 0.5, y: 0.82 },
} as const;

export const TEXT_ANIMATIONS: readonly CatalogItem<TextAnimationType>[] = [
  { id: 'none', name: 'Không' },
  { id: 'fade', name: 'Hiện dần' },
  { id: 'slide-up', name: 'Trượt lên' },
  { id: 'slide-down', name: 'Trượt xuống' },
  { id: 'slide-left', name: 'Trượt sang trái' },
  { id: 'slide-right', name: 'Trượt sang phải' },
  { id: 'zoom', name: 'Phóng to' },
  { id: 'pop', name: 'Bật ra' },
  { id: 'typewriter', name: 'Đánh máy' },
  { id: 'bounce', name: 'Nảy' },
  { id: 'blink', name: 'Nhấp nháy' },
  { id: 'spin', name: 'Xoay vào' },
];

export interface FilterPreset {
  id: string;
  name: string;
  adjust: ColorAdjust;
}

/**
 * Bộ lọc có sẵn. Tất cả là tham số màu (không cần file ảnh), nên gần như không tốn dung lượng.
 * LUT dạng ảnh (nếu sau này cần) đặt qua Filter.lut.
 */
export const FILTER_PRESETS: readonly FilterPreset[] = [
  { id: 'original', name: 'Gốc', adjust: {} },
  { id: 'vivid', name: 'Rực rỡ', adjust: { saturation: 0.35, contrast: 0.12 } },
  { id: 'warm', name: 'Ấm áp', adjust: { temperature: 0.35, saturation: 0.08 } },
  { id: 'cool', name: 'Mát lạnh', adjust: { temperature: -0.35, saturation: 0.05 } },
  { id: 'sunset', name: 'Hoàng hôn', adjust: { temperature: 0.5, tint: 0.15, contrast: 0.1, saturation: 0.15 } },
  { id: 'fresh', name: 'Tươi mát', adjust: { brightness: 0.06, saturation: 0.2, temperature: -0.1, tint: -0.08 } },
  { id: 'film', name: 'Phim cũ', adjust: { contrast: -0.12, saturation: -0.25, temperature: 0.2, vignette: 0.35 } },
  { id: 'fade', name: 'Phai màu', adjust: { contrast: -0.25, brightness: 0.06, saturation: -0.2 } },
  { id: 'mono', name: 'Đen trắng', adjust: { saturation: -1, contrast: 0.1 } },
  { id: 'noir', name: 'Noir', adjust: { saturation: -1, contrast: 0.4, vignette: 0.5 } },
  { id: 'sepia', name: 'Nâu cổ', adjust: { saturation: -0.75, temperature: 0.55, contrast: 0.05 } },
  { id: 'dramatic', name: 'Kịch tính', adjust: { contrast: 0.4, saturation: -0.1, vignette: 0.45 } },
  { id: 'bright', name: 'Sáng trong', adjust: { brightness: 0.15, contrast: -0.05, saturation: 0.05 } },
  { id: 'moody', name: 'Trầm', adjust: { brightness: -0.1, contrast: 0.15, saturation: -0.3, temperature: -0.15 } },
  { id: 'pastel', name: 'Pastel', adjust: { brightness: 0.1, contrast: -0.3, saturation: -0.1, tint: 0.1 } },
  { id: 'teal-orange', name: 'Xanh cam', adjust: { contrast: 0.15, saturation: 0.15, temperature: 0.2, tint: -0.1 } },
  { id: 'food', name: 'Món ngon', adjust: { saturation: 0.25, temperature: 0.2, brightness: 0.05 } },
  { id: 'nature', name: 'Thiên nhiên', adjust: { saturation: 0.3, tint: -0.15, contrast: 0.08 } },
  { id: 'portrait', name: 'Chân dung', adjust: { brightness: 0.05, contrast: -0.05, temperature: 0.12, tint: 0.05 } },
  { id: 'night', name: 'Đêm', adjust: { brightness: -0.12, temperature: -0.4, saturation: -0.15, vignette: 0.4 } },
  {
    id: 'retro',
    name: 'Retro',
    adjust: { contrast: 0.1, saturation: -0.15, temperature: 0.3, tint: 0.12, vignette: 0.3 },
  },
  { id: 'cyber', name: 'Neon', adjust: { contrast: 0.25, saturation: 0.4, tint: 0.35, temperature: -0.25 } },
  { id: 'golden', name: 'Nắng vàng', adjust: { temperature: 0.45, brightness: 0.08, saturation: 0.1 } },
  { id: 'matte', name: 'Lì', adjust: { contrast: -0.35, saturation: -0.05 } },
];

export const DEFAULT_TRANSITION_MS = 500;
export const DEFAULT_ANIMATION_MS = 400;
export const MIN_CLIP_MS = 100;
export const MIN_SPEED = 0.25;
export const MAX_SPEED = 4;

export function findFilterPreset(id: string | undefined): FilterPreset | undefined {
  if (!id) return undefined;
  return FILTER_PRESETS.find((p) => p.id === id);
}

/** Nhóm hiển thị của hiệu ứng hình. */
export type EffectGroup =
  'beauty' | 'basic' | 'party' | 'lens' | 'light' | 'nature' | 'beat' | 'retro' | 'art' | 'split';

export const EFFECT_GROUPS: readonly CatalogItem<EffectGroup>[] = [
  { id: 'beauty', name: 'Làm đẹp' },
  { id: 'light', name: 'Ánh sáng' },
  { id: 'party', name: 'Tiệc tùng' },
  { id: 'nature', name: 'Thiên nhiên' },
  { id: 'lens', name: 'Ống kính' },
  { id: 'basic', name: 'Cơ bản' },
  { id: 'beat', name: 'Theo nhịp' },
  { id: 'retro', name: 'Hoài cổ' },
  { id: 'art', name: 'Nghệ thuật' },
  { id: 'split', name: 'Chia khung' },
];

export interface EffectItem extends CatalogItem<VideoEffectType> {
  group: EffectGroup;
  /** Hiệu ứng nặng (nhiều lần lấy mẫu): máy yếu xem trước ở độ mạnh thấp. */
  heavy?: boolean;
}

/** Hiệu ứng hình engine vẽ được (đợt 2, thêm 35 mã ở đợt 6). Mỗi mã có shader trong ClipEffect.kt. */
export const VIDEO_EFFECTS: readonly EffectItem[] = [
  { id: 'skin-smooth', name: 'Mịn da', group: 'beauty', heavy: true },
  { id: 'skin-glow', name: 'Da hồng hào', group: 'beauty' },
  { id: 'hd', name: 'Nét HD', group: 'beauty', heavy: true },
  { id: 'dreamy', name: 'Mơ màng', group: 'beauty', heavy: true },
  { id: 'blur', name: 'Làm mờ', group: 'basic', heavy: true },
  { id: 'mirror', name: 'Gương', group: 'basic' },
  { id: 'mirror-4', name: 'Bốn ô', group: 'basic' },
  { id: 'invert', name: 'Âm bản', group: 'basic' },
  { id: 'pixelate', name: 'Ô vuông', group: 'basic' },
  { id: 'shake', name: 'Rung', group: 'beat' },
  { id: 'zoom-pulse', name: 'Nhịp phóng', group: 'beat' },
  { id: 'heartbeat', name: 'Nhịp tim', group: 'beat' },
  { id: 'strobe', name: 'Nhấp nháy', group: 'beat' },
  { id: 'bw-flash', name: 'Chớp trắng đen', group: 'beat' },
  { id: 'rgb-split', name: 'Tách màu', group: 'retro' },
  { id: 'glitch', name: 'Nhiễu sóng', group: 'retro' },
  { id: 'vhs', name: 'Băng VHS', group: 'retro' },
  { id: 'grain', name: 'Hạt phim', group: 'retro' },
  { id: 'old-film', name: 'Phim xưa', group: 'retro' },
  { id: 'toon', name: 'Hoạt hình', group: 'art' },
  { id: 'sketch', name: 'Phác hoạ', group: 'art', heavy: true },
  { id: 'neon', name: 'Viền neon', group: 'art', heavy: true },
  { id: 'posterize', name: 'Tranh khối', group: 'art' },
  { id: 'soft-glow', name: 'Toả sáng', group: 'light', heavy: true },
  { id: 'light-leak', name: 'Lọt sáng', group: 'light' },
  { id: 'rainbow', name: 'Cầu vồng', group: 'light' },
  { id: 'sunshine', name: 'Nắng chiếu', group: 'light' },
  { id: 'sun-flare', name: 'Lóe nắng', group: 'light' },
  { id: 'sparkle', name: 'Lấp lánh', group: 'light' },
  { id: 'bokeh', name: 'Đốm sáng', group: 'light' },
  { id: 'snow', name: 'Tuyết rơi', group: 'nature' },
  { id: 'rain', name: 'Mưa', group: 'nature' },
  { id: 'petals', name: 'Cánh hoa', group: 'nature' },
  { id: 'confetti', name: 'Pháo giấy', group: 'party' },
  { id: 'hearts', name: 'Tim bay', group: 'party' },
  { id: 'disco', name: 'Đèn sân khấu', group: 'party' },
  { id: 'bubbles', name: 'Bong bóng', group: 'party' },
  { id: 'zoom-blur', name: 'Nhoè phóng', group: 'lens', heavy: true },
  { id: 'fisheye', name: 'Mắt cá', group: 'lens' },
  { id: 'swirl', name: 'Xoáy', group: 'lens' },
  { id: 'wave', name: 'Gợn sóng', group: 'lens' },
  { id: 'kaleidoscope', name: 'Vạn hoa', group: 'lens' },
  { id: 'tilt-shift', name: 'Thu nhỏ cảnh', group: 'lens', heavy: true },
  { id: 'vignette', name: 'Tối góc', group: 'basic' },
  { id: 'cinema-bars', name: 'Khung điện ảnh', group: 'basic' },
  { id: 'halftone', name: 'Chấm truyện tranh', group: 'art' },
  { id: 'duotone', name: 'Hai tông', group: 'art' },
  { id: 'color-pop', name: 'Giữ màu đỏ', group: 'art' },
  { id: 'thermal', name: 'Ảnh nhiệt', group: 'art' },
  { id: 'night-vision', name: 'Nhìn đêm', group: 'retro' },
  { id: 'split-2', name: 'Chia đôi', group: 'split' },
  { id: 'split-3', name: 'Chia ba', group: 'split' },
  { id: 'split-9', name: 'Chín ô', group: 'split' },
  { id: 'blur-edge', name: 'Mờ viền', group: 'lens', heavy: true },
  { id: 'open-bars', name: 'Mở màn', group: 'basic' },
  { id: 'film-burn', name: 'Cháy phim', group: 'retro' },
  { id: 'crt', name: 'Màn hình cũ', group: 'retro' },
];

export const DEFAULT_EFFECT_INTENSITY = 0.6;
export const MAX_EFFECTS_PER_CLIP = 3;

export const CLIP_ANIMATIONS: readonly CatalogItem<ClipAnimationType>[] = [
  { id: 'none', name: 'Không' },
  { id: 'fade', name: 'Mờ dần' },
  { id: 'zoom-in', name: 'Phóng vào' },
  { id: 'zoom-out', name: 'Thu ra' },
  { id: 'slide-left', name: 'Trượt trái' },
  { id: 'slide-right', name: 'Trượt phải' },
  { id: 'slide-up', name: 'Trượt lên' },
  { id: 'slide-down', name: 'Trượt xuống' },
  { id: 'spin', name: 'Xoay' },
  { id: 'shake', name: 'Rung' },
  { id: 'bounce', name: 'Nảy' },
  { id: 'blur-in', name: 'Rõ dần' },
];

export const DEFAULT_CLIP_ANIMATION_MS = 500;

// ---------------------------------------------------------------------------------------------
// Đợt 3: hoà trộn, mặt nạ, chuyển động lặp. Thứ tự ở đây là mã số trong shader (Layers.kt), đừng đổi chỗ.

export const BLEND_MODES: readonly CatalogItem<BlendMode>[] = [
  { id: 'normal', name: 'Thường' },
  { id: 'multiply', name: 'Nhân' },
  { id: 'screen', name: 'Sáng lọc' },
  { id: 'overlay', name: 'Phủ' },
  { id: 'darken', name: 'Tối hơn' },
  { id: 'lighten', name: 'Sáng hơn' },
  { id: 'add', name: 'Cộng sáng' },
  { id: 'difference', name: 'Hiệu' },
  { id: 'soft-light', name: 'Ánh sáng dịu' },
  { id: 'color-dodge', name: 'Làm sáng màu' },
];

export const MASK_SHAPES: readonly CatalogItem<MaskShape>[] = [
  { id: 'linear', name: 'Đường thẳng' },
  { id: 'mirror', name: 'Dải gương' },
  { id: 'circle', name: 'Tròn' },
  { id: 'rect', name: 'Chữ nhật' },
  { id: 'heart', name: 'Trái tim' },
  { id: 'star', name: 'Ngôi sao' },
];

export const OVERLAY_LOOPS: readonly CatalogItem<OverlayLoopType>[] = [
  { id: 'bounce', name: 'Nảy' },
  { id: 'pulse', name: 'Phập phồng' },
  { id: 'spin', name: 'Xoay tròn' },
  { id: 'wiggle', name: 'Lắc lư' },
  { id: 'float', name: 'Bồng bềnh' },
  { id: 'swing', name: 'Đung đưa' },
  { id: 'heartbeat', name: 'Nhịp tim' },
  { id: 'blink', name: 'Nhấp nháy' },
];

/** Mặc định đợt 3 (xem chú thích trong types.ts). */
export const DEFAULT_CHROMA_COLOR = '#00FF00';
export const DEFAULT_CHROMA_SIMILARITY = 0.4;
export const DEFAULT_CHROMA_SMOOTHNESS = 0.1;
export const DEFAULT_CHROMA_SPILL = 0.3;
export const DEFAULT_CUTOUT_FEATHER = 0.3;
export const DEFAULT_MASK_FEATHER = 0.1;
export const DEFAULT_ACTIVE_COLOR = '#FFE14D';
export const DEFAULT_ACTIVE_SCALE = 1.1;
export const MAX_ACTIVE_SCALE = 1.5;
export const DEFAULT_LOOP_AMOUNT = 0.5;
export const DEFAULT_VIDEO_OVERLAY_WIDTH = 0.5;
/** Số rãnh lớp video (mỗi rãnh một bộ giải mã chạy song song với lớp chính). Lớp không chồng giờ dùng chung rãnh. */
export const MAX_VIDEO_TRACKS = 3;
/** Số lớp vẽ cùng lúc trong lượt ghép (lớp video + nhãn dán có hoà trộn/mặt nạ). Thừa thì bỏ lớp thấp nhất. */
export const MAX_LAYER_SLOTS = 4;
