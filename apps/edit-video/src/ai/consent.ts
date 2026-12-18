/**
 * Đồng ý trước khi dùng khuôn mặt (thay mặt, hoá thân). Hàm thuần, kiểm thử được; trạng thái lưu ở `store.ts`.
 * Đổi nội dung cam kết thì tăng CONSENT_VERSION để người dùng đồng ý lại.
 */
import type { AiKind } from './types';

export const CONSENT_VERSION = 1;

/** Công cụ dùng khuôn mặt của một người cụ thể. */
export const FACE_TOOLS: readonly AiKind[] = ['face-swap', 'costume'];

export interface ConsentRecord {
  version: number;
  /** Lúc đồng ý (ms, giờ máy). */
  at: number;
}

export function isFaceTool(tool: AiKind): boolean {
  return FACE_TOOLS.includes(tool);
}

/** Cần hiện màn đồng ý trước khi mở công cụ này không. */
export function needsConsent(tool: AiKind, consent: ConsentRecord | null | undefined): boolean {
  if (!isFaceTool(tool)) return false;
  return !consent || consent.version < CONSENT_VERSION || !(consent.at > 0);
}

/** Chỉ cho đồng ý khi đã tích đủ mọi ô cam kết. */
export function canAccept(checked: readonly boolean[], total: number): boolean {
  return checked.length === total && checked.every(Boolean);
}

/** Đường dẫn an toàn để quay lại sau màn đồng ý: chỉ nhận màn công cụ AI, còn lại về tab AI. */
export function safeNext(next: string | undefined | null): string {
  return next && /^\/ai\/(face-swap|costume)(\?[\w=&%-]*)?$/.test(next) ? next : '/ai';
}
