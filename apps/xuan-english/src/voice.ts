/**
 * Giọng đọc tiếng Anh bằng bộ đọc có sẵn trong máy (expo-speech): không tốn mạng, không tăng đáng kể dung lượng APK.
 * Dùng cho giám khảo Emma, câu mẫu và bài nghe của bài kiểm tra đầu vào.
 */
import * as Speech from 'expo-speech';

const LANG = { uk: 'en-GB', us: 'en-US', au: 'en-AU' } as const;
export type Accent = keyof typeof LANG;

export const voiceAvailable = () => true;

export function speak(text: string, accent: Accent, speed: 'slow' | 'exam', onDone?: () => void) {
  Speech.stop();
  Speech.speak(text, {
    language: LANG[accent],
    rate: speed === 'slow' ? 0.8 : 0.95,
    onDone,
    onStopped: onDone,
    onError: onDone,
  });
}

export function stopSpeaking() {
  Speech.stop();
}

/** Một câu trong bài nghe. `who` đổi cao độ giọng để người nghe phân biệt hai người nói. */
export type ScriptLine = { who?: 'A' | 'B'; text: string };

/**
 * Đọc cả bài nghe, từng câu nối tiếp. Trả về hàm dừng.
 * Bộ đọc của máy chỉ có một giọng chắc chắn có sẵn, nên người nói thứ hai dùng cao độ khác.
 */
export function speakScript(lines: ScriptLine[], accent: Accent, onDone: () => void): () => void {
  let stopped = false;
  const finish = () => {
    if (!stopped) onDone();
  };
  Speech.stop();
  lines.forEach((l, i) => {
    const last = i === lines.length - 1;
    Speech.speak(l.text, {
      language: LANG[accent],
      rate: 0.92,
      pitch: l.who === 'B' ? 0.85 : 1.1,
      onDone: last ? finish : undefined,
      onError: last ? finish : undefined,
    });
  });
  return () => {
    stopped = true;
    Speech.stop();
  };
}
