/**
 * API giọng nói dựng trên một module native có thể vắng mặt. Tách khỏi index.ts để test Node chạy được (không cần
 * expo-modules-core): test truyền `null` hoặc module giả.
 */
import { projectDurationMs } from '../engine/timeline';
import type { Project } from '../engine/types';
import { captionLinesFromTranscript, maxCharsFor } from './lines';
import { CAPTION_MODEL, type CaptionModelSpec } from './model';
import { planAudio } from './timing';
import {
  SpeechError,
  toSpeechError,
  type CaptionLine,
  type CaptionModelStatus,
  type DownloadProgress,
  type RawSegment,
  type RawTranscript,
  type SpeechLanguage,
  type SynthesizeOptions,
  type SynthesizeResult,
  type TranscribeOptions,
  type TtsVoice,
} from './types';
import { sortVoices, type RawVoice } from './voices';

type Subscription = { remove(): void };

export interface SpeechProgressEvent {
  task: 'download' | 'transcribe';
  percent: number;
  received?: number;
  total?: number;
}

/** Hàm của module Kotlin `Speech` (modules/speech/android/.../SpeechModule.kt). */
export interface NativeSpeech {
  modelStatus(specJson: string): Promise<{ ready: boolean; sizeBytes: number; partialBytes?: number }>;
  downloadModel(specJson: string): Promise<{ ready: boolean; sizeBytes: number }>;
  deleteModel(specJson: string): Promise<void>;
  transcribe(specJson: string, planJson: string, language: string): Promise<string>;
  cancel(): void;
  ttsVoices(): Promise<RawVoice[]>;
  synthesize(text: string, optionsJson: string): Promise<{ uri: string; durationMs: number }>;
  addListener(event: 'onSpeechProgress', cb: (e: SpeechProgressEvent) => void): Subscription;
}

const LANGUAGES: readonly SpeechLanguage[] = ['vi', 'en', 'auto'];

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Đọc JSON của native, bỏ phần sai kiểu thay vì văng. */
export function parseRawTranscript(json: string): RawTranscript {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new SpeechError('TRANSCRIBE_FAILED', 'Kết quả nhận giọng hỏng');
  }
  const o = (data ?? {}) as { lang?: unknown; segments?: unknown };
  const segments: RawSegment[] = [];
  if (Array.isArray(o.segments)) {
    for (const s of o.segments as Record<string, unknown>[]) {
      if (!s || !Array.isArray(s.words)) continue;
      const words = (s.words as Record<string, unknown>[])
        .filter((w) => w && typeof w.w === 'string')
        .map((w) => ({ w: w.w as string, t0: num(w.t0), t1: num(w.t1), p: num(w.p, 1) }));
      segments.push({ t0: num(s.t0), t1: num(s.t1), ns: num(s.ns), words });
    }
  }
  return { lang: typeof o.lang === 'string' ? o.lang : '', segments };
}

