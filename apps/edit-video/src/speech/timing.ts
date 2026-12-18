/**
 * Đổi thời gian giữa file âm thanh ghép (đầu vào Whisper) và timeline dự án. File thuần, có test.
 *
 * Native ghép tiếng các clip lớp chính thành một file PCM, theo thứ tự timeline, ở tốc độ GỐC (Whisper nghe tiếng đã
 * tua nhanh/chậm rất kém). Đoạn i chiếm đúng [bufStartMs, bufEndMs) trong file. Một thời điểm t trong file đổi về dự
 * án bằng: projectStartMs + (t − bufStartMs) / speed.
 */
import { clipDurationMs, clipSpeed, clipStartsMs } from '../engine/timeline';
import type { Project } from '../engine/types';

export interface AudioSegment {
  clipId: string;
  uri: string;
  /** Đoạn trong file gốc, ms (số nguyên). */
  fromMs: number;
  toMs: number;
  speed: number;
  /** Vị trí clip trên timeline dự án. */
  projectStartMs: number;
  projectEndMs: number;
  /** Vị trí đoạn trong file PCM ghép, ms. */
  bufStartMs: number;
  bufEndMs: number;
}

export interface AudioPlan {
  segments: AudioSegment[];
  /** Độ dài file PCM ghép, ms. */
  totalMs: number;
}

/** Đoạn quá ngắn thì bỏ (không đủ để nhận ra chữ nào). */
export const MIN_SEGMENT_MS = 200;

/**
 * Lập danh sách đoạn tiếng cần nhận: chỉ clip video của lớp chính, đúng phần đã cắt, bỏ clip tắt tiếng (volume 0) và
 * clip phát ngược. Ảnh không có tiếng.
 */
export function planAudio(project: Pick<Project, 'main'>): AudioPlan {
  const starts = clipStartsMs(project);
  const segments: AudioSegment[] = [];
  let buf = 0;
  project.main.forEach((clip, i) => {
    if (clip.type !== 'video') return;
    if ((clip.volume ?? 1) <= 0 || clip.reverse) return;
    const fromMs = Math.max(0, Math.round(clip.trimInMs ?? 0));
    const toMs = Math.round(clip.trimOutMs);
    if (toMs - fromMs < MIN_SEGMENT_MS) return;
    const len = toMs - fromMs;
    segments.push({
      clipId: clip.id,
      uri: clip.uri,
      fromMs,
      toMs,
      speed: clipSpeed(clip),
      projectStartMs: starts[i],
      projectEndMs: starts[i] + clipDurationMs(clip),
      bufStartMs: buf,
      bufEndMs: buf + len,
    });
    buf += len;
  });
  return { segments, totalMs: buf };
}

/** Chỉ số đoạn chứa thời điểm `t` của file ghép (tìm nhị phân). Ngoài phạm vi thì lấy đoạn gần nhất. */
export function segmentIndexAt(plan: AudioPlan, t: number): number {
  const s = plan.segments;
  if (s.length === 0) return -1;
  let lo = 0;
  let hi = s.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (s[mid].bufStartMs <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function toProject(seg: AudioSegment, t: number): number {
  const local = Math.min(Math.max(t, seg.bufStartMs), seg.bufEndMs) - seg.bufStartMs;
  const p = seg.projectStartMs + local / seg.speed;
  return Math.round(Math.min(Math.max(p, seg.projectStartMs), seg.projectEndMs));
}

/** Đổi một thời điểm trong file ghép sang timeline dự án. */
export function bufferToProjectMs(plan: AudioPlan, t: number): number {
  const i = segmentIndexAt(plan, t);
  if (i < 0) return 0;
  return toProject(plan.segments[i], t);
}

/**
 * Đổi khoảng [t0, t1) của file ghép sang dự án. Cả khoảng lấy theo đoạn chứa t0: chữ nào vắt qua chỗ nối hai clip thì
 * bị cắt ở cuối clip đầu (phần sau đã bị cắt khỏi video).
 */
export function bufferRangeToProject(plan: AudioPlan, t0: number, t1: number): { startMs: number; endMs: number } {
  const i = segmentIndexAt(plan, t0);
  if (i < 0) return { startMs: 0, endMs: 0 };
  const seg = plan.segments[i];
  const startMs = toProject(seg, t0);
  const endMs = Math.max(startMs, toProject(seg, Math.max(t0, t1)));
  return { startMs, endMs };
}
