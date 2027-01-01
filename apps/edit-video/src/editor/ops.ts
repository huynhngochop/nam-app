/**
 * Thao tác sửa dự án cho màn chỉnh sửa: hàm thuần, không đổi dữ liệu cũ, chạy được trong test Node.
 * Phép tính thời gian dùng chung với bộ máy video (`src/engine/timeline.ts`) để giao diện và video xuất ra khớp nhau.
 * Thao tác không đổi gì thì trả lại đúng dự án cũ (lịch sử hoàn tác bỏ qua).
 */
import {
  DEFAULT_EFFECT_INTENSITY,
  DEFAULT_TRANSITION_MS,
  MAX_EFFECTS_PER_CLIP,
  MAX_SPEED,
  MIN_CLIP_MS,
  MIN_SPEED,
  TEXT_POSITIONS,
  VIDEO_EFFECTS,
} from '../engine/catalog';
import {
  clipAt,
  clipDurationMs,
  clipStartsMs,
  clipTransformAt,
  duplicateClip as engineDuplicate,
  emptyProject,
  moveClip as engineMove,
  projectDurationMs,
  removeClip,
  setClipSpeed,
  setClipSpeedCurve,
  setImageDuration,
  splitClip,
  trimVideoClip,
  REVERSE_MAX_MS,
} from '../engine/timeline';
import type {
  AspectRatio,
  AudioClip,
  CanvasBackground,
  ClipAnimationType,
  ColorAdjust,
  Filter,
  ImageClip,
  MainClip,
  Overlay,
  Project,
  SpeedPoint,
  TextAnimationType,
  TextOverlay,
  TextStyle,
  TimedEffect,
  TransitionType,
  VideoClip,
  VideoEffectType,
} from '../engine/types';
import { metaOf, type MediaKind, type ProjectMeta } from './model';
import { STICKER_SIZE, overlayKind } from './stickers';
import type { TextPreset } from './textPresets';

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
  if (!c || c.type !== 'video' || ((c.speed ?? 1) === speed && !c.speedCurve)) return p;
  return touch(setClipSpeed(p, id, speed), now);
}

/** B9: đặt hoặc bỏ (null) đường cong tốc độ cho đoạn video. */
export function setSpeedCurve(p: Project, id: string, points: SpeedPoint[] | null, now: number): Project {
  const c = p.main.find((x) => x.id === id);
  if (!c || c.type !== 'video') return p;
  if (!points && !c.speedCurve) return p;
  return touch(setClipSpeedCurve(p, id, points), now);
}

function mapClip(p: Project, id: string, f: (c: MainClip) => MainClip, now: number): Project {
  if (!has(p, id)) return p;
  return touch({ ...p, main: p.main.map((c) => (c.id === id ? f(c) : c)) }, now);
}

/**
 * Bật/tắt phát ngược cho đoạn video. Không đảo được ảnh; đoạn dài hơn REVERSE_MAX_MS thì giữ nguyên (giao diện báo
 * người dùng cắt ngắn). Đặt lại hoạt ảnh vào/ra: vào thành ra và ngược lại thì sai ý người dùng, nên giữ nguyên.
 */
export function setReverse(p: Project, id: string, on: boolean, now: number): Project {
  const c = p.main.find((x) => x.id === id);
  if (!c || c.type !== 'video' || !!c.reverse === on) return p;
  if (on && c.trimOutMs - (c.trimInMs ?? 0) > REVERSE_MAX_MS) return p;
  return mapClip(p, id, (x) => (x.type === 'video' ? { ...x, reverse: on || undefined } : x), now);
}

/**
 * C10 chống rung cho đoạn video: 0 tắt, 1..3 mạnh dần. Không áp cho ảnh; đoạn có đường cong tốc độ thì engine bỏ qua
 * (giao diện báo người dùng).
 */
