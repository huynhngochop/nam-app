/**
 * Đợt 4 (thước đo CapCut, `CAPCUT-PARITY.md`): thao tác thuần, có test ở `tests/edit-video-voiceover.test.ts`.
 * - B10 tách tiếng: tiếng của một đoạn video thành rãnh âm thanh riêng, đoạn video tắt tiếng.
 * - E3 hiệu ứng âm thanh: rãnh 'sfx' tại đầu phát.
 */
import { MIN_CLIP_MS } from '../engine/catalog';
import { clipStartsMs } from '../engine/timeline';
import type { AudioClip, Project, VideoClip } from '../engine/types';
import { metaOf } from './model';
import { projectMs } from './ops';

const touch = (p: Project, now: number): Project => ({ ...p, updatedAt: now });

/** Đoạn video tách tiếng được không: có tiếng, tốc độ 1x, không đảo ngược (rãnh âm thanh không có tốc độ hay đảo). */
export function canDetachAudio(p: Project, clipId: string): boolean {
  const c = p.main.find((x) => x.id === clipId);
  return (
    !!c &&
    c.type === 'video' &&
    !c.reverse &&
    (c.speed ?? 1) === 1 &&
    (c.volume ?? 1) > 0 &&
    c.trimOutMs > (c.trimInMs ?? 0)
  );
}

/** Số thứ tự cho tên rãnh "Tiếng video N", không trùng số đã có. */
function nextTitle(p: Project): string {
  const titles = metaOf(p).audioTitles ?? {};
  let max = 0;
  for (const a of p.audio ?? []) {
    const m = /^Tiếng video (\d+)$/.exec(titles[a.id] ?? '');
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `Tiếng video ${max + 1}`;
}

/**
 * Tách tiếng (B10): thêm một rãnh âm thanh lấy tiếng của chính file video, đúng chỗ và đúng đoạn cắt của đoạn đó, giữ
 * âm lượng và mờ dần; đoạn video thành tắt tiếng. Sau đó kéo, cắt, đổi âm lượng rãnh tiếng như nhạc. Không tách được
 * (xem `canDetachAudio`) thì trả dự án cũ.
 */
export function detachAudio(p: Project, clipId: string, audioId: string, now: number): Project {
  if (!canDetachAudio(p, clipId)) return p;
  const i = p.main.findIndex((x) => x.id === clipId);
  const c = p.main[i] as VideoClip;
  const startMs = clipStartsMs(p)[i] ?? 0;
  const a: AudioClip = {
    id: audioId,
    uri: c.uri,
    startMs,
    trimInMs: c.trimInMs ?? 0,
    trimOutMs: c.trimOutMs,
    volume: c.volume ?? 1,
  };
  if (c.audioFadeInMs) a.fadeInMs = c.audioFadeInMs;
  if (c.audioFadeOutMs) a.fadeOutMs = c.audioFadeOutMs;
  const main = p.main.map((x, k) => (k === i ? { ...c, volume: 0 } : x));
  const meta = metaOf(p);
  const audioTitles = { ...meta.audioTitles, [audioId]: nextTitle(p) };
  return touch({ ...p, main, audio: [...(p.audio ?? []), a], meta: { ...meta, audioTitles } }, now);
}

/** E3: chèn một hiệu ứng âm thanh (rãnh 'sfx') tại đầu phát, ghi tên để hiện trên timeline. Dự án trống: giữ nguyên. */
export function addSfxAudio(
  p: Project,
  id: string,
  s: { uri: string; durationMs: number; title: string },
  at: number,
  now: number,
): Project {
  if (!s.uri || !p.main.length) return p;
  const total = projectMs(p);
  const len = Math.max(MIN_CLIP_MS, Math.round(s.durationMs));
  const a: AudioClip = {
    id,
    uri: s.uri,
    kind: 'sfx',
    startMs: Math.round(Math.min(Math.max(0, at), Math.max(0, total - MIN_CLIP_MS))),
    trimInMs: 0,
    trimOutMs: len,
    volume: 1,
  };
  const meta = metaOf(p);
  const audioTitles = { ...meta.audioTitles, [id]: s.title.slice(0, 80) };
  return touch({ ...p, audio: [...(p.audio ?? []), a], meta: { ...meta, audioTitles } }, now);
}
