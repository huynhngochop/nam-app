/**
 * Cầu nối tới module native hair-vision (modules/hair-vision). Thiếu module (web, Expo Go) thì `visionReady` = false
 * và màn hình báo cần bản cài đặt; mọi phần còn lại của app (gợi ý theo dáng mặt tự chọn) vẫn chạy.
 */
import { requireOptionalNativeModule } from 'expo-modules-core';

export type FaceRaw = {
  box: [number, number, number, number];
  yaw: number;
  roll: number;
  pitch: number;
  contour: number[];
  leftEye: [number, number] | null;
  rightEye: [number, number] | null;
  nose: [number, number] | null;
  leftCheek: [number, number] | null;
  rightCheek: [number, number] | null;
};

export type AnalyzeRaw = {
  photo: string;
  mask: string;
  width: number;
  height: number;
  faces: number;
  face: FaceRaw | null;
  skin: number[];
  hair: { lum: number | null; rgb: [number, number, number] | null; area: number };
  hairlineY: number | null;
  imageMean: [number, number, number];
};

/** Ảnh tóc (mặt trước dựng từ mẫu 3D) uốn theo lưới (cols+1)×(rows+1) đỉnh, tọa độ theo `space`. */
export type LookLayer = {
  kind: 'mesh';
  src: string;
  cols: number;
  rows: number;
  verts: number[];
  /** Nhân R, G, B để hợp ánh sáng ảnh. */
  gains: [number, number, number];
  /** Độ sáng tóc mẫu 0..1 (đổi màu). */
  hairLum: number;
  order: 'front';
};

export type RenderOptions = {
  photo: string;
  mask: string | null;
  maxSide?: number;
  /** Cỡ ảnh lúc phân tích: ma trận và viền mặt tính theo cỡ này. */
  space: { w: number; h: number };
  color: { hex: string; strength: number; hairLum: number } | null;
  /** Màu tóc thật của người trong ảnh: tóc mới mang màu này khi chưa chọn màu. */
  fallbackHex?: string;
  layers: LookLayer[];
  /** Khung mặt [x0, y0, x1, y1] theo `space`, để đo hướng sáng trên hai má. */
  faceBox: number[] | null;
  /** Viền mặt [x0, y0, x1, y1, …] theo `space`: khi xoá tóc gốc, trán lấp bằng màu da, ngoài đầu chỉ bằng màu nền. */
  faceOval?: number[] | null;
  /** Xoá tóc gốc (lấp bằng màu da, nền xung quanh) trước khi đặt tóc mới. */
  hideHair?: boolean;
  watermark: boolean;
  out?: string;
};

type Native = {
  analyzePhoto(uri: string, maxSide: number): Promise<AnalyzeRaw>;
  renderLook(opts: RenderOptions): Promise<{ uri: string; width: number; height: number }>;
  cropForAi(
    uri: string,
    box: number[] | null,
    tall: boolean,
  ): Promise<{ uri: string; left: number; top: number; size: number; width?: number; height?: number }>;
  /** ML Kit trên ảnh đầu mẫu (assets/template_head.jpg); null nếu không thấy mặt. */
  templateFace?(): Promise<(FaceRaw & { width: number; height: number }) | null>;
};

const native = requireOptionalNativeModule<Native>('HairVision');

export const visionReady = native != null;

export class VisionUnavailable extends Error {
  constructor() {
    super('Tính năng này cần bản app cài từ APK (không chạy trên web hay Expo Go).');
  }
}

function need(): Native {
  if (!native) throw new VisionUnavailable();
  return native;
}

export const analyzePhoto = (uri: string, maxSide = 1280) => need().analyzePhoto(uri, maxSide);
// Dựng ảnh lần lượt từng cái: đổi kiểu liên tục không làm nhiều ảnh lớn nằm trong bộ nhớ cùng lúc (máy yếu dễ văng).
let renderQueue: Promise<unknown> = Promise.resolve();
// `stale`: ảnh xem trước đã bị lựa chọn mới hơn thay thì bỏ, khỏi dựng.
export function renderLook(opts: RenderOptions, stale?: () => boolean) {
  const run = renderQueue.then(() => {
    if (stale?.()) throw new Error('RENDER_STALE');
    return need().renderLook(opts);
  });
  renderQueue = run.catch(() => undefined);
  return run;
}
/** tall: khung dọc 3:4 (kiểu tóc vừa và dài), không thì vuông. */
export const cropForAi = (uri: string, box: number[] | null, tall = false) => need().cropForAi(uri, box, tall);
/** Bản app cũ chưa có hàm này thì trả null (dùng số đo sẵn). */
export const templateFace = async () => (native?.templateFace ? native.templateFace() : null);

/** Mã lỗi native → câu cho người dùng. */
export function visionMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  const msg = (e as Error)?.message ?? '';
  if (e instanceof VisionUnavailable) return e.message;
  if (code === 'HAIR3D_OFFLINE') return msg;
  if (code.includes('FACE_MODEL_DOWNLOADING') || msg.includes('FACE_MODEL_DOWNLOADING'))
    return 'Máy đang tải bộ nhận diện khuôn mặt của Google Play. Thử lại sau ít phút, nhớ bật mạng một lần.';
  return 'Không phân tích được ảnh này. Thử ảnh khác, mặt nhìn thẳng và đủ sáng.';
}