export function createSpeechApi(native: NativeSpeech | null, model: CaptionModelSpec = CAPTION_MODEL) {
  const specJson = JSON.stringify({
    assetPath: model.assetPath,
    url: model.url,
    fileName: model.fileName,
    minBytes: model.minBytes,
    maxBytes: model.maxBytes,
    sha256: model.sha256,
  });

  async function call<T>(fn: (n: NativeSpeech) => Promise<T>): Promise<T> {
    if (!native) throw new SpeechError('UNAVAILABLE', 'Tính năng giọng nói chỉ có trên Android');
    try {
      return await fn(native);
    } catch (e) {
      throw toSpeechError(e);
    }
  }

  function listen(task: SpeechProgressEvent['task'], cb?: (e: SpeechProgressEvent) => void): Subscription | undefined {
    if (!native || !cb) return undefined;
    return native.addListener('onSpeechProgress', (e) => {
      if (e && e.task === task) cb(e);
    });
  }

  /** Mô hình phụ đề đã có trên máy chưa (đọc file trên máy, không dùng mạng). */
  async function captionModelStatus(): Promise<CaptionModelStatus> {
    const r = await call((n) => n.modelStatus(specJson));
    // Chưa có mô hình: báo dung lượng sẽ tải (native chỉ biết khoảng chấp nhận, không biết số đúng).
    return { ready: !!r.ready, sizeBytes: r.ready ? num(r.sizeBytes, model.approxBytes) : model.approxBytes };
  }

  /**
   * Tải mô hình phụ đề (chỉ gọi khi người dùng bấm tải). Tải tiếp được nếu lần trước dừng giữa chừng. Xong thì kiểm
   * tra rồi mới dùng.
   */
  async function downloadCaptionModel(onProgress?: (p: DownloadProgress) => void): Promise<CaptionModelStatus> {
    const sub = listen('download', (e) =>
      onProgress?.({ percent: num(e.percent, -1), receivedBytes: num(e.received), totalBytes: num(e.total) }),
    );
    try {
      const r = await call((n) => n.downloadModel(specJson));
      return { ready: !!r.ready, sizeBytes: num(r.sizeBytes, model.approxBytes) };
    } finally {
      sub?.remove();
    }
  }

  /** Xoá mô hình (và phần tải dở) để giải phóng bộ nhớ. */
  async function deleteCaptionModel(): Promise<void> {
    await call((n) => n.deleteModel(specJson));
  }

  /**
   * Nhận giọng các clip lớp chính thành dòng phụ đề (thời gian dự án). Tiến độ 0..100. Huỷ bằng `cancelSpeech()`
   * (lỗi 'CANCELLED'). Clip tắt tiếng, ảnh, clip phát ngược được bỏ qua.
   */
  async function transcribe(
    project: Pick<Project, 'main' | 'canvas'>,
    opts: TranscribeOptions = { language: 'vi' },
    onProgress?: (percent: number) => void,
  ): Promise<CaptionLine[]> {
    if (!native) throw new SpeechError('UNAVAILABLE', 'Tính năng giọng nói chỉ có trên Android');
    const language = LANGUAGES.includes(opts.language) ? opts.language : 'vi';
    const plan = planAudio(project);
    if (plan.segments.length === 0) throw new SpeechError('NO_AUDIO', 'Video không có tiếng để nhận');
    const planJson = JSON.stringify({
      segments: plan.segments.map((s) => ({ uri: s.uri, fromMs: s.fromMs, toMs: s.toMs })),
    });
    const sub = listen('transcribe', (e) => onProgress?.(num(e.percent)));
    try {
      const json = await call((n) => n.transcribe(specJson, planJson, language));
      const raw = parseRawTranscript(json);
      const aspect = project.canvas?.aspect ?? '9:16';
      const lines = captionLinesFromTranscript(raw, plan, { maxChars: maxCharsFor(aspect) });
      const total = projectDurationMs(project);
      return lines
        .map((l) => ({ ...l, endMs: Math.min(l.endMs, total) }))
        .filter((l) => l.endMs > l.startMs && l.words.length > 0);
    } finally {
      sub?.remove();
    }
  }

  /** Dừng việc đang chạy: tải mô hình, nhận giọng, đọc chữ. */
  function cancelSpeech(): void {
    try {
      native?.cancel();
    } catch {
      // module đã tắt
    }
  }

  /** Giọng đọc dùng được không cần mạng, tiếng Việt trước. */
  async function ttsVoices(): Promise<TtsVoice[]> {
    const raw = await call((n) => n.ttsVoices());
    return sortVoices(Array.isArray(raw) ? raw : []);
  }

  /** Đọc chữ thành file .m4a trong bộ nhớ đệm. */
  async function synthesize(text: string, opts: SynthesizeOptions = {}): Promise<SynthesizeResult> {
    if (!native) throw new SpeechError('UNAVAILABLE', 'Tính năng giọng nói chỉ có trên Android');
    const clean = text.trim();
    if (!clean) throw new SpeechError('TTS_FAILED', 'Chưa có chữ để đọc');
    const options = JSON.stringify({
      voice: opts.voice ?? null,
      rate: Math.min(4, Math.max(0.25, opts.rate ?? 1)),
      pitch: Math.min(4, Math.max(0.25, opts.pitch ?? 1)),
    });
    const r = await call((n) => n.synthesize(clean, options));
    return { uri: r.uri, durationMs: Math.round(num(r.durationMs)) };
  }

  return {
    speechAvailable: !!native,
    captionModelStatus,
    downloadCaptionModel,
    deleteCaptionModel,
    transcribe,
    cancelSpeech,
    ttsVoices,
    synthesize,
  };
}

export type SpeechApi = ReturnType<typeof createSpeechApi>;
