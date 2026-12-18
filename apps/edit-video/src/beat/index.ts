/**
 * Dò nhịp nhạc từ dạng sóng (`waveform()` của bộ máy video: biên độ đỉnh mỗi cột, 0..1). Hàm thuần, không gọi
 * React Native, chạy được trong test Node và tác vụ nền.
 *
 * Cách làm (đủ nhẹ để chạy trên luồng JS với 4000 cột trong vài mili giây):
 * 1. Đường "khởi phát" (onset): độ tăng năng lượng giữa hai cột liền nhau, nén log để nhạc nhỏ vẫn thấy nhịp.
 * 2. Ngưỡng thích nghi: trung bình + k × độ lệch chuẩn trong cửa sổ trượt quanh mỗi cột, chọn đỉnh cục bộ vượt ngưỡng.
 * 3. Nhịp độ (BPM): tự tương quan của đường khởi phát trong khoảng 60..180 BPM, ưu tiên nhẹ quanh 120 BPM để tránh
 *    nhầm gấp đôi/gấp nửa, nội suy parabol để lấy chu kỳ lẻ cột.
 * 4. Mốc nhịp: tìm pha khớp nhất với chu kỳ, rồi đi theo chu kỳ và hút vào đỉnh khởi phát gần nhất (±15% chu kỳ).
 */

export type BeatOptions = {
  /** Độ dài đoạn nhạc mà dạng sóng phủ, ms. Mỗi cột dài durationMs / số cột. */
  durationMs: number;
  /** Đoạn sóng bắt đầu từ mốc này trong file nhạc (trimInMs của yêu cầu waveform), ms. Mặc định 0. */
  startMs?: number;
  minBpm?: number;
  maxBpm?: number;
};

export type BeatResult = {
  /** Mốc nhịp trong file nhạc, ms, tăng dần. Rỗng nếu không thấy nhịp rõ. */
  beatsMs: number[];
  /** Nhịp độ ước lượng; null nếu nhạc không có nhịp rõ (im lặng, nói chuyện...). */
  bpm: number | null;
  /** Các điểm khởi phát (tiếng trống, nốt mạnh), ms. */
  onsetsMs: number[];
  /** Độ tin cậy 0..1 của nhịp độ (đỉnh tự tương quan so với năng lượng). */
  confidence: number;
};

const EMPTY: BeatResult = { beatsMs: [], bpm: null, onsetsMs: [], confidence: 0 };

/** Đường khởi phát: độ tăng năng lượng (nén log) giữa hai cột liền nhau, không âm. Phần tử đầu = 0. */
export function onsetEnvelope(wave: readonly number[]): number[] {
  const n = wave.length;
  const out = new Array<number>(n).fill(0);
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, Math.min(1, Number.isFinite(wave[i]) ? wave[i] : 0));
    // Năng lượng ~ biên độ²; log(1 + 100·e) nén dải động để đoạn nhỏ vẫn có nhịp.
    const e = Math.log1p(100 * a * a);
    if (i > 0) out[i] = Math.max(0, e - prev);
    prev = e;
  }
  return out;
}

/** Ngưỡng thích nghi: trung bình + k·độ lệch chuẩn trong cửa sổ ±half cột. Tính bằng tổng tích luỹ, O(n). */
export function adaptiveThreshold(env: readonly number[], half: number, k = 1): number[] {
  const n = env.length;
  const s1 = new Float64Array(n + 1);
  const s2 = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    s1[i + 1] = s1[i] + env[i];
    s2[i + 1] = s2[i] + env[i] * env[i];
  }
  let max = 0;
  for (const v of env) if (v > max) max = v;
  const floor = max * 0.08;
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - half);
    const b = Math.min(n, i + half + 1);
    const m = (s1[b] - s1[a]) / (b - a);
    const v = Math.max(0, (s2[b] - s2[a]) / (b - a) - m * m);
    out[i] = Math.max(floor, m + k * Math.sqrt(v));
  }
  return out;
}

/** Chỉ số các đỉnh cục bộ vượt ngưỡng, cách nhau ít nhất minGap cột (giữ đỉnh mạnh hơn). */
export function pickPeaks(env: readonly number[], thr: readonly number[], minGap: number): number[] {
  const peaks: number[] = [];
  for (let i = 1; i < env.length - 1; i++) {
    const v = env[i];
    if (v <= thr[i] || v < env[i - 1] || v < env[i + 1]) continue;
    const last = peaks[peaks.length - 1];
    if (last !== undefined && i - last < minGap) {
      if (v > env[last]) peaks[peaks.length - 1] = i;
      continue;
    }
    peaks.push(i);
  }
  return peaks;
}

