// Đọc nhạc trong máy để "Khớp nhịp nhạc": hỏi bộ máy độ dài và dạng sóng, rồi dò nhịp bằng src/beat (hàm thuần).
// Phần này gọi bộ máy gốc nên không nằm trong headless.ts.
import { detectBeats } from '../../beat';
import { engineAvailable, probe, waveform } from '../../engine';

/** Chỉ dò 100 giây đầu bài: đủ cho video ảnh; phần sau nối theo khoảng nhịp trung vị. */
export const BEAT_ANALYZE_MAX_MS = 100_000;
/** Mỗi cột sóng khoảng 25 ms (tối đa 4000 cột theo hợp đồng bộ máy). */
const BUCKET_MS = 25;

export type AnalyzedMusic = { durationMs: number; beatsMs: number[]; bpm?: number };

export class BeatSourceError extends Error {
  constructor(public code: 'noEngine' | 'badFile') {
    super(code);
  }
}

export async function analyzeMusic(uri: string): Promise<AnalyzedMusic> {
  if (!engineAvailable) throw new BeatSourceError('noEngine');
  let durationMs = 0;
  try {
    durationMs = (await probe(uri)).durationMs;
  } catch {
    throw new BeatSourceError('badFile');
  }
  if (!(durationMs > 0)) throw new BeatSourceError('badFile');
  const span = Math.min(durationMs, BEAT_ANALYZE_MAX_MS);
  const buckets = Math.max(200, Math.min(4000, Math.round(span / BUCKET_MS)));
  try {
    const wave = await waveform({ uri, trimInMs: 0, trimOutMs: span, buckets });
    const r = detectBeats(wave, { durationMs: span });
    return { durationMs, beatsMs: r.beatsMs, bpm: r.bpm ?? undefined };
  } catch {
    // Không đọc được sóng: vẫn dùng được nhạc, chỉ không khớp nhịp.
    return { durationMs, beatsMs: [] };
  }
}
