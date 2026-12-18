/**
 * Kết quả AI gắn nhãn ảnh sự kiện → sự kiện đã tinh chỉnh (hàm thuần, kiểm thử được).
 * - Camera chỉ báo "chuyển động" mà AI thấy người/xe/gói hàng/vật nuôi: đổi loại cho đúng.
 * - Camera báo "chuyển động" mà AI không thấy gì rõ (lá cây, bóng, mưa): vẫn lưu nhưng KHÔNG báo (báo động giả).
 * - Camera đã báo người/xe: giữ loại của camera, chỉ thêm nhãn.
 */
import type { CamEvent, EventKind } from '../types';

export type AiLabel = { kind: 'person' | 'vehicle' | 'package' | 'animal' | 'none'; label: string };

const KINDS: AiLabel['kind'][] = ['person', 'vehicle', 'package', 'animal', 'none'];

export function parseAiLabel(r: unknown): AiLabel | null {
  if (!r || typeof r !== 'object') return null;
  const o = r as Record<string, unknown>;
  const kind = KINDS.includes(o.kind as AiLabel['kind']) ? (o.kind as AiLabel['kind']) : null;
  if (!kind) return null;
  const label = typeof o.label === 'string' ? o.label.replace(/\s+/g, ' ').trim().slice(0, 40) : '';
  return { kind, label };
}

export function applyAiLabel(ev: CamEvent, ai: AiLabel | null): { event: CamEvent; falseAlarm: boolean } {
  if (!ai) return { event: ev, falseAlarm: false };
  if (ev.kind === 'motion') {
    if (ai.kind === 'none') return { event: { ...ev, label: 'Không thấy gì rõ' }, falseAlarm: true };
    return { event: { ...ev, kind: ai.kind as EventKind, label: ai.label || ev.label }, falseAlarm: false };
  }
  return { event: { ...ev, label: ai.label || ev.label }, falseAlarm: false };
}
