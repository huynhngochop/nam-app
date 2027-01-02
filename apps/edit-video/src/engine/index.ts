/**
 * API JavaScript của bộ máy video. Màn hình (phần A) chỉ gọi qua file này, không gọi native trực tiếp.
 *
 * Android: module native modules/video-engine (Kotlin, Media3). iOS, web và Expo Go chưa có module:
 * engineAvailable = false, mọi hàm ném EngineError mã 'UNAVAILABLE'.
 */
import { requireOptionalNativeModule } from 'expo-modules-core';

import { resolveForEngine, validateProject } from './timeline';
import type {
  EngineCapabilities,
  EngineError,
  EngineErrorCode,
  ExportOptions,
  ExportProgress,
  ExportResult,
  PlaybackStatus,
  ProbeResult,
  Project,
  Thumbnail,
  ThumbnailRequest,
  Waveform,
  WaveformRequest,
} from './types';

export * from './types';
export * from './catalog';
export * from './timeline';
export * from './layers';

type Subscription = { remove(): void };

interface NativeVideoEngine {
  capabilities(): Promise<EngineCapabilities>;
  probe(uri: string): Promise<ProbeResult>;
  thumbnails(uri: string, timesMs: number[], height: number): Promise<Thumbnail[]>;
  waveform(uri: string, trimInMs: number, trimOutMs: number, buckets: number): Promise<number[]>;
  reversePrepare(uri: string, inMs: number, outMs: number): Promise<{ uri: string; sizeBytes: number }>;
  previewLoad(projectJson: string, startMs: number): Promise<void>;
  previewPlay(): Promise<void>;
  previewPause(): Promise<void>;
  previewSeek(ms: number): Promise<void>;
  previewSetScrubbing(on: boolean): Promise<void>;
  previewStatus(): Promise<PlaybackStatus>;
  previewRelease(): Promise<void>;
  /** G4: ảnh JPEG (file://) của khung đang hiện trên khung xem trước. Bản native cũ không có hàm này. */
  previewSnapshot?(): Promise<string>;
  exportStart(jobId: string, projectJson: string, optionsJson: string): Promise<ExportResult>;
  exportCancel(jobId: string): Promise<void>;
  clearCache(): Promise<void>;
  saveToGallery(uri: string, name: string): Promise<string>;
  /** B4: rung nhẹ (phản hồi chạm của hệ thống, không cần quyền). Bản native cũ không có hàm này. */
  tick?(): boolean;
  addListener(event: string, cb: (payload: never) => void): Subscription;
}

const native = requireOptionalNativeModule<NativeVideoEngine>('VideoEngine');

export const engineAvailable = !!native;

const KNOWN_CODES: EngineErrorCode[] = [
  'UNAVAILABLE',
  'INVALID_PROJECT',
  'FILE_NOT_FOUND',
  'UNSUPPORTED_FORMAT',
  'DECODER_ERROR',
  'ENCODER_ERROR',
  'OUT_OF_MEMORY',
  'NO_SPACE',
  'CANCELLED',
  'BUSY',
  'UNKNOWN',
];

/** Lỗi engine có `code` ổn định, giao diện dùng mã để hiện lời nhắn tiếng Việt. */
export class VideoEngineError extends Error implements EngineError {
  code: EngineErrorCode;
  jobId?: string;
  constructor(code: EngineErrorCode, message: string, jobId?: string) {
    super(message);
    this.name = 'VideoEngineError';
    this.code = code;
    this.jobId = jobId;
  }
}

function toEngineError(e: unknown, jobId?: string): VideoEngineError {
  if (e instanceof VideoEngineError) return e;
  const err = e as { code?: string; message?: string };
  // Expo gắn mã lỗi native dạng 'ERR_…' hoặc đúng mã mình ném.
  const raw = (err?.code ?? '').replace(/^ERR_/, '');
  const code = (KNOWN_CODES as string[]).includes(raw) ? (raw as EngineErrorCode) : 'UNKNOWN';
  return new VideoEngineError(code, err?.message ?? String(e), jobId);
}

function need(): NativeVideoEngine {
  if (!native) throw new VideoEngineError('UNAVAILABLE', 'Bộ máy video chưa có trên nền tảng này');
  return native;
}

