/**
 * Báo cáo nội dung AI có vấn đề. Lưu vào hàng chờ trên máy (`outbox` của @nam/core, loại 'ai-report'); chỉ gửi đi khi
 * app có máy chủ (EXPO_PUBLIC_API_BASE_URL) và có nơi gọi `flush`. Không gửi kèm ảnh: chỉ công cụ, lý do, ghi chú.
 */
import { createOutbox } from '@nam/core';
import type { AiKind } from './types';

export type ReportReason = 'not-consented' | 'impersonation' | 'sexual' | 'bullying' | 'bad-result' | 'other';

export const REPORT_REASONS: readonly ReportReason[] = [
  'not-consented',
  'impersonation',
  'sexual',
  'bullying',
  'bad-result',
  'other',
];

export interface AiReport {
  tool: AiKind | 'unknown';
  reason: ReportReason;
  note: string;
  at: number;
}

export const NOTE_MAX = 500;

/** Kiểm tra và làm gọn báo cáo trước khi lưu. Trả null nếu không hợp lệ. */
export function makeReport(
  tool: string | undefined,
  reason: string | undefined,
  note: string,
  now: number,
): AiReport | null {
  if (!reason || !(REPORT_REASONS as readonly string[]).includes(reason)) return null;
  const known = ['face-swap', 'costume', 'remove-bg', 'cartoon', 'photo-3d', 'style', 'enhance'];
  return {
    tool: tool && known.includes(tool) ? (tool as AiKind) : 'unknown',
    reason: reason as ReportReason,
    note: note.trim().slice(0, NOTE_MAX),
    at: now,
  };
}

// Báo cáo luôn được giữ lại (kể cả khi chưa có máy chủ) để gửi khi có.
const outbox = createOutbox('ev-ai-report', () => true);

export function submitReport(r: AiReport): void {
  outbox.getState().enqueue('ai-report', r);
}
