import { Platform } from 'react-native';
import * as Speech from 'expo-speech';

/**
 * Giọng đọc hướng dẫn bằng bộ đọc có sẵn trên máy (không thêm dung lượng, chạy không cần mạng nếu máy có giọng Việt).
 * Android cần mã `vi`, iPhone cần `vi-VN` (xem ghi chú ở Thành Tâm). Máy không có giọng Việt thì im lặng, chữ vẫn hiện.
 */
type V = { identifier: string; language?: string; quality?: string };
let voice: Promise<string | undefined> | null = null;

function pick(voices: V[]) {
  const vi = voices.filter((v) => (v.language ?? '').toLowerCase().replace('_', '-').startsWith('vi'));
  const score = (v: V) => (/network/i.test(v.identifier) ? 0 : 2) + (v.quality === 'Enhanced' ? 1 : 0);
  return vi.sort((a, b) => score(b) - score(a))[0]?.identifier;
}

export async function speak(text: string) {
  voice ??= Speech.getAvailableVoicesAsync()
    .then((v) => pick(v as V[]))
    .catch(() => undefined);
  const id = await voice;
  Speech.stop();
  Speech.speak(text, { language: Platform.OS === 'android' ? 'vi' : 'vi-VN', voice: id, rate: 0.9 });
}

export function stopSpeaking() {
  Speech.stop();
}