/**
 * Chu kỳ nhịp (tính bằng cột, có phần lẻ) bằng tự tương quan của đường khởi phát. Trả null khi tín hiệu phẳng.
 */
export function estimatePeriod(
  env: readonly number[],
  bucketMs: number,
  minBpm = 60,
  maxBpm = 180,
): { period: number; confidence: number } | null {
  const n = env.length;
  if (n < 8 || !(bucketMs > 0)) return null;
  let mean = 0;
  for (const v of env) mean += v;
  mean /= n;
  const x = env.map((v) => v - mean);
  let energy = 0;
  for (const v of x) energy += v * v;
  if (energy <= 1e-9) return null;
  const minLag = Math.max(2, Math.floor(60000 / maxBpm / bucketMs));
  const maxLag = Math.min(n - 2, Math.ceil(60000 / minBpm / bucketMs));
  if (maxLag <= minLag) return null;
  const ac = (lag: number) => {
    let s = 0;
    for (let i = lag; i < n; i++) s += x[i] * x[i - lag];
    // Chuẩn hoá theo số cặp để chu kỳ dài không bị thiệt.
    return s / (n - lag);
  };
  const vals = new Map<number, number>();
  const get = (lag: number) => {
    let v = vals.get(lag);
    if (v === undefined) {
      v = ac(lag);
      vals.set(lag, v);
    }
    return v;
  };
  const prior = 500 / bucketMs; // 120 BPM
  let best = -1;
  let bestScore = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    // Cộng thêm chu kỳ gấp đôi: nhạc có nhịp thật thì lặp lại ở 2 chu kỳ, còn tiếng đàn móc thì không.
    const v = get(lag) + 0.5 * (2 * lag < n - 1 ? get(2 * lag) : 0);
    const w = Math.exp(-0.5 * (Math.log2(lag / prior) / 1.2) ** 2);
    const score = v * w;
    if (score > bestScore) {
      bestScore = score;
      best = lag;
    }
  }
  const peak = get(best);
  if (best < 0 || peak <= 0) return null;
  // Nội suy parabol quanh đỉnh để lấy chu kỳ lẻ cột (cột 25 ms mà không nội suy thì sai tới 5%).
  let period = best;
  if (best > minLag && best < maxLag) {
    const a = get(best - 1);
    const c = get(best + 1);
    const d = a - 2 * peak + c;
    if (d < 0) period = best + Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / d));
  }
  const confidence = Math.max(0, Math.min(1, peak / (energy / n)));
  return { period, confidence };
}

/** Mốc nhịp (chỉ số cột, có phần lẻ) theo chu kỳ, hút vào đỉnh khởi phát gần nhất. */
export function trackBeats(env: readonly number[], period: number): number[] {
  const n = env.length;
  if (!(period >= 1) || n < 2) return [];
  const at = (f: number) => {
    const i = Math.round(f);
    return i >= 0 && i < n ? env[i] : 0;
  };
  const tol = Math.max(1, Math.round(period * 0.08));
  const near = (f: number) => {
    let m = 0;
    for (let d = -tol; d <= tol; d++) m = Math.max(m, at(f + d));
    return m;
  };
  // Pha: điểm bắt đầu trong chu kỳ đầu khớp nhiều đỉnh nhất. Chỉ xét 8 chu kỳ đầu: chu kỳ ước lượng lệch chút ít
  // thì đi xa sẽ lệch pha, phần sau do bước hút vào đỉnh sửa dần.
  const span = Math.min(n, period * 8);
  let phase = 0;
  let bestScore = -1;
  for (let p = 0; p < period; p += 0.5) {
    let s = 0;
    for (let f = p; f < span; f += period) s += near(f);
    if (s > bestScore) {
      bestScore = s;
      phase = p;
    }
  }
  let mean = 0;
  for (const v of env) mean += v;
  mean /= n;
  const win = Math.max(1, Math.round(period * 0.15));
  const beats: number[] = [];
  let f = phase;
  while (f < n) {
    // Hút vào đỉnh mạnh nhất trong ±15% chu kỳ, nếu đủ rõ; không thì giữ đúng chu kỳ.
    let bi = -1;
    let bv = mean * 1.5;
    const c = Math.round(f);
    for (let i = Math.max(0, c - win); i <= Math.min(n - 1, c + win); i++)
      if (env[i] > bv) {
        bv = env[i];
        bi = i;
      }
    const pos = bi >= 0 ? 0.15 * f + 0.85 * bi : f;
    if (!beats.length || pos - beats[beats.length - 1] >= period * 0.5) beats.push(pos);
    f = pos + period;
  }
  return beats;
}

/**
 * Dò nhịp từ dạng sóng. `wave` là kết quả `waveform({ uri, trimInMs, trimOutMs, buckets })`, opts.durationMs là
 * trimOut − trimIn (độ dài đoạn sóng phủ), opts.startMs là trimIn.
 */
