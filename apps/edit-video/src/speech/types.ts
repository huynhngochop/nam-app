/** Kiểu dữ liệu của phần giọng nói (phụ đề tự động, đọc chữ). File thuần, chạy được trong test Node. */
import type { CaptionWord } from '../engine/types';

export type { CaptionWord };

export type SpeechLanguage = 'vi' | 'en' | 'auto';

/** Một dòng phụ đề, thời gian theo timeline dự án (ms). `words` nối bằng dấu cách ra `text`. */
export interface CaptionLine {
  startMs: number;
  endMs: number;
  text: string;
  words: CaptionWord[];
}

export interface CaptionModelStatus {
  ready: boolean;
  /** Dung lượng file mô hình khi đã có; chưa có thì là dung lượng sẽ tải (để hiện trong lời mời tải). */
  sizeBytes: number;
}

export interface DownloadProgress {
  /** 0..100, -1 khi máy chủ không báo tổng dung lượng. */
  percent: number;
  receivedBytes: number;
  totalBytes: number;
}

export interface TranscribeOptions {
  language: SpeechLanguage;
}

export interface TtsVoice {
  id: string;
  /** Tên hiện cho người dùng (tiếng Việt), ví dụ "Tiếng Việt · Giọng 1". */
  name: string;
  /** BCP-47, ví dụ 'vi-VN'. */
  language: string;
  /** Chất lượng của Android (100 rất thấp … 500 rất cao). */
  quality?: number;
}

export interface SynthesizeOptions {
  /** Mã giọng từ ttsVoices(). Bỏ trống: giọng tiếng Việt mặc định của máy nếu có. */
  voice?: string;
  /** Tốc độ đọc, 1 = bình thường (0.25..4). */
  rate?: number;
  /** Cao độ, 1 = bình thường (0.25..4). */
  pitch?: number;
}

export interface SynthesizeResult {
  /** file:// tới .m4a (AAC) trong bộ nhớ đệm. Thêm vào dự án thì chuyển sang thư mục lâu dài như file người dùng chọn. */
  uri: string;
  durationMs: number;
}

export type SpeechErrorCode =
  | 'UNAVAILABLE'
  | 'BUSY'
  | 'CANCELLED'
  | 'MODEL_NOT_READY'
  | 'NO_NETWORK'
  | 'NO_SPACE'
  | 'DOWNLOAD_FAILED'
  | 'BAD_MODEL'
  | 'CHECKSUM_MISMATCH'
  | 'NATIVE_LOAD_FAILED'
  | 'NO_AUDIO'
  | 'TRANSCRIBE_FAILED'
  | 'TTS_UNAVAILABLE'
  | 'TTS_FAILED'
  | 'OUT_OF_MEMORY'
  | 'UNKNOWN';

export const SPEECH_ERROR_CODES: readonly SpeechErrorCode[] = [
  'UNAVAILABLE',
  'BUSY',
  'CANCELLED',
  'MODEL_NOT_READY',
  'NO_NETWORK',
  'NO_SPACE',
  'DOWNLOAD_FAILED',
  'BAD_MODEL',
  'CHECKSUM_MISMATCH',
  'NATIVE_LOAD_FAILED',
  'NO_AUDIO',
  'TRANSCRIBE_FAILED',
  'TTS_UNAVAILABLE',
  'TTS_FAILED',
  'OUT_OF_MEMORY',
  'UNKNOWN',
];

export class SpeechError extends Error {
  code: SpeechErrorCode;
  constructor(code: SpeechErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'SpeechError';
    this.code = code;
  }
}

/** Mã lỗi từ native (Expo có thể gắn tiền tố 'ERR_'). */
export function toSpeechError(e: unknown): SpeechError {
  if (e instanceof SpeechError) return e;
  const err = e as { code?: string; message?: string } | null;
  const raw = (err?.code ?? '').replace(/^ERR_/, '');
  const code = (SPEECH_ERROR_CODES as readonly string[]).includes(raw) ? (raw as SpeechErrorCode) : 'UNKNOWN';
  return new SpeechError(code, err?.message ?? String(e));
}

// ---------------------------------------------------------------------------------------------------------------
// Dữ liệu thô từ native (ev_whisper.cpp), thời gian ms tính từ đầu file PCM ghép.

export interface RawWord {
  w: string;
  t0: number;
  t1: number;
  /** Xác suất trung bình của các token, 0..1. */
  p: number;
}

export interface RawSegment {
  t0: number;
  t1: number;
  /** Xác suất "không có tiếng nói" của Whisper. */
  ns: number;
  words: RawWord[];
}

export interface RawTranscript {
  /** Ngôn ngữ Whisper nhận ra ('vi', 'en'…). */
  lang: string;
  segments: RawSegment[];
}
