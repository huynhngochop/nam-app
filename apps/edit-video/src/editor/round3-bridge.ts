/**
 * Cầu nối giao diện trình sửa với hai luồng song song của đợt 3 (ROUND3.md, mục "Hàm TS hẹn trước"):
 * - V thị giác AI: `src/ai/index.ts` → `analyzeVideo` (rãnh mặt nạ người `.evmask`, rãnh mốc mặt `.evface`).
 * - S giọng nói: `src/speech/index.ts` → phụ đề tự động (Whisper, mô hình tải khi dùng lần đầu) và đọc chữ thành giọng.
 *
 * Hai module được nạp lười bằng `require` trong try/catch, kiểu dữ liệu khai báo lại ở đây theo đúng chữ ký đã hẹn, nên
 * trình sửa vẫn biên dịch và chạy khi luồng kia chưa gộp: chức năng nào chưa có thì nút của nó ẩn (`visionReady()`,
 * `speechReady()`). Không gọi thẳng `src/ai` hay `src/speech` từ giao diện trình sửa, chỉ qua file này.
 *
 * Lưu ý khi gộp: Metro đóng gói `require('../speech')` lúc build, nên nhánh có file này phải gộp cùng luồng S (hoặc có
 * `src/speech/index.ts`), không thì bundle báo thiếu module.
 */
import type { CaptionWord, Project, TextOverlay } from '../engine/types';

/** Một dòng phụ đề, thời gian theo timeline dự án (ms). */
export interface CaptionLine {
  startMs: number;
  endMs: number;
  text: string;
  words: CaptionWord[];
}

export type CaptionLanguage = 'vi' | 'en' | 'auto';

export interface CaptionStyleInfo {
  id: string;
  name: string;
  /** Mã phông (TEMPLATE_FONT_IDS) của kiểu phụ đề, nếu có. */
  fontId?: string;
}

/** Tuỳ chọn khi dựng lớp phụ đề (luồng S nhận thêm, ngoài hợp đồng gốc). */
export interface CaptionBuildOptions {
  /** URI phông đã copy ra máy cho `fontId` của kiểu. */
  fontUri?: string;
  aspect?: Project['canvas']['aspect'];
}

export interface TtsVoice {
  id: string;
  name?: string;
  language?: string;
}

/**
 * Tiến độ: chấp nhận 0..1, 0..100 hoặc đối tượng `{ percent }` (tải mô hình của luồng S), giao diện tự đổi về 0..1.
 * percent âm (máy chủ không báo tổng dung lượng) thì coi như chưa biết.
 */
export type ProgressFn = (p: number | { percent?: number }) => void;

interface VisionApi {
  /** Đợt 3: có phân tích video trên máy (luồng V). Chưa có thì dùng aiAvailable của đợt 2. */
  visionAvailable?: boolean;
  aiAvailable?: boolean;
  analyzeVideo: (
    uri: string,
    opts: { mask: boolean; face: boolean; trimInMs?: number; trimOutMs?: number },
    onProgress?: ProgressFn,
  ) => Promise<{ maskUri?: string; faceUri?: string }>;
  /** Ngoài hợp đồng: dừng phân tích (luồng V đặt tên cancelAnalyzeVideo). */
  cancelAnalyzeVideo?: () => Promise<void> | void;
  cancelAnalyze?: () => Promise<void> | void;
}

interface SpeechApi {
  speechAvailable: boolean;
  captionModelStatus: () => Promise<{ ready: boolean; sizeBytes: number }> | { ready: boolean; sizeBytes: number };
  downloadCaptionModel: (onProgress?: ProgressFn) => Promise<unknown>;
  transcribe: (
    project: Project,
    opts: { language: CaptionLanguage },
    onProgress?: ProgressFn,
  ) => Promise<CaptionLine[]>;
  buildCaptionOverlays: (lines: CaptionLine[], stylePreset: string, opts?: CaptionBuildOptions) => TextOverlay[];
  CAPTION_STYLES?: readonly CaptionStyleInfo[];
  ttsVoices: () => Promise<TtsVoice[]> | TtsVoice[];
  synthesize: (
    text: string,
    opts: { voice?: string; rate?: number; pitch?: number },
  ) => Promise<{ uri: string; durationMs: number }>;
  /** Ngoài hợp đồng: dừng tải mô hình, nhận giọng, đọc chữ. */
  cancelSpeech?: () => void;
  /** Ngoài hợp đồng: đọc thử ngay bằng loa (không ra file). Có thì bảng Đọc chữ hiện nút "Nghe thử". */
  speak?: (text: string, opts: { voice?: string; rate?: number; pitch?: number }) => Promise<void> | void;
  stopSpeaking?: () => void;
}

let vision: VisionApi | null | undefined;
let speech: SpeechApi | null | undefined;

