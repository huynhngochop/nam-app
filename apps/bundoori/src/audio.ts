/**
 * Phát giọng đọc mẫu và giọng người học.
 *
 * - Giọng mẫu là file .m4a tạo sẵn bằng Google Chirp 3 HD (scripts/tts.mjs), nằm trong gói âm thanh trên máy chủ:
 *   <EXPO_PUBLIC_BUNDOORI_AUDIO_BASE>/<loại>/<id>.m4a. Không nhúng vào APK (docs/lean-app.md mục 7).
 * - Chậm 0.7× = phát chậm, giữ cao độ.
 * - Chưa cấu hình máy chủ âm thanh → dùng giọng tổng hợp có sẵn trong máy nếu đã gắn (setFallbackVoice), không có thì báo.
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

const BASE = (process.env.EXPO_PUBLIC_BUNDOORI_AUDIO_BASE ?? '').replace(/\/$/, '');
export const audioConfigured = () => BASE.length > 0;
export const audioUrl = (path: string) => (BASE ? `${BASE}/${path}` : null);

type Fallback = { speak: (reading: string, rate: number) => void; stop: () => void };
let fallback: Fallback | null = null;
/** Gắn giọng tổng hợp trên máy (ví dụ expo-speech, ja-JP) khi thêm thư viện đó. */
export function setFallbackVoice(f: Fallback) {
  fallback = f;
}

let player: AudioPlayer | null = null;
let modeSet = false;
let queueSub: { remove: () => void } | null = null;

function clearQueue() {
  queueSub?.remove();
  queueSub = null;
}

function play(uri: string, rate: number) {
  if (!modeSet) {
    modeSet = true;
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
  }
  if (!player) player = createAudioPlayer({ uri });
  else player.replace({ uri });
  player.setPlaybackRate(rate, 'high');
  void player.seekTo(0).catch(() => undefined);
  player.play();
}

/**
 * Đọc mẫu một mục. Trả về false nếu không có cách nào phát (để màn hình báo "đang chuẩn bị giọng đọc").
 * `reading` = cách đọc kana, dùng cho giọng dự phòng.
 */
export function speak(path: string, reading: string, rate = 1): boolean {
  clearQueue();
  const url = audioUrl(path);
  if (url) {
    play(url, rate);
    return true;
  }
  if (fallback) {
    fallback.speak(reading, rate);
    return true;
  }
  return false;
}

/**
 * Phát liền nhiều mục (văn mẫu "Nghe cả bài", đọc to mỗi ngày). `gap` = nghỉ giữa hai câu tính theo
 * độ dài câu vừa phát (1.2 = chế độ đọc nhại: im lặng bằng 1,2 lần câu để người học đọc lại).
 */
export function speakQueue(items: { path: string; reading: string }[], opts: { rate?: number; gap?: number } = {}) {
  clearQueue();
  const rate = opts.rate ?? 1;
  if (!items.length) return false;
  if (!audioConfigured()) {
    if (!fallback) return false;
    fallback.speak(items.map((i) => i.reading).join('。'), rate);
    return true;
  }
  let i = 0;
  let started = Date.now();
  const next = () => {
    if (i >= items.length) {
      clearQueue();
      return;
    }
    started = Date.now();
    play(audioUrl(items[i].path)!, rate);
    i++;
  };
  next();
  queueSub =
    player?.addListener('playbackStatusUpdate', (s) => {
      if (!s.didJustFinish) return;
      const pause = (opts.gap ?? 0.3) * (Date.now() - started);
      setTimeout(next, Math.max(300, pause));
    }) ?? null;
  return true;
}

/** Phát lại file ghi âm của người học. */
export function playLocal(uri: string) {
  clearQueue();
  play(uri, 1);
}

export function stopAudio() {
  clearQueue();
  player?.pause();
  fallback?.stop();
}