export function setStabilize(p: Project, id: string, level: 0 | 1 | 2 | 3, now: number): Project {
  const c = p.main.find((x) => x.id === id);
  if (!c || c.type !== 'video' || (c.stabilize ?? 0) === level) return p;
  return mapClip(p, id, (x) => (x.type === 'video' ? { ...x, stabilize: level || undefined } : x), now);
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
  const base = preset && preset !== 'original' ? { preset, intensity: Math.min(1, Math.max(0, intensity)) } : undefined;
  // Giữ phần Điều chỉnh (adjust) đã đặt riêng khi đổi bộ lọc.
  const keepAdjust = (prev: Filter | undefined): Filter | undefined =>
    prev?.adjust ? { ...(base ?? {}), adjust: prev.adjust } : base;
  if (clipId === null) return touch({ ...p, filter: keepAdjust(p.filter) }, now);
  return mapClip(p, clipId, (c) => ({ ...c, filter: keepAdjust(c.filter) }), now);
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

/* ================================================================== Đợt 2: công cụ kiểu ứng dụng dựng phim */

const clampN = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const norm360 = (r: number) => ((Math.round(r) % 360) + 360) % 360;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Áp thay đổi lên một đoạn; không đổi gì thì trả lại đúng dự án cũ. */
function patchClip(p: Project, id: string, f: (c: MainClip) => MainClip, now: number): Project {
  const i = p.main.findIndex((c) => c.id === id);
  if (i < 0) return p;
  const next = f(p.main[i]);
  if (next === p.main[i] || same(next, p.main[i])) return p;
  const main = p.main.slice();
  main[i] = next;
  return touch({ ...p, main }, now);
}

/* ------------------------------------------------------------------ Hiệu ứng hình của đoạn */

/** Bật/tắt một hiệu ứng trên đoạn (tối đa MAX_EFFECTS_PER_CLIP, đầy thì không thêm). */
export function toggleClipEffect(p: Project, id: string, type: VideoEffectType, now: number): Project {
  return patchClip(
    p,
    id,
    (c) => {
      const list = c.effects ?? [];
      if (list.some((e) => e.type === type)) {
        const effects = list.filter((e) => e.type !== type);
        return { ...c, effects: effects.length ? effects : undefined };
      }
      if (list.length >= MAX_EFFECTS_PER_CLIP) return c;
      return { ...c, effects: [...list, { type, intensity: DEFAULT_EFFECT_INTENSITY }] };
    },
    now,
  );
}

export function setClipEffectIntensity(
  p: Project,
  id: string,
  type: VideoEffectType,
  intensity: number,
  now: number,
): Project {
  const v = Math.round(clampN(intensity, 0, 1) * 100) / 100;
  return patchClip(
    p,
    id,
    (c) =>
      c.effects?.some((e) => e.type === type)
        ? { ...c, effects: c.effects.map((e) => (e.type === type ? { ...e, intensity: v } : e)) }
        : c,
    now,
  );
}

/* ------------------------------------------------------------------ Hoạt ảnh vào/ra của đoạn */

export type Side = 'in' | 'out';

export function setClipAnimation(
  p: Project,
  id: string,
  side: Side,
  type: ClipAnimationType | null,
  ms: number,
  now: number,
): Project {
  const anim = type && type !== 'none' ? { type, durationMs: Math.round(clampN(ms, 100, 5000)) } : undefined;
  return patchClip(p, id, (c) => (side === 'in' ? { ...c, animationIn: anim } : { ...c, animationOut: anim }), now);
}

/* ------------------------------------------------------------------ Điều chỉnh màu */

export type AdjustKey = keyof ColorAdjust;

/** Chín thanh chỉnh theo thứ tự hiện trên màn hình. */
export const ADJUST_KEYS: readonly AdjustKey[] = [
  'brightness',
  'contrast',
  'saturation',
  'temperature',
  'tint',
  'hue',
  'vignette',
  'sharpen',
  'denoise',
];

/** Khoảng giá trị của từng thanh (theo types.ts: hue tính bằng độ, vignette 0..1, còn lại −1..1). */
export function adjustRange(key: AdjustKey): { min: number; max: number } {
  if (key === 'hue') return { min: -180, max: 180 };
  if (key === 'vignette' || key === 'sharpen' || key === 'denoise') return { min: 0, max: 1 };
  return { min: -1, max: 1 };
}

function withAdjust(f: Filter | undefined, adjust: ColorAdjust): Filter | undefined {
  const next: Filter = { ...(f ?? {}) };
  if (Object.keys(adjust).length) next.adjust = adjust;
  else delete next.adjust;
  return next.preset || next.lut || next.adjust ? next : undefined;
}

/** Đặt một thanh điều chỉnh của đoạn, hoặc của cả video khi `clipId` là null. 0 là bỏ. */
export function setAdjust(p: Project, clipId: string | null, key: AdjustKey, value: number, now: number): Project {
  const r = adjustRange(key);
  const v =
    key === 'hue' ? Math.round(clampN(value, r.min, r.max)) : Math.round(clampN(value, r.min, r.max) * 100) / 100;
  const put = (f: Filter | undefined) => {
    const adjust: ColorAdjust = { ...(f?.adjust ?? {}) };
    if (v === 0) delete adjust[key];
    else adjust[key] = v;
    return withAdjust(f, adjust);
  };
  if (clipId === null) {
    const filter = put(p.filter);
    return same(filter, p.filter) ? p : touch({ ...p, filter }, now);
  }
  return patchClip(p, clipId, (c) => ({ ...c, filter: put(c.filter) }), now);
}

export function resetAdjust(p: Project, clipId: string | null, now: number): Project {
  if (clipId === null) {
    if (!p.filter?.adjust) return p;
    return touch({ ...p, filter: withAdjust(p.filter, {}) }, now);
  }
  return patchClip(p, clipId, (c) => (c.filter?.adjust ? { ...c, filter: withAdjust(c.filter, {}) } : c), now);
}

/* ------------------------------------------------------------------ Xoay, lật, phóng */

/** Xoay thêm 90° theo chiều kim đồng hồ. Đoạn có chuyển động keyframe thì xoay mọi keyframe. */
export function rotateClip(p: Project, id: string, now: number): Project {
  return patchClip(
    p,
    id,
    (c) => {
      if (c.motion?.keyframes.length) {
        const keyframes = c.motion.keyframes.map((k) => ({ ...k, rotation: norm360((k.rotation ?? 0) + 90) }));
        return { ...c, motion: { keyframes } };
      }
      return { ...c, transform: { ...c.transform, rotation: norm360((c.transform?.rotation ?? 0) + 90) } };
    },
    now,
  );
}

export function flipClip(p: Project, id: string, axis: 'h' | 'v', now: number): Project {
  return patchClip(
    p,
    id,
    (c) => {
      const key = axis === 'h' ? 'flipH' : 'flipV';
      const next = { ...c };
      if (c[key]) delete next[key];
      else next[key] = true;
      return next;
    },
    now,
  );
}

export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 4;

/** Phóng to/thu nhỏ tĩnh (transform.scale). Đoạn có chuyển động keyframe thì không đổi (trả dự án cũ). */
export function setClipZoom(p: Project, id: string, scale: number, now: number): Project {
  const s = Math.round(clampN(scale, ZOOM_MIN, ZOOM_MAX) * 100) / 100;
  return patchClip(
    p,
    id,
    (c) => (c.motion?.keyframes.length ? c : { ...c, transform: { ...c.transform, scale: s } }),
    now,
  );
}

/* ------------------------------------------------------------------ Dừng hình */

export const FREEZE_MS = 2000;

/**
 * Dừng hình tại thời điểm `t`: tách đoạn ở đó (nếu không sát mép) rồi chèn một đoạn ảnh `imageUri` (khung hình lấy
 * từ bộ máy) dài `ms`. Ảnh giữ cách đặt, bộ lọc, lật và vị trí khung của đoạn gốc tại thời điểm đó.
 */
export function freezeFrame(
  p: Project,
  t: number,
  imageUri: string,
  ids: { split: string; freeze: string },
  now: number,
  ms = FREEZE_MS,
): Project {
  const hit = clipAt(p, t);
  if (!hit || !imageUri) return p;
  const { index, clip, offsetMs } = hit;
  const d = clipDurationMs(clip);
  let base = p;
  let at = index + 1;
  if (offsetMs < MIN_CLIP_MS) at = index;
  else if (d - offsetMs >= MIN_CLIP_MS) base = splitClip(p, clip.id, t, ids.split);
  const freeze: ImageClip = {
    id: ids.freeze,
    type: 'image',
    uri: imageUri,
    durationMs: Math.max(MIN_CLIP_MS, Math.round(ms)),
  };
  if (clip.fit) freeze.fit = clip.fit;
  const tr = clipTransformAt(clip, offsetMs);
  if (tr.scale !== 1 || tr.x !== 0 || tr.y !== 0 || tr.rotation !== 0) freeze.transform = tr;
  if (clip.filter) freeze.filter = clip.filter;
  if (clip.flipH) freeze.flipH = true;
  if (clip.flipV) freeze.flipV = true;
  if (clip.background) freeze.background = clip.background;
  const main = base.main.slice();
  main.splice(at, 0, freeze);
  return touch({ ...base, main }, now);
}

/* ------------------------------------------------------------------ Thay thế */

/** Phần chung của đoạn (không gồm loại, file và thời gian), để thay file mà giữ hiệu ứng. */
function clipLook(c: MainClip) {
  const {
    fit,
    transform,
    motion,
    filter,
    transitionOut,
    background,
    flipH,
    flipV,
    effects,
    animationIn,
    animationOut,
    chromaKey,
    beauty,
  } = c;
  // Đợt 3: giữ phông xanh và làm đẹp (bỏ rãnh mốc mặt vì đã phân tích cho file cũ); tách nền thì bỏ hẳn.
  const out = {
    fit,
    transform,
    motion,
    filter,
    transitionOut,
    background,
    flipH,
    flipV,
    effects,
    animationIn,
    animationOut,
    chromaKey,
    beauty: beauty ? stripTrack(beauty) : undefined,
  };
  for (const k of Object.keys(out) as (keyof typeof out)[]) if (out[k] === undefined) delete out[k];
  return out;
}

function stripTrack<T extends { track?: unknown; slim?: number; eyes?: number }>(b: T): T | undefined {
  const { track: _t, slim: _s, eyes: _e, ...rest } = b;
  void _t;
  void _s;
  void _e;
  return Object.keys(rest).length ? (rest as T) : undefined;
}

/**
 * Thay file của đoạn, giữ độ dài trên timeline, hiệu ứng, bộ lọc, chuyển cảnh, hoạt ảnh. Video mới ngắn hơn đoạn cũ thì
 * đoạn ngắn lại bằng video mới.
 */
export function replaceClipMedia(p: Project, id: string, m: MediaInput, now: number): Project {
  const old = p.main.find((c) => c.id === id);
  if (!old) return p;
  const dur = clipDurationMs(old);
  const look = clipLook(old);
  let next: MainClip;
  if (m.kind === 'image' || !m.durationMs) {
    next = { id, type: 'image', uri: m.uri, durationMs: dur, ...look };
  } else {
    const speed = old.type === 'video' ? (old.speed ?? 1) : 1;
    const src = Math.max(MIN_CLIP_MS, Math.round(m.durationMs));
    const v: VideoClip = {
      id,
      type: 'video',
      uri: m.uri,
      trimInMs: 0,
      trimOutMs: Math.max(MIN_CLIP_MS, Math.min(src, Math.round(dur * speed))),
      ...look,
    };
    if (speed !== 1) v.speed = speed;
    if (old.type === 'video' && old.volume !== undefined) v.volume = old.volume;
    if (old.type === 'video' && old.keepPitch !== undefined) v.keepPitch = old.keepPitch;
    next = v;
  }
  const res = patchClip(p, id, () => next, now);
  if (res === p || next.type !== 'video') return res;
  const sources = { ...metaOf(res).sources };
  sources[next.uri] = Math.max(sources[next.uri] ?? 0, Math.round(m.durationMs ?? 0));
  return withMeta(res, { sources });
}

/* ------------------------------------------------------------------ Âm thanh gốc */

export function allMuted(p: Project): boolean {
  const vids = p.main.filter((c): c is VideoClip => c.type === 'video');
  return vids.length > 0 && vids.every((c) => (c.volume ?? 1) === 0);
}

/** Tắt (hoặc bật lại) tiếng gốc của mọi đoạn video. */
export function muteAll(p: Project, mute: boolean, now: number): Project {
  let changed = false;
  const main = p.main.map((c) => {
    if (c.type !== 'video') return c;
    const v = mute ? 0 : 1;
    if ((c.volume ?? 1) === v) return c;
    changed = true;
    return { ...c, volume: v };
  });
  return changed ? touch({ ...p, main }, now) : p;
}

/* ------------------------------------------------------------------ Rãnh hiệu ứng */

export const EFFECT_DEFAULT_MS = 3000;

function rangeAt(p: Project, at: number, ms: number): { startMs: number; endMs: number } {
  const total = projectMs(p);
  const startMs = Math.max(0, Math.min(Math.round(at), Math.max(0, total - MIN_CLIP_MS)));
  const endMs = Math.min(Math.max(total, startMs + MIN_CLIP_MS), startMs + ms);
  return { startMs, endMs };
}

/** Thêm hiệu ứng cho cả khung tại đầu phát (mặc định 3 giây). */
export function addTimedEffect(
  p: Project,
  id: string,
  type: VideoEffectType,
  at: number,
  now: number,
  ms = EFFECT_DEFAULT_MS,
): Project {
  if (!p.main.length) return p;
  const item: TimedEffect = { id, type, intensity: DEFAULT_EFFECT_INTENSITY, ...rangeAt(p, at, ms) };
  return touch({ ...p, effects: [...(p.effects ?? []), item] }, now);
}

export function updateTimedEffect(
  p: Project,
  id: string,
  patch: Partial<Omit<TimedEffect, 'id'>>,
  now: number,
): Project {
  const list = p.effects ?? [];
  const cur = list.find((e) => e.id === id);
  if (!cur) return p;
  const next: TimedEffect = { ...cur, ...patch };
  if (next.intensity !== undefined) next.intensity = Math.round(clampN(next.intensity, 0, 1) * 100) / 100;
  if (next.speed !== undefined) next.speed = clampN(next.speed, 0.25, 4);
  next.startMs = Math.max(0, Math.round(next.startMs));
  next.endMs = Math.max(next.startMs + MIN_CLIP_MS, Math.round(next.endMs));
  if (same(next, cur)) return p;
  return touch({ ...p, effects: list.map((e) => (e.id === id ? next : e)) }, now);
}

export function removeTimedEffect(p: Project, id: string, now: number): Project {
  const list = p.effects ?? [];
  return list.some((e) => e.id === id) ? touch({ ...p, effects: list.filter((e) => e.id !== id) }, now) : p;
}

export function effectName(type: VideoEffectType): string {
  return VIDEO_EFFECTS.find((e) => e.id === type)?.name ?? type;
}

/* ------------------------------------------------------------------ Nhãn dán và lớp chữ */

/** Thêm nhãn dán emoji tại đầu phát, giữa khung. */
export function addSticker(p: Project, id: string, emoji: string, at: number, now: number): Project {
  if (!p.main.length || !emoji) return p;
  const item: TextOverlay = {
    id,
    type: 'text',
    text: emoji.slice(0, 32),
    ...rangeAt(p, at, TEXT_DEFAULT_MS),
    position: { ...TEXT_POSITIONS.center },
    style: { size: STICKER_SIZE },
    animationIn: { type: 'pop' },
  };
  return touch({ ...p, overlays: [...(p.overlays ?? []), item] }, now);
}

/** Sửa chung cho mọi lớp (chữ, nhãn dán emoji, sticker ảnh). Kiểu chữ được gộp, không thay cả khối. */
export function updateOverlay(
  p: Project,
  id: string,
  patch: Partial<Omit<TextOverlay, 'id' | 'type'>> & { uri?: string; width?: number },
  now: number,
): Project {
  const list = p.overlays ?? [];
  const cur = list.find((o) => o.id === id);
  if (!cur) return p;
  let next: Overlay;
  if (cur.type === 'text') {
    const { uri: _u, width: _w, ...rest } = patch;
    void _u;
    void _w;
    next = { ...cur, ...rest, style: rest.style ? { ...cur.style, ...rest.style } : cur.style };
    if (rest.text !== undefined) (next as TextOverlay).text = rest.text.slice(0, 200);
  } else {
    const { text: _t, style: _s, ...rest } = patch;
    void _t;
    void _s;
    next = { ...cur, ...rest };
  }
  next.startMs = Math.max(0, Math.round(next.startMs));
  next.endMs = Math.max(next.startMs + MIN_CLIP_MS, Math.round(next.endMs));
  if (same(next, cur)) return p;
  return touch({ ...p, overlays: list.map((o) => (o.id === id ? next : o)) }, now);
}

export const OVERLAY_SCALE_MIN = 0.2;
export const OVERLAY_SCALE_MAX = 6;

/** Kéo, phóng, xoay lớp trên khung xem trước (vị trí là tâm, tỉ lệ khung 0..1). */
export function transformOverlay(
  p: Project,
  id: string,
  t: { x?: number; y?: number; scale?: number; rotation?: number },
  now: number,
): Project {
  const cur = (p.overlays ?? []).find((o) => o.id === id);
  if (!cur) return p;
  const pos = cur.position ?? { x: 0.5, y: 0.5 };
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  const patch: Partial<TextOverlay> = {
    position: { x: r3(clampN(t.x ?? pos.x, 0, 1)), y: r3(clampN(t.y ?? pos.y, 0, 1)) },
  };
  if (t.scale !== undefined)
    patch.scale = Math.round(clampN(t.scale, OVERLAY_SCALE_MIN, OVERLAY_SCALE_MAX) * 100) / 100;
  if (t.rotation !== undefined) {
    const r = norm360(t.rotation);
    patch.rotation = r > 180 ? r - 360 : r;
  }
  return updateOverlay(p, id, patch, now);
}

export function setOverlayAnimation(
  p: Project,
  id: string,
  side: Side,
  type: TextAnimationType | null,
  ms: number,
  now: number,
): Project {
  const anim = type && type !== 'none' ? { type, durationMs: Math.round(clampN(ms, 100, 3000)) } : undefined;
  const cur = (p.overlays ?? []).find((o) => o.id === id);
  if (!cur) return p;
  const next = { ...cur };
  if (side === 'in') {
    if (anim) next.animationIn = anim;
    else delete next.animationIn;
  } else if (anim) next.animationOut = anim;
  else delete next.animationOut;
  if (same(next, cur)) return p;
  return touch({ ...p, overlays: (p.overlays ?? []).map((o) => (o.id === id ? next : o)) }, now);
}

/** Nhân bản lớp chữ/nhãn dán, đặt lệch xuống một chút để thấy cả hai. */
export function duplicateOverlay(p: Project, id: string, newId: string, now: number): Project {
  const list = p.overlays ?? [];
  const i = list.findIndex((o) => o.id === id);
  if (i < 0) return p;
  const cur = list[i];
  const pos = cur.position ?? { x: 0.5, y: 0.5 };
  const copy: Overlay = { ...cur, id: newId, position: { x: pos.x, y: Math.min(1, pos.y + 0.06) } };
  const overlays = list.slice();
  overlays.splice(i + 1, 0, copy);
  return touch({ ...p, overlays }, now);
}

/** Lớp đang hiện ở thời điểm t (chữ và nhãn dán). */
export function overlaysAt(p: Pick<Project, 'overlays'>, t: number): Overlay[] {
  return (p.overlays ?? []).filter((o) => t >= o.startMs && t < o.endMs);
}

/** Kiểu chữ của một mẫu chữ, kèm URI phông (đã chuẩn bị) nếu có. */
function presetStyle(preset: TextPreset, fontUri: string | undefined): TextStyle {
  const style: TextStyle = { ...preset.style };
  if (fontUri) style.fontUri = fontUri;
  return style;
}

/** Áp mẫu chữ cho lớp chữ có sẵn: thay cả kiểu chữ và hoạt ảnh, giữ nội dung, vị trí, thời gian. */
export function applyTextPreset(
  p: Project,
  id: string,
  preset: TextPreset,
  fontUri: string | undefined,
  now: number,
): Project {
  const list = p.overlays ?? [];
  const cur = list.find((o) => o.id === id);
  if (!cur || cur.type !== 'text') return p;
  const next: TextOverlay = { ...cur, style: presetStyle(preset, fontUri) };
  if (preset.animationIn) next.animationIn = preset.animationIn;
  else delete next.animationIn;
  if (preset.animationOut) next.animationOut = preset.animationOut;
  else delete next.animationOut;
  if (same(next, cur)) return p;
  return touch({ ...p, overlays: list.map((o) => (o.id === id ? next : o)) }, now);
}

/** Thêm chữ mới theo mẫu chữ tại đầu phát. */
export function addTextFromPreset(
  p: Project,
  id: string,
  text: string,
  at: number,
  preset: TextPreset,
  fontUri: string | undefined,
  now: number,
): Project {
  const added = addText(p, id, text, at, now);
  if (added === p) return p;
  return applyTextPreset(added, id, preset, fontUri, now);
}

/* ------------------------------------------------------------------ Rãnh timeline */

export type TrackKind = 'text' | 'sticker' | 'effect' | 'audio';

export interface TrackItem {
  kind: TrackKind;
  id: string;
  startMs: number;
  endMs: number;
  label: string;
  /** B3: đoạn file âm thanh để vẽ sóng âm (chỉ rãnh âm không lặp). */
  wave?: { uri: string; inMs: number; outMs: number };
}

/** Các mục trên rãnh phụ của timeline, theo loại. */
export function trackItems(p: Project): Record<TrackKind, TrackItem[]> {
  const out: Record<TrackKind, TrackItem[]> = { text: [], sticker: [], effect: [], audio: [] };
  for (const o of p.overlays ?? []) {
    const kind = overlayKind(o);
    out[kind].push({
      kind,
      id: o.id,
      startMs: o.startMs,
      endMs: o.endMs,
      label: o.type === 'text' ? o.text.replace(/\n/g, ' ') : o.type === 'video' ? 'Lớp video' : 'Nhãn dán',
    });
  }
  for (const e of p.effects ?? []) {
    out.effect.push({ kind: 'effect', id: e.id, startMs: e.startMs, endMs: e.endMs, label: effectName(e.type) });
  }
  for (const a of p.audio ?? []) {
    out.audio.push({
      kind: 'audio',
      id: a.id,
      startMs: a.startMs,
      endMs: a.startMs + audioMs(p, a),
      label: audioTitle(p, a),
      ...(a.loop ? {} : { wave: { uri: a.uri, inMs: a.trimInMs ?? 0, outMs: a.trimOutMs } }),
    });
  }
  return out;
}

/** Xếp mục chồng thời gian vào nhiều hàng (tham lam theo thời điểm bắt đầu, giữ thứ tự ổn định). */
export function packLanes<T extends { startMs: number; endMs: number }>(items: readonly T[], maxLanes = 4): T[][] {
  const lanes: T[][] = [];
  const ends: number[] = [];
  const sorted = items
    .map((x, i) => ({ x, i }))
    .sort((a, b) => a.x.startMs - b.x.startMs || a.i - b.i)
    .map((o) => o.x);
  for (const it of sorted) {
    let lane = ends.findIndex((e) => e <= it.startMs);
    if (lane < 0) {
      if (lanes.length < maxLanes) {
        lane = lanes.length;
        lanes.push([]);
        ends.push(0);
      } else lane = ends.indexOf(Math.min(...ends)); // hết hàng: xếp chồng vào hàng xong sớm nhất
    }
    lanes[lane].push(it);
    ends[lane] = Math.max(ends[lane], it.endMs);
  }
  return lanes;
}

/**
 * Kéo mục trên rãnh phụ: `move` dời cả mục (giữ độ dài), `start`/`end` kéo mép đầu/cuối. Nhạc kéo mép đầu thì bỏ bớt
 * phần đầu bài (trimInMs) để phần đang nghe đứng yên.
 */
export function setItemRange(
  p: Project,
  kind: TrackKind,
  id: string,
  startMs: number,
  endMs: number,
  mode: 'move' | 'start' | 'end',
  now: number,
): Project {
  const total = projectMs(p);
  if (kind === 'audio') {
    const a = (p.audio ?? []).find((x) => x.id === id);
    if (!a) return p;
    const len = audioMs(p, a);
    const srcLen = a.trimOutMs - (a.trimInMs ?? 0);
    if (mode === 'move') {
      return updateAudio(p, id, { startMs: Math.round(clampN(startMs, 0, Math.max(0, total - MIN_CLIP_MS))) }, now);
    }
    if (mode === 'end') {
      const max = a.loop ? Infinity : srcLen;
      const d = Math.round(clampN(endMs - a.startMs, MIN_CLIP_MS, max));
      return d === a.durationMs ? p : updateAudio(p, id, { durationMs: d }, now);
    }
    const trimIn = a.trimInMs ?? 0;
    const delta = Math.round(
      clampN(startMs - a.startMs, Math.max(-a.startMs, -trimIn), Math.min(len, srcLen) - MIN_CLIP_MS),
    );
    if (delta === 0) return p;
    return updateAudio(p, id, { startMs: a.startMs + delta, trimInMs: trimIn + delta, durationMs: len - delta }, now);
  }
  const cur =
    kind === 'effect' ? (p.effects ?? []).find((e) => e.id === id) : (p.overlays ?? []).find((o) => o.id === id);
  if (!cur) return p;
  let s = Math.round(startMs);
  let e = Math.round(endMs);
  if (mode === 'move') {
    const d = cur.endMs - cur.startMs;
    s = clampN(s, 0, Math.max(0, total - Math.min(d, total)));
    e = s + d;
  } else if (mode === 'start') {
    s = clampN(s, 0, cur.endMs - MIN_CLIP_MS);
    e = cur.endMs;
  } else {
    s = cur.startMs;
    e = clampN(e, cur.startMs + MIN_CLIP_MS, Math.max(total, cur.startMs + MIN_CLIP_MS));
  }
  if (s === cur.startMs && e === cur.endMs) return p;
  return kind === 'effect'
    ? updateTimedEffect(p, id, { startMs: s, endMs: e }, now)
    : updateOverlay(p, id, { startMs: s, endMs: e }, now);
}