function loadVision(): VisionApi | null {
  if (vision !== undefined) return vision;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const m = require('../ai') as Partial<VisionApi>;
    const on = m?.visionAvailable ?? m?.aiAvailable;
    vision = m && typeof m.analyzeVideo === 'function' && on !== false ? (m as VisionApi) : null;
  } catch {
    vision = null;
  }
  return vision;
}

function loadSpeech(): SpeechApi | null {
  if (speech !== undefined) return speech;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const m = require('../speech') as Partial<SpeechApi>;
    speech =
      m && m.speechAvailable && typeof m.transcribe === 'function' && typeof m.buildCaptionOverlays === 'function'
        ? (m as SpeechApi)
        : null;
  } catch {
    speech = null;
  }
  return speech;
}

/** Có phân tích video (tách nền, mốc mặt) trên máy này. */
export function visionReady(): boolean {
  return !!loadVision();
}

/** Có phụ đề tự động và đọc chữ trên máy này. */
export function speechReady(): boolean {
  return !!loadSpeech();
}

/** Có đọc chữ thành giọng (cần hàm synthesize). */
export function ttsReady(): boolean {
  const s = loadSpeech();
  return !!s && typeof s.synthesize === 'function';
}

/** Đổi tiến độ về 0..1; -1 khi chưa biết (thanh chạy vô định). */
export function toFraction(p: number | { percent?: number } | null | undefined): number {
  const raw = typeof p === 'number' ? p : p && typeof p === 'object' ? p.percent : undefined;
  if (raw === undefined || !Number.isFinite(raw)) return 0;
  if (raw < 0) return -1;
  const v = raw > 1 ? raw / 100 : raw;
  return Math.max(0, Math.min(1, v));
}

const wrap =
  (f?: (v: number) => void): ProgressFn =>
  (p) =>
    f?.(toFraction(p));

function need<T>(x: T | null): T {
  if (!x) throw new Error('UNAVAILABLE');
  return x;
}

export async function analyzeVideo(
  uri: string,
  opts: { mask: boolean; face: boolean; trimInMs?: number; trimOutMs?: number },
  onProgress?: (fraction: number) => void,
): Promise<{ maskUri?: string; faceUri?: string }> {
  return need(loadVision()).analyzeVideo(uri, opts, wrap(onProgress));
}

/** Dừng phân tích nếu luồng V hỗ trợ; không thì giao diện chỉ bỏ qua kết quả. */
export async function cancelAnalyze(): Promise<void> {
  try {
    const v = loadVision();
    await (v?.cancelAnalyzeVideo ?? v?.cancelAnalyze)?.();
  } catch {
    // bỏ qua
  }
}

export async function captionModelStatus(): Promise<{ ready: boolean; sizeBytes: number }> {
  return await need(loadSpeech()).captionModelStatus();
}

export async function downloadCaptionModel(onProgress?: (fraction: number) => void): Promise<void> {
  await need(loadSpeech()).downloadCaptionModel(wrap(onProgress));
}

export async function transcribe(
  project: Project,
  language: CaptionLanguage,
  onProgress?: (fraction: number) => void,
): Promise<CaptionLine[]> {
  return need(loadSpeech()).transcribe(project, { language }, wrap(onProgress));
}

export function buildCaptionOverlays(
  lines: CaptionLine[],
  stylePreset: string,
  opts?: CaptionBuildOptions,
): TextOverlay[] {
  return need(loadSpeech()).buildCaptionOverlays(lines, stylePreset, opts);
}

/** Dừng tải mô hình / nhận giọng / đọc chữ nếu luồng S hỗ trợ; không thì giao diện chỉ bỏ qua kết quả. */
export function cancelSpeech(): void {
  try {
    loadSpeech()?.cancelSpeech?.();
  } catch {
    // bỏ qua
  }
}

/** Có đọc thử bằng loa (luồng S thêm `speak`). */
export function speakReady(): boolean {
  return typeof loadSpeech()?.speak === 'function';
}

export async function speak(text: string, opts: { voice?: string; rate?: number; pitch?: number }): Promise<void> {
  await need(loadSpeech()).speak?.(text, opts);
}

export function stopSpeaking(): void {
  try {
    loadSpeech()?.stopSpeaking?.();
  } catch {
    // bỏ qua
  }
}

/** Kiểu phụ đề của luồng S; chưa có thì một kiểu mặc định. */
export function captionStyles(): readonly CaptionStyleInfo[] {
  const list = loadSpeech()?.CAPTION_STYLES;
  return list?.length
    ? list.map(({ id, name, fontId }) => ({ id, name, fontId }))
    : [{ id: 'default', name: 'Mặc định' }];
}

export async function ttsVoices(): Promise<TtsVoice[]> {
  try {
    const s = loadSpeech();
    return s ? await s.ttsVoices() : [];
  } catch {
    return [];
  }
}

export async function synthesize(
  text: string,
  opts: { voice?: string; rate?: number; pitch?: number },
): Promise<{ uri: string; durationMs: number }> {
  return need(loadSpeech()).synthesize(text, opts);
}
