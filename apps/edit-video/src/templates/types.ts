/**
 * Định dạng template, giống nhau cho mẫu thiết kế tay và mẫu sinh tổ hợp. Mọi mã (bộ lọc, chuyển cảnh, font…)
 * trỏ vào library.ts; bộ máy video vẽ theo mã. Thời gian tính bằng mili giây.
 */
import type { Aspect } from './library';

export type SlotKind = 'photo' | 'video' | 'any';

export type TemplateSlot = {
  durationMs: number;
  /** Gợi ý loại nội dung hợp với ô (ảnh vẫn đặt được vào ô video và ngược lại). */
  kind: SlotKind;
  motion: string;
  filter: string;
  /** Chuyển cảnh sang ô kế tiếp, nằm giữa điểm cắt. Ô cuối không có. */
  transition?: { id: string; durationMs: number };
};

export type TextRole = 'title' | 'caption' | 'ending';

export type TemplateText = {
  role: TextRole;
  /** Chữ mẫu; người dùng thay bằng chữ của mình. */
  text: string;
  /** Hiện từ đầu ô `fromSlot` đến hết ô `toSlot` (tính cả hai). */
  fromSlot: number;
  toSlot: number;
  font: string;
  anim: string;
  layout: string;
};

export type TemplateDef = {
  /** `h-001` cho mẫu tay, `g1-12345` cho mẫu sinh (phiên bản bộ sinh + số thứ tự). */
  id: string;
  name: string;
  source: 'hand' | 'gen';
  theme: string;
  mood: string;
  aspect: Aspect;
  palette: string;
  bpm: number;
  tags: string[];
  slots: TemplateSlot[];
  texts: TemplateText[];
  durationMs: number;
};

/** Thông tin nhẹ để vẽ ô xem trước trong lưới template (không cần dựng video). */
export type TemplateCard = {
  id: string;
  name: string;
  featured: boolean;
  theme: string;
  themeName: string;
  mood: string;
  moodName: string;
  aspect: Aspect;
  slotCount: number;
  durationMs: number;
  /** Màu nền, màu chữ, màu nhấn, màu viền. */
  colors: { bg: string; fg: string; accent: string; stroke: string };
  title: string;
  font: string;
};
