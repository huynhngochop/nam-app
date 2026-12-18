/**
 * Thao tác sửa dự án cho màn chỉnh sửa: hàm thuần, không đổi dữ liệu cũ, chạy được trong test Node.
 * Phép tính thời gian dùng chung với bộ máy video (`src/engine/timeline.ts`) để giao diện và video xuất ra khớp nhau.
 * Thao tác không đổi gì thì trả lại đúng dự án cũ (lịch sử hoàn tác bỏ qua).
 */
import { DEFAULT_TRANSITION_MS, MAX_SPEED, MIN_CLIP_MS, MIN_SPEED, TEXT_POSITIONS } from '../engine/catalog';
import {
  clipAt,
  clipDurationMs,
  clipStartsMs,
  duplicateClip as engineDuplicate,
  emptyProject,
  moveClip as engineMove,
  projectDurationMs,
  removeClip,
  setClipSpeed,
  setImageDuration,
  splitClip,
  trimVideoClip,
} from '../engine/timeline';
import type {
  AspectRatio,
  AudioClip,
  CanvasBackground,
  MainClip,
  Project,
  TextOverlay,
  TransitionType,
} from '../engine/types';
import { metaOf, type MediaKind, type ProjectMeta } from './model';

export { MIN_CLIP_MS, MIN_SPEED, MAX_SPEED, clipAt };
export const IMAGE_DEFAULT_MS = 3000;
export const TEXT_DEFAULT_MS = 3000;

export const clipMs = clipDurationMs;
export const projectMs = (p: Pick<Project, 'main'>) => projectDurationMs(p);
export const clipStarts = (p: Pick<Project, 'main'>) => clipStartsMs(p);

const touch = (p: Project, now: number): Project => ({ ...p, updatedAt: now });
const has = (p: Project, id: string) => p.main.some((c) => c.id === id);
const withMeta = (p: Project, patch: Partial<ProjectMeta>): Project => ({ ...p, meta: { ...metaOf(p), ...patch } });

/* ------------------------------------------------------------------ Tạo */

export function newProject(id: string, name: string, now: number, aspect: AspectRatio = '9:16'): Project {
  return {
    ...emptyProject(id, aspect),
    name,
    canvas: { aspect, background: { type: 'blur' } },
    createdAt: now,
    updatedAt: now,
  };
}

/** File người dùng chọn: video có độ dài (ms), ảnh thì không. */
export type MediaInput = { uri: string; kind: MediaKind; durationMs?: number | null; width?: number; height?: number };

export function makeClip(id: string, m: MediaInput, photoMs = IMAGE_DEFAULT_MS): MainClip {
  if (m.kind === 'image' || !m.durationMs) return { id, type: 'image', uri: m.uri, durationMs: photoMs };
  return { id, type: 'video', uri: m.uri, trimInMs: 0, trimOutMs: Math.max(MIN_CLIP_MS, Math.round(m.durationMs)) };
}

/** Thêm clip sau vị trí `after` (mặc định cuối). Ghi nhớ độ dài file gốc của video để giới hạn khi cắt. */
export function addClips(p: Project, clips: MainClip[], now: number, after = p.main.length - 1): Project {
  if (!clips.length) return p;
  const main = p.main.slice();
  main.splice(after + 1, 0, ...clips);
  const sources = { ...metaOf(p).sources };
  for (const c of clips) if (c.type === 'video' && !sources[c.uri]) sources[c.uri] = c.trimOutMs;
  return touch(withMeta({ ...p, main }, { sources }), now);
}

/* ------------------------------------------------------------------ Lớp video chính */

/** Độ dài file gốc của video, ms (đoạn cuối đang dùng nếu chưa biết). */
export function sourceMs(p: Project, c: MainClip): number {
  if (c.type !== 'video') return Infinity;
  return Math.max(metaOf(p).sources?.[c.uri] ?? 0, c.trimOutMs);
}

/** Cắt đoạn. Video: theo thời gian file gốc. Ảnh: `outMs - inMs` là độ dài mới. */
export function trimClip(p: Project, id: string, inMs: number, outMs: number, now: number): Project {
  const c = p.main.find((x) => x.id === id);
  if (!c) return p;
  let next: Project;
  if (c.type === 'image') next = setImageDuration(p, id, outMs - inMs);
  else next = trimVideoClip(p, id, { inMs, outMs }, sourceMs(p, c));
  const after = next.main.find((x) => x.id === id);
  if (!after || JSON.stringify(after) === JSON.stringify(c)) return p;
  return touch(next, now);
}

/** Tách đoạn đang nằm dưới đầu phát. */
export function splitAt(p: Project, t: number, newId: string, now: number): Project {
  const hit = clipAt(p, t);
  if (!hit) return p;
  const next = splitClip(p, hit.clip.id, t, newId);
  return next === p ? p : touch(next, now);
}

