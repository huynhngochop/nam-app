/** Lỗi có mã ổn định của công cụ AI (native ném mã, JS dịch ra lời ở src/i18n/ai.ts). Không phụ thuộc native. */

export type AiErrorCode =
  | 'UNAVAILABLE'
  | 'MODEL_NOT_READY'
  | 'MODEL_DOWNLOAD_FAILED'
  | 'NO_FACE'
  | 'NO_FACE_SOURCE'
  | 'NO_FACE_TARGET'
  | 'NO_SUBJECT'
  | 'BAD_IMAGE'
  | 'BAD_VIDEO'
  | 'BAD_STYLE'
  | 'CANCELLED'
  | 'OUT_OF_MEMORY'
  | 'UNKNOWN';

export const AI_ERROR_CODES: readonly AiErrorCode[] = [
  'UNAVAILABLE',
  'MODEL_NOT_READY',
  'MODEL_DOWNLOAD_FAILED',
  'NO_FACE',
  'NO_FACE_SOURCE',
  'NO_FACE_TARGET',
  'NO_SUBJECT',
  'BAD_IMAGE',
  'BAD_VIDEO',
  'BAD_STYLE',
  'CANCELLED',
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
  const code = (AI_ERROR_CODES as readonly string[]).includes(raw) ? (raw as AiErrorCode) : 'UNKNOWN';
  return new AiError(code, err?.message ?? String(e));
}
