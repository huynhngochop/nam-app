/**
 * B4 dính (snap) khi kéo mục trên rãnh phụ: mép mục dính vào ranh giới đoạn, cuối video, đầu phát và mép các mục khác
 * khi kéo tới gần (mặc định 8 px theo độ phóng của timeline). Thuần TS, có test ở `tests/edit-video-voiceover.test.ts`.
 */

export const SNAP_PX = 8;

export type SnapPoint = { ms: number; id?: string };

/** Mọi điểm dính: đầu mỗi đoạn, cuối video, đầu phát, hai mép của từng mục (ghi id để bỏ chính mục đang kéo). */
export function snapPoints(
  clipStarts: number[],
  totalMs: number,
  items: { id: string; startMs: number; endMs: number }[],
  playheadMs?: number,
): SnapPoint[] {
  const out: SnapPoint[] = clipStarts.map((ms) => ({ ms }));
  out.push({ ms: totalMs });
  if (playheadMs !== undefined) out.push({ ms: playheadMs });
  for (const it of items) {
    out.push({ ms: it.startMs, id: it.id });
    out.push({ ms: it.endMs, id: it.id });
  }
  return out;
}

/**
 * Độ dời đã dính: thử từng mép `edgesMs` sau khi dời `dMs`, mép nào cách một điểm dính (không thuộc `selfId`) trong
 * `thresholdMs` thì kéo độ dời cho mép đó trùng điểm (chọn điểm gần nhất). Không có điểm nào gần thì giữ `dMs`.
 */
export function snapDelta(
  edgesMs: number[],
  dMs: number,
  points: SnapPoint[],
  thresholdMs: number,
  selfId?: string,
): { dMs: number; atMs: number | null } {
  let best = thresholdMs;
  let out = dMs;
  let at: number | null = null;
  for (const e of edgesMs) {
    const moved = e + dMs;
    for (const p of points) {
      if (selfId !== undefined && p.id === selfId) continue;
      const d = Math.abs(p.ms - moved);
      if (d <= best) {
        best = d;
        out = dMs + (p.ms - moved);
        at = p.ms;
      }
    }
  }
  return { dMs: out, atMs: at };
}
