/**
 * Đọc chữ bằng giọng có sẵn trong máy (expo-speech): không cần file âm thanh, không cần mạng
 * khi máy đã có giọng tiếng Anh / tiếng Nhật. Thêm vào APK chỉ vài chục KB.
 */
import * as Speech from 'expo-speech';

let current = 0;

export function say(text: string, lang: string, opts: { slow?: boolean; onDone?: () => void } = {}) {
  const id = ++current;
  Speech.stop();
  Speech.speak(text, {
    language: lang,
    rate: opts.slow ? 0.6 : 0.9,
    pitch: 1.1,
    onDone: () => {
      if (id === current) opts.onDone?.();
    },
  });
}

export function hush() {
  current++;
  Speech.stop();
}

/** Lời Việt (lời dẫn cho bé chưa biết đọc). */
export function sayVi(text: string) {
  say(text, 'vi-VN');
}
