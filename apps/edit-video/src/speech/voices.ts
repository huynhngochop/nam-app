/** Sắp và đặt tên giọng đọc của máy: tiếng Việt trước, rồi tiếng Anh, rồi ngôn ngữ khác. File thuần, có test. */
import { speech } from '../i18n/speech';
import type { TtsVoice } from './types';

export interface RawVoice {
  id: string;
  name: string;
  language: string;
  quality?: number;
}

function rank(language: string): number {
  const base = language.toLowerCase().split(/[-_]/)[0];
  if (base === 'vi') return 0;
  if (base === 'en') return 1;
  return 2;
}

export function sortVoices(raw: readonly RawVoice[]): TtsVoice[] {
  const sorted = [...raw]
    .filter((v) => v && typeof v.id === 'string' && v.id.length > 0)
    .sort(
      (a, b) =>
        rank(a.language) - rank(b.language) ||
        a.language.localeCompare(b.language) ||
        (b.quality ?? 0) - (a.quality ?? 0) ||
        a.id.localeCompare(b.id),
    );
  const counter = new Map<string, number>();
  return sorted.map((v) => {
    const n = (counter.get(v.language) ?? 0) + 1;
    counter.set(v.language, n);
    return {
      id: v.id,
      name: speech.tts.voiceName(v.language, n, v.quality),
      language: v.language,
      ...(v.quality !== undefined ? { quality: v.quality } : {}),
    };
  });
}

export function hasVietnameseVoice(voices: readonly TtsVoice[]): boolean {
  return voices.some((v) => rank(v.language) === 0);
}
