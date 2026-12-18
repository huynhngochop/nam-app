/**
 * API JavaScript của công cụ AI trên máy. Màn hình chỉ gọi qua file này.
 *
 * Android: module native `modules/ai-vision` (ML Kit tìm mặt và tách người qua Google Play services; mô hình không nằm
 * trong APK, tải một lần khi người dùng mở công cụ AI). iOS, web, Expo Go: `aiAvailable = false`, mọi hàm ném
 * AiError mã 'UNAVAILABLE'.
 */
import { requireOptionalNativeModule } from 'expo-modules-core';
import { buildSwapMesh, pickFace } from './mesh';
import type {
  AiModel,
  CartoonStyle,
  CostumeScene,
  CutFaceResult,
  FaceDetection,
  ImageResult,
  ModelStatus,
  RemoveBackgroundOptions,
  RemoveBackgroundResult,
} from './types';

export * from './types';

type Subscription = { remove(): void };

interface NativeAiVision {
  modelStatus(models: string[]): Promise<Record<string, string>>;
  ensureModels(models: string[]): Promise<boolean>;
  detectFaces(uri: string): Promise<FaceDetection>;
  swapFace(sourceUri: string, targetUri: string, meshJson: string): Promise<ImageResult>;
  cutFace(uri: string, faceIndex: number): Promise<CutFaceResult>;
  removeBackground(uri: string, optionsJson: string): Promise<RemoveBackgroundResult>;
  renderCostume(sceneJson: string, faceUri: string, matrix: number[]): Promise<ImageResult>;
  cartoonize(uri: string, style: string): Promise<ImageResult>;
  saveImage(uri: string, name: string): Promise<string>;
  clearCache(): Promise<void>;
  addListener(event: string, cb: (payload: never) => void): Subscription;
}

const native = requireOptionalNativeModule<NativeAiVision>('AiVision');

export const aiAvailable = !!native;

export type AiErrorCode =
  | 'UNAVAILABLE'
  | 'MODEL_NOT_READY'
  | 'MODEL_DOWNLOAD_FAILED'
  | 'NO_FACE'
  | 'NO_FACE_SOURCE'
  | 'NO_FACE_TARGET'
  | 'NO_SUBJECT'
  | 'BAD_IMAGE'
  | 'OUT_OF_MEMORY'
  | 'UNKNOWN';

const CODES: AiErrorCode[] = [
  'UNAVAILABLE',
  'MODEL_NOT_READY',
  'MODEL_DOWNLOAD_FAILED',
  'NO_FACE',
  'NO_FACE_SOURCE',
  'NO_FACE_TARGET',
  'NO_SUBJECT',
  'BAD_IMAGE',
  'OUT_OF_MEMORY',
  'UNKNOWN',
];

export class AiError extends Error {
  code: AiErrorCode;
  constructor(code: AiErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'AiError';
    this.code = code;
  }
}

/** Mã lỗi từ native (Expo có thể gắn tiền tố 'ERR_'). */
export function toAiError(e: unknown): AiError {
  if (e instanceof AiError) return e;
  const err = e as { code?: string; message?: string };
  const raw = (err?.code ?? '').replace(/^ERR_/, '');
  const code = (CODES as string[]).includes(raw) ? (raw as AiErrorCode) : 'UNKNOWN';
  return new AiError(code, err?.message ?? String(e));
}

async function call<T>(fn: (n: NativeAiVision) => Promise<T>): Promise<T> {
  if (!native) throw new AiError('UNAVAILABLE', 'Công cụ AI chỉ có trên Android');
  try {
    return await fn(native);
  } catch (e) {
    throw toAiError(e);
  }
}

// ---------------------------------------------------------------------------------------------
// Bộ nhận diện (tải qua Google Play services)

/** Bộ nhận diện nào đã có trên máy. 'unknown' khi Play services không trả lời được (máy không có Play services). */
export async function modelStatus(models: AiModel[]): Promise<ModelStatus> {
  const out: ModelStatus = { face: 'unknown', segment: 'unknown' };
  if (!native) return out;
  const res = await call((n) => n.modelStatus(models));
  for (const m of models) {
    const v = res[m];
    out[m] = v === 'ready' || v === 'missing' ? v : 'unknown';
  }
  return out;
}