export function deleteClip(p: Project, id: string, now: number): Project {
  return has(p, id) ? touch(removeClip(p, id), now) : p;
}

export function duplicateClip(p: Project, id: string, newId: string, now: number): Project {
  return has(p, id) ? touch(engineDuplicate(p, id, newId), now) : p;
}

export function moveClip(p: Project, from: number, to: number, now: number): Project {
  if (from === to || from < 0 || from >= p.main.length) return p;
  return touch(engineMove(p, from, to), now);
}

export function setSpeed(p: Project, id: string, speed: number, now: number): Project {
  const c = p.main.find((x) => x.id === id);
  if (!c || c.type !== 'video' || (c.speed ?? 1) === speed) return p;
  return touch(setClipSpeed(p, id, speed), now);
}

function mapClip(p: Project, id: string, f: (c: MainClip) => MainClip, now: number): Project {
  if (!has(p, id)) return p;
  return touch({ ...p, main: p.main.map((c) => (c.id === id ? f(c) : c)) }, now);
}

/** Âm lượng tiếng gốc của video, 0..2. */
export function setVolume(p: Project, id: string, volume: number, now: number): Project {
  const v = Math.min(2, Math.max(0, volume));
  return mapClip(p, id, (c) => (c.type === 'video' ? { ...c, volume: v } : c), now);
}

/** Bộ lọc của một đoạn, hoặc của cả video khi `clipId` là null. `preset` null là bỏ bộ lọc. */
export function setFilter(
  p: Project,
  clipId: string | null,
  preset: string | null,
  intensity: number,
  now: number,
): Project {
  const filter =
    preset && preset !== 'original' ? { preset, intensity: Math.min(1, Math.max(0, intensity)) } : undefined;
  if (clipId === null) return touch({ ...p, filter }, now);
  return mapClip(p, clipId, (c) => ({ ...c, filter }), now);
}

/** Chuyển cảnh từ đoạn `clipId` sang đoạn kế tiếp. Đoạn cuối không có chuyển cảnh. */
export function setTransition(
  p: Project,
  clipId: string,
  type: TransitionType | null,
  ms: number,
  now: number,
): Project {
  const i = p.main.findIndex((c) => c.id === clipId);
  if (i < 0 || i === p.main.length - 1) return p;
  const transitionOut = type && type !== 'none' ? { type, durationMs: Math.round(ms) } : undefined;
  return mapClip(p, clipId, (c) => ({ ...c, transitionOut }), now);
}

/** Cùng một chuyển cảnh cho mọi chỗ nối. */
export function setTransitionAll(
  p: Project,
  type: TransitionType | null,
  ms = DEFAULT_TRANSITION_MS,
  now: number,
): Project {
  if (p.main.length < 2) return p;
  const transitionOut = type && type !== 'none' ? { type, durationMs: Math.round(ms) } : undefined;
  const last = p.main.length - 1;
  return touch({ ...p, main: p.main.map((c, i) => (i === last ? c : { ...c, transitionOut })) }, now);
}

/* ------------------------------------------------------------------ Khung, tên */

export function setAspect(p: Project, aspect: AspectRatio, now: number): Project {
  return p.canvas.aspect === aspect ? p : touch({ ...p, canvas: { ...p.canvas, aspect } }, now);
}

export function setBackground(p: Project, background: CanvasBackground, now: number): Project {
  return touch({ ...p, canvas: { ...p.canvas, background } }, now);
}

/** Cách đặt đoạn vào khung: phủ kín (cắt bớt) hay vừa khung (lộ nền). */
export function setFit(p: Project, id: string, fit: 'cover' | 'contain', now: number): Project {
  return mapClip(p, id, (c) => ({ ...c, fit }), now);
}

export function rename(p: Project, name: string, now: number): Project {
  const n = name.trim().slice(0, 60);
  return !n || n === p.name ? p : touch({ ...p, name: n }, now);
}

/* ------------------------------------------------------------------ Chữ */

const texts = (p: Project): TextOverlay[] => (p.overlays ?? []).filter((o): o is TextOverlay => o.type === 'text');

export function addText(p: Project, id: string, text: string, at: number, now: number): Project {
  const total = projectMs(p);
  const startMs = Math.max(0, Math.min(Math.round(at), Math.max(0, total - MIN_CLIP_MS)));
  const endMs = Math.min(Math.max(total, startMs + MIN_CLIP_MS), startMs + TEXT_DEFAULT_MS);
  const item: TextOverlay = {
    id,
    type: 'text',
    text: text.slice(0, 200),
    startMs,
    endMs,
    position: { ...TEXT_POSITIONS.center },
    style: { size: 0.06, color: '#FFFFFF', bold: true },
    animationIn: { type: 'fade' },
  };
  return touch({ ...p, overlays: [...(p.overlays ?? []), item] }, now);
}

