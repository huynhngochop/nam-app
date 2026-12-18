/**
 * Cầu nối tới module native hair-vision (modules/hair-vision). Thiếu module (web, Expo Go) thì `visionReady` = false
 * và màn hình báo cần bản cài đặt; mọi phần còn lại của app (gợi ý theo dáng mặt tự chọn) vẫn chạy.
 */
import { requireOptionalNativeModule } from 'expo-modules-core';
import type { Matrix6 } from './lib/transform';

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

export type LookLayer =
  | { kind: 'image' | 'path'; src: string; matrix: Matrix6; order: 'back' | 'front' }
  /** Ảnh tóc thật uốn theo lưới (cols+1)×(rows+1) đỉnh, tọa độ theo `space`. */
  | {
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
  fallbackHex?: string;
  layers: LookLayer[];
  faceClip: number[] | null;
  /** Xoá tóc gốc (lấp bằng màu da, nền xung quanh) trước khi đặt tóc mới. */
  hideHair?: boolean;
  watermark: boolean;
  out?: string;
};

type Native = {
  analyzePhoto(uri: string, maxSide: number): Promise<AnalyzeRaw>;
  renderLook(opts: RenderOptions): Promise<{ uri: string; width: number; height: number }>;
  cropForAi(uri: string, box: number[] | null): Promise<{ uri: string; left: number; top: number; size: number }>;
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
export const renderLook = (opts: RenderOptions) => need().renderLook(opts);
export const cropForAi = (uri: string, box: number[] | null) => need().cropForAi(uri, box);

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