export function detectBeats(wave: readonly number[], opts: BeatOptions): BeatResult {
  const n = wave.length;
  if (n < 16 || !(opts.durationMs > 0)) return EMPTY;
  const bucketMs = opts.durationMs / n;
  const start = opts.startMs ?? 0;
  const env = onsetEnvelope(wave);
  const thr = adaptiveThreshold(env, Math.max(2, Math.round(400 / bucketMs)), 1);
  const peaks = pickPeaks(env, thr, Math.max(1, Math.round(100 / bucketMs)));
  const onsetsMs = peaks.map((i) => Math.round(start + i * bucketMs));
  const est = estimatePeriod(env, bucketMs, opts.minBpm, opts.maxBpm);
  // Cần ít nhất vài điểm khởi phát và tự tương quan đủ rõ mới coi là có nhịp.
  if (!est || peaks.length < 4 || est.confidence < 0.08) return { ...EMPTY, onsetsMs };
  const beats = trackBeats(env, est.period);
  const beatsMs = beats.map((f) => Math.round(start + f * bucketMs));
  // Nhịp độ tính lại từ mốc đã khớp (bình phương tối thiểu theo số thứ tự nhịp): chính xác hơn chu kỳ lẻ cột.
  const bpm = Math.round(600000 / (fitStep(beats) * bucketMs)) / 10;
  return { beatsMs, bpm, onsetsMs, confidence: Math.round(est.confidence * 100) / 100 };
}

/** Bước đều khớp nhất với dãy mốc (độ dốc hồi quy tuyến tính của mốc theo số thứ tự). */
function fitStep(xs: readonly number[]): number {
  const n = xs.length;
  if (n < 2) return 1;
  const mi = (n - 1) / 2;
  let mx = 0;
  for (const x of xs) mx += x;
  mx /= n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - mi) * (xs[i] - mx);
    den += (i - mi) ** 2;
  }
  return num / den;
}

/** Khoảng nhịp trung vị (ms), bền với mốc lỗi. */
export function medianGap(beatsMs: readonly number[], fallback = 500): number {
  if (beatsMs.length < 2) return fallback;
  const gaps = beatsMs.slice(1).map((b, i) => b - beatsMs[i]);
  gaps.sort((a, b) => a - b);
  return gaps[gaps.length >> 1] || fallback;
}

/**
 * Khớp thời lượng các đoạn (ảnh) vào nhịp: điểm cắt giữa hai đoạn được hút vào mốc nhịp gần nhất, mỗi đoạn dài ít
 * nhất minMs. Nhịp hết trước khi đủ đoạn thì nối thêm theo khoảng nhịp trung vị. Mốc nhịp đầu là giây 0 của video,
 * nên nhạc cần bắt đầu từ `startMs` trong file.
 */
export function snapDurationsToBeats(
  durations: readonly number[],
  beatsMs: readonly number[],
  opts: { minMs?: number; maxMs?: number } = {},
): { durations: number[]; startMs: number } {
  const minMs = opts.minMs ?? 500;
  const maxMs = opts.maxMs ?? Infinity;
  const beats = beatsMs.filter((b) => Number.isFinite(b) && b >= 0).sort((a, b) => a - b);
  if (!durations.length) return { durations: [], startMs: 0 };
  if (!beats.length) return { durations: durations.map((d) => Math.round(d)), startMs: 0 };
  const startMs = beats[0];
  const rel = beats.map((b) => b - startMs);
  const gap = medianGap(rel);
  const need = durations.reduce((s, d) => s + d, 0) + gap * 2 + minMs;
  while (rel[rel.length - 1] < need) rel.push(rel[rel.length - 1] + gap);
  const out: number[] = [];
  let cut = 0; // điểm cắt trước (đã khớp nhịp)
  let ideal = 0; // điểm cắt lý tưởng (cộng dồn thời lượng gốc), để sai số không dồn lại
  let j = 0;
  for (const d of durations) {
    ideal += d;
    // Mốc nhịp nhỏ nhất thoả độ dài tối thiểu.
    while (j < rel.length && rel[j] - cut < minMs - 0.5) j++;
    let k = j;
    // Chọn mốc gần điểm cắt lý tưởng nhất (không vượt maxMs nếu còn mốc hợp lệ).
    while (k + 1 < rel.length && Math.abs(rel[k + 1] - ideal) <= Math.abs(rel[k] - ideal) && rel[k + 1] - cut <= maxMs)
      k++;
    const next = rel[Math.min(k, rel.length - 1)];
    out.push(Math.round(next - cut));
    cut = next;
    j = k + 1;
  }
  return { durations: out, startMs: Math.round(startMs) };
}