async function call<T>(fn: (n: NativeVideoEngine) => Promise<T>, jobId?: string): Promise<T> {
  try {
    return await fn(need());
  } catch (e) {
    throw toEngineError(e, jobId);
  }
}

function toJson(project: Project): string {
  const issues = validateProject(project);
  if (issues.length > 0) {
    throw new VideoEngineError('INVALID_PROJECT', issues.map((i) => `${i.path}: ${i.message}`).join('; '));
  }
  return JSON.stringify(resolveForEngine(project));
}

// ---------------------------------------------------------------------------------------------
// Thông tin file

/**
 * Engine làm được gì. Bản engine cũ (trước 0.2) không báo effects/clipAnimations/overlayMotion, trước 0.3 không báo các
 * trường đợt 3 (lớp video, hoà trộn, mặt nạ, phông xanh, tách nền, làm đẹp, phụ đề từng chữ, chuyển động lặp): điền
 * [] / false để giao diện ẩn nút thay vì đoán.
 */
export const capabilities = (): Promise<EngineCapabilities> =>
  native
    ? call((n) => n.capabilities()).then((c) => ({
        ...c,
        effects: c.effects ?? [],
        clipAnimations: c.clipAnimations ?? [],
        overlayMotion: c.overlayMotion ?? false,
        ...round3Caps(c),
      }))
    : Promise.resolve({
        platform: 'none',
        engineVersion: '0',
        schemaVersion: 1,
        maxExportResolution: '1080p',
        hevc: false,
        reverse: false,
        overlappingTransitions: false,
        transitions: [],
        textAnimations: [],
        lowEndDevice: false,
        effects: [],
        clipAnimations: [],
        overlayMotion: false,
        ...round3Caps({}),
      });

function round3Caps(c: Partial<EngineCapabilities>): Partial<EngineCapabilities> {
  return {
    videoOverlays: c.videoOverlays ?? false,
    blendModes: c.blendModes ?? [],
    maskShapes: c.maskShapes ?? [],
    chromaKey: c.chromaKey ?? false,
    cutout: c.cutout ?? false,
    beauty: c.beauty ?? false,
    captionWords: c.captionWords ?? false,
    overlayLoops: c.overlayLoops ?? [],
  };
}

/** Đọc kích thước, độ dài, có tiếng hay không của file video/ảnh/nhạc. */
export const probe = (uri: string): Promise<ProbeResult> => call((n) => n.probe(uri));

/** Ảnh nhỏ cho dải timeline. Có bộ nhớ đệm trên đĩa, gọi lại cùng tham số thì trả ngay. */
export const thumbnails = (req: ThumbnailRequest): Promise<Thumbnail[]> =>
  call((n) => n.thumbnails(req.uri, req.timesMs, Math.round(req.height ?? 120)));

/** Dạng sóng âm thanh cho timeline nhạc. */
export const waveform = (req: WaveformRequest): Promise<Waveform> =>
  call((n) =>
    n.waveform(req.uri, Math.round(req.trimInMs ?? 0), Math.round(req.trimOutMs ?? -1), Math.round(req.buckets ?? 200)),
  );

/**
 * Nướng sẵn bản đảo ngược của đoạn [inMs, outMs] (video, cả hình và tiếng). Lần đầu mất vài giây (cỡ độ dài đoạn), lần sau
 * trả ngay từ bộ nhớ đệm. Xem trước và xuất tự gọi lại khi cần; hàm này để giao diện có thanh tiến độ.
 */
export async function reversePrepare(
  uri: string,
  inMs: number,
  outMs: number,
  onProgress?: (fraction: number) => void,
): Promise<{ uri: string; sizeBytes: number }> {
  const n = need();
  let sub: Subscription | undefined;
  if (onProgress) {
    sub = n.addListener('onReverseProgress', ((p: { uri: string; progress: number }) => {
      if (p.uri === uri) onProgress(p.progress);
    }) as (payload: never) => void);
  }
  try {
    return await call((x) => x.reversePrepare(uri, Math.round(inMs), Math.round(outMs)));
  } finally {
    sub?.remove();
  }
}

/** Xoá ảnh nhỏ, ảnh đã thu nhỏ và video xuất tạm trong bộ nhớ đệm của engine. */
export const clearCache = (): Promise<void> => call((n) => n.clearCache());

