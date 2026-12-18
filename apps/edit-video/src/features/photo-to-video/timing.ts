// Chia thời lượng cho từng ảnh: đều nhau, theo tổng độ dài, hoặc cắt đúng nhịp nhạc.
import { snapDurationsToBeats } from '../../beat';

export type TimingOption =
  | { mode: 'perPhoto'; perPhotoMs: number }
  | { mode: 'total'; totalMs: number }
  /** Cắt ảnh đúng nhịp. beatsMs: mốc nhịp trong file nhạc; thiếu thì suy từ bpm. */
  | { mode: 'beats'; beatsMs?: number[]; bpm?: number; targetMs?: number }
  /**
   * "Khớp nhịp nhạc": giữ độ dài người dùng chọn cho mỗi ảnh nhưng hút điểm chuyển ảnh vào mốc nhịp gần nhất
   * (mốc dò từ dạng sóng bằng `src/beat`). Thiếu mốc thì suy từ bpm; không có cả hai thì như perPhoto.
   */
  | { mode: 'snap'; perPhotoMs: number; beatsMs?: number[]; bpm?: number };

export interface TimingPlan {
  /** Độ dài từng ảnh. */
  durations: number[];
  /** Nhạc bắt đầu từ mốc này trong file, để nhịp đầu rơi đúng giây 0 của video. */
  musicStartMs: number;
}

export const MIN_PHOTO_MS = 500;
export const MAX_PHOTO_MS = 10000;

const clampMs = (v: number) => Math.round(Math.min(MAX_PHOTO_MS, Math.max(MIN_PHOTO_MS, v)));

/** Dãy nhịp đủ dài cho `needMs`, nối thêm theo khoảng nhịp cuối (hoặc bpm) khi nhạc đã hết mốc. */
export function extendBeats(beatsMs: number[] | undefined, bpm: number | undefined, needMs: number): number[] {
  const beats = (beatsMs ?? []).filter((b) => Number.isFinite(b) && b >= 0).sort((a, b) => a - b);
  const fromBpm = bpm && bpm > 30 && bpm < 300 ? 60000 / bpm : undefined;
  let step = fromBpm ?? 500;
  if (beats.length >= 2) {
    // Khoảng nhịp trung vị: bền với mốc nhịp lỗi.
    const gaps = beats.slice(1).map((b, i) => b - beats[i]);
    gaps.sort((a, b) => a - b);
    step = gaps[gaps.length >> 1] || step;
  }
  if (!beats.length) beats.push(0);
  const start = beats[0];
  while (beats[beats.length - 1] - start < needMs) beats.push(beats[beats.length - 1] + step);
  return beats;
}

export function planTiming(count: number, opt: TimingOption): TimingPlan {
  if (count <= 0) return { durations: [], musicStartMs: 0 };
  if (opt.mode === 'perPhoto') return { durations: Array(count).fill(clampMs(opt.perPhotoMs)), musicStartMs: 0 };
  if (opt.mode === 'snap') {
    const each = clampMs(opt.perPhotoMs);
    const hasBeats = !!opt.beatsMs?.some((b) => Number.isFinite(b) && b >= 0);
    if (!hasBeats && !(opt.bpm && opt.bpm > 30 && opt.bpm < 300))
      return { durations: Array(count).fill(each), musicStartMs: 0 };
    const beats = hasBeats ? opt.beatsMs! : extendBeats(undefined, opt.bpm, each * (count + 1));
    const r = snapDurationsToBeats(Array(count).fill(each), beats, { minMs: MIN_PHOTO_MS, maxMs: MAX_PHOTO_MS });
    return { durations: r.durations.map(clampMs), musicStartMs: r.startMs };
  }
  if (opt.mode === 'total') {
    // Chia đều, dồn phần lẻ vào các ảnh đầu để tổng khớp đúng.
    const each = clampMs(opt.totalMs / count);
    const durations = Array(count).fill(each);
    if (each > MIN_PHOTO_MS && each < MAX_PHOTO_MS) {
      let rest = Math.round(opt.totalMs) - each * count;
      for (let i = 0; rest !== 0 && i < count * 2; i++) {
        const d = rest > 0 ? 1 : -1;
        durations[i % count] += d;
        rest -= d;
      }
    }
    return { durations, musicStartMs: 0 };
  }
  // Theo nhịp: số nhịp mỗi ảnh để ảnh dài gần targetMs (mặc định 2 giây), tối thiểu MIN_PHOTO_MS.
  const target = opt.targetMs ?? 2000;
  const probe = extendBeats(opt.beatsMs, opt.bpm, target * 4);
  const beatMs = (probe[probe.length - 1] - probe[0]) / Math.max(1, probe.length - 1);
  let per = Math.max(1, Math.round(target / beatMs));
  while (per * beatMs < MIN_PHOTO_MS) per++;
  const beats = extendBeats(opt.beatsMs, opt.bpm, per * beatMs * (count + 1));
  const start = beats[0];
  const durations: number[] = [];
  for (let i = 0; i < count; i++) {
    const a = beats[Math.min(i * per, beats.length - 1)] - start;
    const b = beats[Math.min((i + 1) * per, beats.length - 1)] - start;
    durations.push(Math.max(MIN_PHOTO_MS, Math.round(b - a)));
  }
  return { durations, musicStartMs: Math.round(start) };
}
