/**
 * Kiểu dữ liệu dùng chung của công cụ AI trên máy (module native `modules/ai-vision`, ML Kit qua Google Play services).
 * Toạ độ khuôn mặt tính bằng điểm ảnh của ảnh đã xoay theo EXIF và thu nhỏ (cạnh dài ≤ 2048), kèm cỡ ảnh đó.
 */

/** Bộ nhận diện của Google: tìm mặt và tách người khỏi nền. Tải một lần qua Google Play services. */
export type AiModel = 'face' | 'segment';

export type ModelState = 'ready' | 'missing' | 'unknown';

export type ModelStatus = Record<AiModel, ModelState>;

/** Các đường viền ML Kit trả về (CONTOUR_MODE_ALL). Mỗi mảng phẳng x0,y0,x1,y1,… */
export type ContourName =
  | 'face'
  | 'leftEyebrowTop'
  | 'leftEyebrowBottom'
  | 'rightEyebrowTop'
  | 'rightEyebrowBottom'
  | 'leftEye'
  | 'rightEye'
  | 'upperLipTop'
  | 'upperLipBottom'
  | 'lowerLipTop'
  | 'lowerLipBottom'
  | 'noseBridge'
  | 'noseBottom';

export interface DetectedFace {
  /** [trái, trên, rộng, cao] theo điểm ảnh. */
  box: [number, number, number, number];
  /** Quay trái phải (độ). */
  yaw: number;
  /** Nghiêng đầu trong mặt phẳng ảnh (độ). */
  roll: number;
  /** Ngẩng, cúi (độ). */
  pitch: number;
  contours: Partial<Record<ContourName, number[]>>;
}

export interface FaceDetection {
  width: number;
  height: number;
  /** Xếp từ trái sang phải theo cạnh trái của khung mặt. */
  faces: DetectedFace[];
}

export interface ImageResult {
  uri: string;
  width: number;
  height: number;
}

export interface CutFaceResult extends ImageResult {
  /** Khung viền mặt (đã gồm trán) trong ảnh PNG, điểm ảnh. */
  oval: { x: number; y: number; w: number; h: number };
  /** Độ nghiêng của mặt trong ảnh gốc (độ), để dựng lại cho thẳng. */
  roll: number;
  /** Màu da trung bình '#RRGGBB' để tô cổ, tay trong khung hoá thân. */
  skin: string;
}

export type BackgroundMode = 'transparent' | 'color' | 'blur' | 'image';

export interface RemoveBackgroundOptions {
  mode: BackgroundMode;
  /** Với mode 'color'. Mặc định '#FFFFFF'. */
  color?: string;
  /** Với mode 'image': ảnh nền mới (phủ kín, cắt bớt). */
  backgroundUri?: string;
  /** Tạo thêm ảnh nền đã lấp chỗ người (cho ảnh động 3D). */
  plate?: boolean;
}

export interface RemoveBackgroundResult extends ImageResult {
  /** PNG nền trong suốt, cùng cỡ ảnh gốc (để chồng khớp lên ảnh gốc). */
  cutout: string;
  /** PNG nền trong suốt, cắt sát người (để làm nhãn dán). */
  subject: ImageResult;
  /** JPEG nền đã lấp chỗ người bằng màu xung quanh (chỉ khi plate = true). */
  plate?: string;
  /** Khung người trong ảnh, tỉ lệ 0..1. */
  bounds: { x: number; y: number; w: number; h: number };
}

export type CartoonStyle = 'toon' | 'sketch' | 'comic';

// ---------------------------------------------------------------------------------------------
// Khung hoá thân (mẫu vẽ sẵn, mặt người dùng đặt vào ô mặt)

/** Màu: '#RRGGBB', '#AARRGGBB', 'skin' (màu da lấy từ mặt), hoặc dải màu. */
export type SceneFill =
  | string
  | { type: 'linear'; x0: number; y0: number; x1: number; y1: number; colors: string[]; stops?: number[] }
  | { type: 'radial'; cx: number; cy: number; r: number; colors: string[]; stops?: number[] };

export interface SceneShape {
  /** Đường vẽ SVG chỉ dùng lệnh tuyệt đối M, L, C, Q, Z (bộ đọc native tối giản). */
  d: string;
  fill?: SceneFill;
  stroke?: string;
  strokeWidth?: number;
  /** 0..1. Mặc định 1. */
  opacity?: number;
  /** Tô kiểu chẵn lẻ: hình trong khoét lỗ hình ngoài (vành mũ bảo hiểm có chỗ hở mặt). */
  evenOdd?: boolean;
}

/** Ô mặt trên khung 1080×1920: tâm, cỡ viền mặt (gồm trán), góc xoay. */
export interface FaceSlot {
  cx: number;
  cy: number;
  w: number;
  h: number;
  rotation: number;
}

export interface CostumeScene {
  id: string;
  name: string;
  /** Nhóm để lọc: nghề, lễ hội, cổ tích, thể thao, phiêu lưu. */
  group: 'job' | 'holiday' | 'fairy' | 'sport' | 'adventure';
  /** Màu chủ đạo, dùng cho chữ tiêu đề và ô xem trước. */
  accent: string;
  /** Tiêu đề gợi ý cho video. */
  title: string;
  background: SceneFill;
  /** Vẽ trước mặt (thân, áo, cảnh nền). */
  back: SceneShape[];
  face: FaceSlot;
  /** Vẽ sau mặt (mũ, tóc, mũ bảo hiểm, khung) nên đè lên mặt. */
  front: SceneShape[];
}

export const SCENE_WIDTH = 1080;
export const SCENE_HEIGHT = 1920;

// ---------------------------------------------------------------------------------------------
// Siêu dữ liệu AI trong project.meta (engine không đọc)

export type AiKind = 'face-swap' | 'costume' | 'remove-bg' | 'cartoon' | 'photo-3d' | 'style' | 'enhance';

/** Công cụ không cần nhãn "Tạo bằng AI" (không đổi mặt, không tạo hình mới; xem ROUND3.md). */
export const AI_KINDS_WITHOUT_LABEL: readonly AiKind[] = ['enhance'];

export interface AiMeta {
  /** Dự án có nội dung do AI tạo, có nhãn "Tạo bằng AI". */
  aiLabel?: boolean;
  /** Nhãn AI không gỡ được (thay mặt). Trình sửa phải giữ lớp chữ nhãn. */
  aiLocked?: boolean;
  aiKind?: AiKind;
  /** id lớp chữ nhãn AI. */
  aiLabelId?: string;
}
