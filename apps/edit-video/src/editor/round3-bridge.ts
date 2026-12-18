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
}

export interface TtsVoice {
  id: string;
  name?: string;
  language?: string;
}

/** Tiến độ: chấp nhận 0..1 hoặc 0..100 (luồng kia chưa chốt), giao diện tự đổi về 0..1. */
export type ProgressFn = (p: number) => void;

interface VisionApi {
  aiAvailable?: boolean;
  analyzeVideo: (
    uri: string,
    opts: { mask: boolean; face: boolean; trimInMs?: number; trimOutMs?: number },
    onProgress?: ProgressFn,
  ) => Promise<{ maskUri?: string; faceUri?: string }>;
  /** Không có trong hợp đồng; dùng nếu luồng V thêm. */
  cancelAnalyze?: () => Promise<void> | void;
}

interface SpeechApi {
  speechAvailable: boolean;
  captionModelStatus: () => Promise<{ ready: boolean; sizeBytes: number }> | { ready: boolean; sizeBytes: number };
  downloadCaptionModel: (onProgress?: ProgressFn) => Promise<unknown>;
  transcribe: (project: Project, opts: { language: CaptionLanguage }, onProgress?: ProgressFn) => Promise<CaptionLine[]>;
  buildCaptionOverlays: (lines: CaptionLine[], stylePreset: string) => TextOverlay[];
  CAPTION_STYLES?: readonly CaptionStyleInfo[];
  ttsVoices: () => Promise<TtsVoice[]> | TtsVoice[];
  synthesize: (
    text: string,
    opts: { voice?: string; rate?: number; pitch?: number },
  ) => Promise<{ uri: string; durationMs: number }>;
}

let vision: VisionApi | null | undefined;
let speech: SpeechApi | null | undefined;

function loadVision(): VisionApi | null {
  if (vision !== undefined) return vision;
  try {
    const m = require('../ai') as Partial<VisionApi>;
    vision = m && typeof m.analyzeVideo === 'function' && m.aiAvailable !== false ? (m as VisionApi) : null;
  } catch {
    vision = null;
  }
  return vision;
}

function loadSpeech(): SpeechApi | null {
  if (speech !== undefined) return speech;
  try {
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

/** Đổi tiến độ về 0..1. */
export function toFraction(p: number): number {
  if (!Number.isFinite(p)) return 0;
  const v = p > 1 ? p / 100 : p;
  return Math.max(0, Math.min(1, v));
}

const wrap = (f?: (v: number) => void): ProgressFn => (p) => f?.(toFraction(p));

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
    await loadVision()?.cancelAnalyze?.();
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

export function buildCaptionOverlays(lines: CaptionLine[], stylePreset: string): TextOverlay[] {
  return need(loadSpeech()).buildCaptionOverlays(lines, stylePreset);
}

/** Kiểu phụ đề của luồng S; chưa có thì một kiểu mặc định. */
export function captionStyles(): readonly CaptionStyleInfo[] {
  const list = loadSpeech()?.CAPTION_STYLES;
  return list?.length ? list : [{ id: 'default', name: 'Mặc định' }];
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