export function updateText(p: Project, id: string, patch: Partial<Omit<TextOverlay, 'id' | 'type'>>, now: number) {
  const cur = texts(p).find((x) => x.id === id);
  if (!cur) return p;
  const next: TextOverlay = { ...cur, ...patch, style: patch.style ? { ...cur.style, ...patch.style } : cur.style };
  if (patch.text !== undefined) next.text = patch.text.slice(0, 200);
  next.startMs = Math.max(0, Math.round(next.startMs));
  next.endMs = Math.max(next.startMs + MIN_CLIP_MS, Math.round(next.endMs));
  return touch({ ...p, overlays: (p.overlays ?? []).map((o) => (o.id === id ? next : o)) }, now);
}

export function removeOverlay(p: Project, id: string, now: number): Project {
  const list = p.overlays ?? [];
  return list.some((o) => o.id === id) ? touch({ ...p, overlays: list.filter((o) => o.id !== id) }, now) : p;
}

/** Chữ đang hiện ở thời điểm t. */
export function textsAt(p: Project, t: number): TextOverlay[] {
  return texts(p).filter((x) => t >= x.startMs && t < x.endMs);
}

export { texts as textOverlays };

/* ------------------------------------------------------------------ Nhạc */

/** Đặt nhạc nền (thay bài cũ nếu có). Nhạc lặp lại tới hết video, nhỏ dần 1 giây cuối. */
export function setMusic(
  p: Project,
  m: { id: string; uri: string; title: string; durationMs: number },
  now: number,
): Project {
  const keep = (p.audio ?? []).filter((a) => a.kind !== 'music');
  const clip: AudioClip = {
    id: m.id,
    uri: m.uri,
    kind: 'music',
    startMs: 0,
    trimInMs: 0,
    trimOutMs: Math.max(MIN_CLIP_MS, Math.round(m.durationMs)),
    volume: 1,
    fadeInMs: 0,
    fadeOutMs: 1000,
    loop: true,
  };
  const audioTitles = { ...metaOf(p).audioTitles, [m.id]: m.title.slice(0, 80) };
  return touch(withMeta({ ...p, audio: [...keep, clip] }, { audioTitles }), now);
}

export function updateAudio(p: Project, id: string, patch: Partial<Omit<AudioClip, 'id' | 'uri'>>, now: number) {
  const list = p.audio ?? [];
  if (!list.some((a) => a.id === id)) return p;
  return touch({ ...p, audio: list.map((a) => (a.id === id ? { ...a, ...patch } : a)) }, now);
}

export function removeAudio(p: Project, id: string, now: number): Project {
  const list = p.audio ?? [];
  return list.some((a) => a.id === id) ? touch({ ...p, audio: list.filter((a) => a.id !== id) }, now) : p;
}

export function audioTitle(p: Project, a: AudioClip): string {
  return metaOf(p).audioTitles?.[a.id] ?? 'Nhạc';
}

/** Độ dài nhạc trên timeline (tới hết video nếu lặp). */
export function audioMs(p: Project, a: AudioClip): number {
  const total = projectMs(p);
  if (a.durationMs) return Math.min(a.durationMs, total - a.startMs);
  if (a.loop) return Math.max(0, total - a.startMs);
  return Math.min(a.trimOutMs - (a.trimInMs ?? 0), total - a.startMs);
}

/* ------------------------------------------------------------------ Hiển thị */

/** 0:07, 1:05:03; `precise` thêm phần mười giây (0:07.4). */
export function formatMs(ms: number, precise = false): string {
  const v = Math.max(0, ms);
  const s = Math.floor(v / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  const tenth = precise ? `.${Math.floor((v % 1000) / 100)}` : '';
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}${tenth}` : `${m}:${ss}${tenth}`;
}

/** Ước lượng dung lượng file xuất (MB): 1080p ~12 Mbps, 720p ~6 Mbps, tiếng 128 kbps. */
export function estimateExportMb(durationMs: number, height: 720 | 1080 | 1440, fps = 30): number {
  const base = height === 1440 ? 21 : height === 1080 ? 12 : 6;
  const mbps = (base * Math.max(1, fps)) / 30 + 0.128;
  return Math.round(((mbps * durationMs) / 1000 / 8) * 10) / 10;
}

/** "Dự án 17/12 09:05" theo giờ máy. */
export function defaultName(d: Date): string {
  const p2 = (n: number) => String(n).padStart(2, '0');
  return `Dự án ${p2(d.getDate())}/${p2(d.getMonth() + 1)} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}
