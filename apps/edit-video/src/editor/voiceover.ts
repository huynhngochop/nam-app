/**
 * Thu giọng lồng tiếng (E4): phần thuần TS, có kiểm thử ở `tests/edit-video-voiceover.test.ts`.
 * Màn thu ở `src/ui/editor/VoiceOver.tsx`; file thu được chèn bằng `addVoiceAudio` (rãnh âm thanh 'voice').
 */
import { MIN_CLIP_MS } from '../engine/catalog';
import type { Project } from '../engine/types';
import { metaOf } from './model';
import { projectMs } from './ops';

/** Đếm ngược trước khi thu, giây. */
export const VOICE_COUNTDOWN_S = 3;
/** Thu tối đa 10 phút một lần, kể cả khi video dài hơn. */
export const VOICE_MAX_MS = 10 * 60 * 1000;
/** Đầu phát cách cuối video ít hơn mức này thì thu lại từ đầu video. */
const NEAR_END_MS = 500;

/**
 * Chỗ bắt đầu thu và thời gian thu tối đa: thu từ đầu phát tới hết video (như CapCut), đầu phát ở sát cuối thì
 * thu từ đầu video. Dự án trống thì không thu được (null).
 */
export function voiceWindow(p: Project, playheadMs: number): { startMs: number; maxMs: number } | null {
  if (!p.main.length) return null;
  const total = projectMs(p);
  if (total < MIN_CLIP_MS) return null;
  let startMs = Math.max(0, Math.round(playheadMs));
  if (startMs > total - Math.max(NEAR_END_MS, MIN_CLIP_MS)) startMs = 0;
  return { startMs, maxMs: Math.min(VOICE_MAX_MS, total - startMs) };
}

/** Tên rãnh thu giọng hiện trên timeline: "Giọng thu 1", "Giọng thu 2"… không trùng số đã có. */
export function voiceTitle(p: Project): string {
  const titles = metaOf(p).audioTitles ?? {};
  let max = 0;
  for (const a of p.audio ?? []) {
    if (a.kind !== 'voice') continue;
    const m = /^Giọng thu (\d+)$/.exec(titles[a.id] ?? '');
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `Giọng thu ${max + 1}`;
}

/** Hiện thời gian thu dạng 0:07 / 1:23. */
export function fmtClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Bản thu quá ngắn (bấm nhầm) thì bỏ, không chèn vào dự án. */
export function keepRecording(durationMs: number): boolean {
  return durationMs >= MIN_CLIP_MS;
}