/**
 * Chép video đã xuất vào thư viện ảnh (Movies/<tên app>) qua MediaStore. Android 10+ không cần quyền;
 * Android 9 trở xuống cần WRITE_EXTERNAL_STORAGE (màn xuất xin trước). Trả về URI trong thư viện.
 */
export const saveToGallery = (uri: string, name: string): Promise<string> => call((n) => n.saveToGallery(uri, name));

/** Rung nhẹ một lần (B4: dính trên timeline). Không có bộ máy hay máy tắt rung khi chạm thì không làm gì. */
export function tick(): void {
  try {
    native?.tick?.();
  } catch {
    // rung là việc phụ
  }
}

// ---------------------------------------------------------------------------------------------
// Xem trước (một trình phát dùng chung, gắn vào <VideoPreview />)

export const preview = {
  /**
   * Nạp (hoặc nạp lại sau khi sửa) dự án vào trình phát. Gọi lại mỗi khi dự án đổi; nên chờ khoảng
   * 150 ms sau lần sửa cuối (debounce) để kéo thanh trượt không dựng lại liên tục.
   */
  load: (project: Project, startMs = 0) =>
    call((n) => n.previewLoad(toJson(project), Math.max(0, Math.round(startMs)))),
  play: () => call((n) => n.previewPlay()),
  pause: () => call((n) => n.previewPause()),
  seek: (ms: number) => call((n) => n.previewSeek(Math.max(0, Math.round(ms)))),
  /** Bật khi người dùng đang kéo timeline: tua nhanh hơn, tắt khi thả tay. */
  setScrubbing: (on: boolean) => call((n) => n.previewSetScrubbing(on)),
  status: () => call((n) => n.previewStatus()),
  /** Giải phóng bộ giải mã và bộ nhớ. Gọi khi rời màn hình chỉnh sửa. */
  release: () => (native ? call((n) => n.previewRelease()) : Promise.resolve()),
  /** G4: chụp khung đang hiện (đã ghép chữ, bộ lọc, hiệu ứng) thành ảnh JPEG trong bộ nhớ đệm. */
  snapshotAvailable: () => !!native?.previewSnapshot,
  snapshot: () =>
    call((n) => {
      if (!n.previewSnapshot) throw new VideoEngineError('UNAVAILABLE', 'Bản bộ máy này chưa chụp được khung hình');
      return n.previewSnapshot();
    }),
  /** Trạng thái phát và vị trí (khoảng 10 lần mỗi giây khi đang phát). */
  onStatus(cb: (s: PlaybackStatus) => void): Subscription {
    return native ? native.addListener('onPlaybackStatus', cb as (p: never) => void) : { remove() {} };
  },
  onError(cb: (e: EngineError) => void): Subscription {
    return native
      ? native.addListener('onPreviewError', ((e: EngineError) => cb(toEngineError(e))) as (p: never) => void)
      : { remove() {} };
  },
};

// ---------------------------------------------------------------------------------------------
// Xuất video

let jobSeq = 0;

export interface ExportJob {
  jobId: string;
  /** Xong thì trả kết quả; huỷ thì ném VideoEngineError mã 'CANCELLED'. */
  done: Promise<ExportResult>;
  cancel(): Promise<void>;
}

/**
 * Xuất dự án ra file .mp4 bằng bộ mã hoá phần cứng. Mỗi lúc chỉ một lượt xuất (lượt thứ hai ném 'BUSY').
 * Xem trước nên tạm dừng khi xuất để máy yếu không thiếu bộ giải mã.
 */
export function exportVideo(
  project: Project,
  options: ExportOptions = {},
  onProgress?: (p: ExportProgress) => void,
): ExportJob {
  const jobId = `ex${Date.now().toString(36)}${(jobSeq++).toString(36)}`;
  let sub: Subscription | undefined;
  if (native && onProgress) {
    sub = native.addListener('onExportProgress', ((p: ExportProgress) => {
      if (p.jobId === jobId) onProgress(p);
    }) as (p: never) => void);
  }
  const done = (async () => {
    try {
      const json = toJson(project);
      return await call((n) => n.exportStart(jobId, json, JSON.stringify(options)), jobId);
    } finally {
      sub?.remove();
    }
  })();
  return {
    jobId,
    done,
    cancel: () => (native ? call((n) => n.exportCancel(jobId), jobId) : Promise.resolve()),
  };
}

export { VideoPreview } from './VideoPreview';
