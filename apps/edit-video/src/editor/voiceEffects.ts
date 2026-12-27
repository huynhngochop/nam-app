/** E6 hiệu ứng giọng cho rãnh âm thanh (bộ máy: VoiceFxProcessor). Đổi cao độ giữ nguyên độ dài. */
import type { VoiceEffect } from '../engine/types';

export const VOICE_EFFECTS: { id: VoiceEffect; name: string }[] = [
  { id: 'denoise', name: 'Giảm ồn' },
  { id: 'chipmunk', name: 'Sóc chuột' },
  { id: 'deep', name: 'Trầm' },
  { id: 'robot', name: 'Rô bốt' },
  { id: 'echo', name: 'Vang' },
  { id: 'radio', name: 'Bộ đàm' },
];

export const VOICE_EFFECT_IDS = new Set<string>(VOICE_EFFECTS.map((v) => v.id));
