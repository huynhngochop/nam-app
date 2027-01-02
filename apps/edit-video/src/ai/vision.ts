/**
 * Phần JS của đợt 3 (luồng V): phân tích video ra rãnh mặt nạ/mặt, phong cách tranh, làm nét 4 lần. Nhận module native
 * qua tham số để kiểm thử được khi không có native (tests/edit-video-round3-vision.test.ts); `index.ts` gắn native thật.
 *
 * Không có native (iOS, web, Expo Go): `available = false`, mọi hàm ném AiError 'UNAVAILABLE'.
 */
import { AiError, toAiError } from './errors';
import { findStyle } from './styles';
import type { ImageResult } from './types';

type Subscription = { remove(): void };

export interface AnalyzeVideoOptions {
  /** Tách người từng khung, ra file .evmask (MaskTrack). */
  mask: boolean;
  /** Mốc khuôn mặt, ra file .evface (FaceTrack). Lần đầu có thể cần tải bộ tìm mặt qua Google Play (cần mạng). */
  face: boolean;
  /** Đoạn cần phân tích trong file gốc, ms. Mặc định cả file. */
  trimInMs?: number;
  trimOutMs?: number;
}

export interface AnalyzeVideoResult {
  /** file:// tới .evmask, dùng cho `Cutout.mask.uri`. */
  maskUri?: string;
  /** file:// tới .evface, dùng cho `Beauty.track.uri`. */
  faceUri?: string;
}

/** Giai đoạn: 'model' = đang tải bộ tìm mặt (một lần), 'analyze' = đang đọc khung. */
export type AnalyzeStage = 'model' | 'analyze';

export interface StyleOptions {
  /** Độ đậm của phong cách, 0,2..1. Mặc định 1. */
  strength?: number;
}

/** 'ai': Real-ESRGAN. 'basic': máy không có bộ chạy AI, đã làm nét thường (phóng song tuyến + unsharp). */
export type EnhanceMethod = 'ai' | 'basic';

export interface EnhanceResult extends ImageResult {
  /** Chạy bằng GPU (ảnh vào tối đa 1024 px) hay CPU (tối đa 640 px). */
  gpu?: boolean;
  method: EnhanceMethod;
}

export interface NativeVision {
  analyzeVideo(uri: string, optionsJson: string): Promise<Record<string, unknown>>;
  cancelAnalyzeVideo(): void;
  styleImage(uri: string, styleId: string, strength: number): Promise<ImageResult>;
  enhanceImage(uri: string): Promise<Record<string, unknown>>;
  cancelEnhance(): void;
  addListener(event: string, cb: (payload: never) => void): Subscription;
}

export interface VisionDeps {
  /** Bảo đảm bộ tìm mặt đã có (tải qua Google Play nếu thiếu). */
  ensureFaceModel?: (onProgress: (percent: number) => void) => Promise<unknown>;
}