/**
 * Tải các bộ nhận diện còn thiếu (cần mạng một lần). Tiến độ 0..100 qua `onProgress` (-1 khi chưa biết).
 * Xong thì trả true; lỗi mạng hoặc người dùng huỷ trong Play services thì ném 'MODEL_DOWNLOAD_FAILED'.
 */
export async function ensureModels(models: AiModel[], onProgress?: (percent: number) => void): Promise<boolean> {
  let sub: Subscription | undefined;
  if (native && onProgress) {
    sub = native.addListener('onModelProgress', ((p: { percent: number }) => onProgress(p.percent)) as (
      p: never,
    ) => void);
  }
  try {
    return await call((n) => n.ensureModels(models));
  } finally {
    sub?.remove();
  }
}

// ---------------------------------------------------------------------------------------------
// Công cụ

/** Tìm mọi khuôn mặt (xếp trái sang phải) kèm đường viền và góc đầu. */
export const detectFaces = (uri: string): Promise<FaceDetection> => call((n) => n.detectFaces(uri));

/**
 * Thay mặt cổ điển: lấy mặt lớn nhất của ảnh nguồn, đặt vào mặt thứ `targetFaceIndex` (mặc định mặt lớn nhất) của ảnh
 * đích bằng lưới tam giác theo điểm mốc, chỉnh màu da theo ảnh đích, hoà viền mềm. Trả ảnh JPEG trong bộ nhớ đệm.
 */
export async function swapFace(
  sourceUri: string,
  targetUri: string,
  opts: { targetFaceIndex?: number } = {},
): Promise<ImageResult> {
  const [src, dst] = await Promise.all([detectFaces(sourceUri), detectFaces(targetUri)]);
  const sf = pickFace(src);
  if (!sf) throw new AiError('NO_FACE_SOURCE');
  const tf = pickFace(dst, opts.targetFaceIndex);
  if (!tf) throw new AiError('NO_FACE_TARGET');
  const mesh = buildSwapMesh({ det: src, face: sf }, { det: dst, face: tf });
  if (!mesh) throw new AiError('NO_FACE_SOURCE', 'Không đủ điểm mốc trên khuôn mặt');
  return call((n) => n.swapFace(sourceUri, targetUri, JSON.stringify(mesh)));
}

/** Cắt khuôn mặt (viền mặt + trán) viền mềm thành PNG nền trong suốt, để đặt vào khung hoá thân. */
export const cutFace = (uri: string, faceIndex = -1): Promise<CutFaceResult> =>
  call((n) => n.cutFace(uri, Math.round(faceIndex)));

/** Tách người khỏi nền. */
export const removeBackground = (uri: string, opts: RemoveBackgroundOptions): Promise<RemoveBackgroundResult> =>
  call((n) => n.removeBackground(uri, JSON.stringify(opts)));

/** Vẽ khung hoá thân với mặt đã cắt. `matrix` từ faceSlotMatrix (mesh.ts). Trả JPEG 1080×1920. */
export const renderCostume = (scene: CostumeScene, face: CutFaceResult, matrix: number[]): Promise<ImageResult> =>
  call((n) => n.renderCostume(JSON.stringify(scene), face.uri, matrix));

/** Biến ảnh thành tranh hoạt hình, phác chì hoặc truyện tranh (chạy CPU, không cần bộ nhận diện). */
export const cartoonize = (uri: string, style: CartoonStyle): Promise<ImageResult> =>
  call((n) => n.cartoonize(uri, style));

/**
 * Lưu ảnh vào thư viện ảnh (Pictures/<tên app>) qua MediaStore. Android 10+ không cần quyền; Android 9 trở xuống cần
 * quyền ghi (gọi `saveAiImage` trong `files.ts`, hàm đó xin quyền trước).
 */
export const saveImage = (uri: string, name: string): Promise<string> => call((n) => n.saveImage(uri, name));

/** Xoá ảnh tạm của công cụ AI trong bộ nhớ đệm. */
export const clearAiCache = (): Promise<void> => (native ? call((n) => n.clearCache()) : Promise.resolve());