export interface Vision {
  available: boolean;
  analyzeVideo(
    uri: string,
    opts: AnalyzeVideoOptions,
    onProgress?: (percent: number, stage: AnalyzeStage) => void,
  ): Promise<AnalyzeVideoResult>;
  cancelAnalyzeVideo(): void;
  styleImage(uri: string, styleId: string, opts?: StyleOptions): Promise<ImageResult>;
  enhanceImage(uri: string, onProgress?: (percent: number) => void): Promise<EnhanceResult>;
  cancelEnhance(): void;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Kiểm tra tuỳ chọn phân tích, trả JSON gửi native. Ném BAD_VIDEO khi đoạn cắt sai. */
export function analyzeOptionsJson(opts: AnalyzeVideoOptions): string {
  const o: Record<string, unknown> = { mask: !!opts.mask, face: !!opts.face };
  if (opts.trimInMs !== undefined) {
    if (!isNum(opts.trimInMs) || opts.trimInMs < 0) throw new AiError('BAD_VIDEO', 'trimInMs không hợp lệ');
    o.trimInMs = Math.round(opts.trimInMs);
  }
  if (opts.trimOutMs !== undefined) {
    if (!isNum(opts.trimOutMs) || opts.trimOutMs <= 0) throw new AiError('BAD_VIDEO', 'trimOutMs không hợp lệ');
    o.trimOutMs = Math.round(opts.trimOutMs);
  }
  if (isNum(o.trimInMs) && isNum(o.trimOutMs) && o.trimOutMs <= o.trimInMs) {
    throw new AiError('BAD_VIDEO', 'Đoạn cắt trống');
  }
  return JSON.stringify(o);
}

/** Độ đậm hợp lệ 0,2..1 (mặc định 1). */
export function clampStrength(v: number | undefined): number {
  if (!isNum(v)) return 1;
  return Math.min(1, Math.max(0.2, v));
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

/** Kết quả làm nét từ native → EnhanceResult. Ném UNKNOWN khi thiếu file. */
export function toEnhanceResult(r: Record<string, unknown> | null | undefined): EnhanceResult {
  const uri = str(r?.uri);
  if (!uri) throw new AiError('UNKNOWN', 'Làm nét không trả ảnh');
  return {
    uri,
    width: isNum(r?.width) ? (r.width as number) : 0,
    height: isNum(r?.height) ? (r.height as number) : 0,
    gpu: r?.gpu === true,
    method: r?.method === 'basic' ? 'basic' : 'ai',
  };
}

export function createVision(native: NativeVision | null, deps: VisionDeps = {}): Vision {
  const unavailable = () => new AiError('UNAVAILABLE', 'Công cụ AI chỉ có trên Android');
  // Native phân tích lần lượt từng video; hàng chờ ở JS để tiến độ của hai lần gọi không lẫn nhau.
  let queue: Promise<unknown> = Promise.resolve();

  const listen = (event: string, cb?: (percent: number) => void): Subscription | undefined =>
    native && cb
      ? native.addListener(event, ((p: { percent: number }) => cb(p.percent)) as (p: never) => void)
      : undefined;

  async function runAnalyze(
    uri: string,
    opts: AnalyzeVideoOptions,
    onProgress?: (percent: number, stage: AnalyzeStage) => void,
  ): Promise<AnalyzeVideoResult> {
    if (!native) throw unavailable();
    const json = analyzeOptionsJson(opts);
    if (!opts.mask && !opts.face) return {};
    if (opts.face && deps.ensureFaceModel) {
      onProgress?.(0, 'model');
      try {
        await deps.ensureFaceModel((p) => onProgress?.(p, 'model'));
      } catch (e) {
        // Không mạng thì tải mô-đun ML Kit hỏng: native vẫn tìm mặt bằng BlazeFace gộp trong APK, nên chạy tiếp.
        // Chỉ dừng khi người dùng huỷ (e2e 25 ở chế độ máy bay báo "Tải bộ nhận diện không thành công").
        if (toAiError(e).code === 'CANCELLED') throw toAiError(e);
      }
    }
    const sub = listen('onVideoProgress', onProgress ? (p) => onProgress(p, 'analyze') : undefined);
    try {
      const r = await native.analyzeVideo(uri, json);
      const out: AnalyzeVideoResult = {};
      const m = str(r.maskUri);
      const f = str(r.faceUri);
      if (opts.mask && m) out.maskUri = m;
      if (opts.face && f) out.faceUri = f;
      return out;
    } catch (e) {
      throw toAiError(e);
    } finally {
      sub?.remove();
    }
  }

  return {
    available: !!native,

    analyzeVideo(uri, opts, onProgress) {
      if (!native) return Promise.reject(unavailable());
      const next = queue.then(
        () => runAnalyze(uri, opts, onProgress),
        () => runAnalyze(uri, opts, onProgress),
      );
      queue = next.catch(() => undefined);
      return next;
    },

    cancelAnalyzeVideo() {
      native?.cancelAnalyzeVideo();
    },

    async styleImage(uri, styleId, opts = {}) {
      if (!native) throw unavailable();
      if (!findStyle(styleId)) throw new AiError('BAD_STYLE', `Không có kiểu tranh ${styleId}`);
      try {
        return await native.styleImage(uri, styleId, clampStrength(opts.strength));
      } catch (e) {
        throw toAiError(e);
      }
    },

    async enhanceImage(uri, onProgress) {
      if (!native) throw unavailable();
      const sub = listen('onEnhanceProgress', onProgress);
      try {
        return toEnhanceResult(await native.enhanceImage(uri));
      } catch (e) {
        throw toAiError(e);
      } finally {
        sub?.remove();
      }
    },

    cancelEnhance() {
      native?.cancelEnhance();
    },
  };
}
