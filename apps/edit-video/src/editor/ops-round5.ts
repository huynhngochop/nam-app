/**
 * Đợt 5 (thước đo CapCut, `CAPCUT-PARITY.md`): thao tác thuần, có test ở `tests/edit-video-round5.test.ts`.
 * - B12 sao chép / dán: đoạn, lớp, nhạc sang chỗ khác hoặc dự án khác; dán kiểu (bộ lọc, hiệu ứng, hoạt ảnh).
 * - C2 keyframe: thêm, xoá, sửa điểm chuyển động ở đầu phát.
 * - A5 file gốc bị xoá: tìm đoạn, lớp, rãnh âm mất file.
 * - B3 chụm hai ngón để phóng timeline.
 */
import { MIN_CLIP_MS } from '../engine/catalog';
import { clipDurationMs, clipStartsMs, clipTransformAt, projectDurationMs } from '../engine/timeline';
import type {
  AudioClip,
  MainClip,
  Overlay,
  Project,
  TextOverlay,
  TransformKeyframe,
  TransformState,
} from '../engine/types';
import { metaOf, type ProjectMeta } from './model';

const touch = (p: Project, now: number): Project => ({ ...p, updatedAt: now });
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/* ------------------------------------------------------------------ B12 sao chép / dán */

/** Thứ đang nằm trong bộ nhớ tạm. `meta` mang theo độ dài file gốc và tỉ lệ để dán sang dự án khác vẫn cắt đúng. */
export type ClipboardItem =
  | { kind: 'clip'; clip: MainClip; source?: number; aspect?: number }
  | { kind: 'overlay'; overlay: Overlay; aspect?: number }
  | { kind: 'audio'; audio: AudioClip; title?: string };

/** Sao chép một đoạn, lớp hay rãnh âm theo id. Không có thì null. */
export function copyItem(p: Project, id: string): ClipboardItem | null {
  const meta = metaOf(p);
  const clip = p.main.find((c) => c.id === id);
  if (clip) {
    const item: ClipboardItem = { kind: 'clip', clip: clone(clip) };
    const src = meta.sources?.[clip.uri];
    if (src) item.source = src;
    const asp = meta.aspects?.[clip.uri];
    if (asp) item.aspect = asp;
    return item;
  }
  const ov = (p.overlays ?? []).find((o) => o.id === id);
  if (ov) {
    // Lớp chữ có từng chữ của phụ đề (words) gắn với giọng của video gốc: bỏ khi dán, chữ vẫn giữ.
    const { words: _w, ...rest } = ov as TextOverlay;
    const item: ClipboardItem = { kind: 'overlay', overlay: clone((ov.type === 'text' ? rest : ov) as Overlay) };
    const asp = 'uri' in ov ? meta.aspects?.[ov.uri] : undefined;
    if (asp) item.aspect = asp;
    return item;
  }
  const au = (p.audio ?? []).find((a) => a.id === id);
  if (au) {
    const item: ClipboardItem = { kind: 'audio', audio: clone(au) };
    const title = meta.audioTitles?.[id];
    if (title) item.title = title;
    return item;
  }
  return null;
}

/** Nhãn ngắn để hiện trên nút Dán. */
export function clipboardLabel(item: ClipboardItem | null): string | null {
  if (!item) return null;
  if (item.kind === 'clip') return item.clip.type === 'image' ? 'ảnh' : 'video';
  if (item.kind === 'audio') return 'âm thanh';
  return item.overlay.type === 'text' ? 'chữ' : item.overlay.type === 'sticker' ? 'nhãn dán' : 'lớp video';
}

function withMeta(p: Project, patch: (m: ProjectMeta) => ProjectMeta): Project {
  return { ...p, meta: patch({ ...metaOf(p) }) as Project['meta'] };
}

/**
 * Dán. Đoạn: chèn ngay sau đoạn `afterClipId` (hoặc sau đoạn đang dưới đầu phát, hoặc cuối). Lớp và âm thanh: bắt đầu
 * ở đầu phát `atMs`, giữ độ dài, lớp không quá cuối video. Trả dự án cũ khi không dán được.
 */
export function pasteItem(
  p: Project,
  item: ClipboardItem,
  opts: { newId: string; atMs: number; afterClipId?: string | null },
  now: number,
): Project {
  if (item.kind === 'clip') {
    const c = clone(item.clip);
    c.id = opts.newId;
    let i = opts.afterClipId ? p.main.findIndex((x) => x.id === opts.afterClipId) : -1;
    if (i < 0) {
      const starts = clipStartsMs(p);
      i = p.main.length - 1;
      for (let k = 0; k < p.main.length; k++)
        if (opts.atMs >= starts[k] && opts.atMs < starts[k] + clipDurationMs(p.main[k])) i = k;
    }
    // Chuyển cảnh của đoạn trước giữ nguyên; đoạn dán là đoạn cuối thì không mang chuyển cảnh ra ngoài.
    if (i + 1 >= p.main.length) delete c.transitionOut;
    const main = p.main.slice();
    main.splice(i + 1, 0, c);
    let next: Project = { ...p, main };
    if (item.source || item.aspect)
      next = withMeta(next, (m) => ({
        ...m,
        ...(item.source ? { sources: { ...m.sources, [c.uri]: Math.max(m.sources?.[c.uri] ?? 0, item.source) } } : {}),
        ...(item.aspect ? { aspects: { ...m.aspects, [c.uri]: item.aspect } } : {}),
      }));
    return touch(next, now);
  }
  const total = projectDurationMs(p);
  if (item.kind === 'overlay') {
    if (total <= 0) return p;
    const o = clone(item.overlay);
    const len = Math.max(MIN_CLIP_MS, o.endMs - o.startMs);
    const start = Math.max(0, Math.min(opts.atMs, total - MIN_CLIP_MS));
    o.id = opts.newId;
    o.startMs = Math.round(start);
    o.endMs = Math.round(Math.min(total, start + len));
    let next: Project = { ...p, overlays: [...(p.overlays ?? []), o] };
    if (item.aspect && 'uri' in o)
      next = withMeta(next, (m) => ({ ...m, aspects: { ...m.aspects, [o.uri]: item.aspect as number } }));
    return touch(next, now);
  }
  const a = clone(item.audio);
  a.id = opts.newId;
  a.startMs = Math.max(0, Math.round(opts.atMs));
  let next: Project = { ...p, audio: [...(p.audio ?? []), a] };
  if (item.title)
    next = withMeta(next, (m) => ({ ...m, audioTitles: { ...m.audioTitles, [a.id]: item.title as string } }));
  return touch(next, now);
}

/** Phần "kiểu" của một đoạn được dán sang đoạn khác (không đổi file, độ dài, tốc độ, vị trí). */
const CLIP_STYLE_KEYS = ['filter', 'effects', 'animationIn', 'animationOut', 'background', 'beauty'] as const;
/** Phần kiểu của lớp chữ. */
const TEXT_STYLE_KEYS = ['style', 'animationIn', 'animationOut', 'loop', 'scale', 'opacity'] as const;

/** Dán kiểu được không: đoạn sang đoạn, chữ sang chữ. */
export function canPasteStyle(p: Project, item: ClipboardItem | null, targetId: string): boolean {
  if (!item) return false;
  if (item.kind === 'clip') return p.main.some((c) => c.id === targetId && c.id !== item.clip.id);
  if (item.kind === 'overlay' && item.overlay.type === 'text')
    return (p.overlays ?? []).some((o) => o.id === targetId && o.type === 'text' && o.id !== item.overlay.id);
  return false;
}

function copyKeys<T extends object>(target: T, src: object, keys: readonly string[]): T {
  const out = { ...target } as Record<string, unknown>;
  const s = src as Record<string, unknown>;
  for (const k of keys) {
    if (s[k] === undefined) delete out[k];
    else out[k] = clone(s[k]);
  }
  return out as T;
}

/** Dán kiểu (bộ lọc, điều chỉnh màu, hiệu ứng, hoạt ảnh, nền, làm đẹp; với chữ: phông, màu, hoạt ảnh). */
export function pasteStyle(p: Project, item: ClipboardItem, targetId: string, now: number): Project {
  if (!canPasteStyle(p, item, targetId)) return p;
  if (item.kind === 'clip') {
    const main = p.main.map((c) => (c.id === targetId ? copyKeys(c, item.clip, CLIP_STYLE_KEYS) : c));
    return JSON.stringify(main) === JSON.stringify(p.main) ? p : touch({ ...p, main }, now);
  }
  if (item.kind !== 'overlay') return p;
  const overlays = (p.overlays ?? []).map((o) =>
    o.id === targetId ? copyKeys(o, item.overlay, TEXT_STYLE_KEYS) : o,
  ) as Overlay[];
  return JSON.stringify(overlays) === JSON.stringify(p.overlays) ? p : touch({ ...p, overlays }, now);
}

/* ------------------------------------------------------------------ C2 keyframe */

/** Hai điểm cách nhau dưới chừng này (ms) coi là một: bấm nút ở gần điểm là sửa điểm đó. */
export const KEYFRAME_SNAP_MS = 120;

/** Thời điểm trong đoạn (tính từ đầu đoạn, theo timeline) của đầu phát, kẹp trong đoạn. Không có đoạn thì null. */
export function clipOffsetAt(p: Project, clipId: string, tMs: number): number | null {
  const i = p.main.findIndex((c) => c.id === clipId);
  if (i < 0) return null;
  const start = clipStartsMs(p)[i] ?? 0;
  const len = clipDurationMs(p.main[i]);
  return Math.round(Math.max(0, Math.min(len, tMs - start)));
}

/** Các điểm keyframe của đoạn, xếp theo thời gian. */
export function keyframesOf(clip: MainClip): TransformKeyframe[] {
  return (clip.motion?.keyframes ?? []).slice().sort((a, b) => a.atMs - b.atMs);
}

/** Vị trí điểm gần `offMs` nhất trong khoảng KEYFRAME_SNAP_MS, hoặc -1. */
export function keyframeNear(clip: MainClip, offMs: number): number {
  const ks = keyframesOf(clip);
  let best = -1;
  let dist = KEYFRAME_SNAP_MS + 1;
  ks.forEach((k, i) => {
    const d = Math.abs(k.atMs - offMs);
    if (d < dist) {
      best = i;
      dist = d;
    }
  });
  return dist <= KEYFRAME_SNAP_MS ? best : -1;
}

const round = (v: number, d = 1000) => Math.round(v * d) / d;
const clampKf = (s: Required<TransformState>): Required<TransformState> => ({
  scale: round(Math.max(0.1, Math.min(8, s.scale))),
  x: round(Math.max(-2, Math.min(2, s.x))),
  y: round(Math.max(-2, Math.min(2, s.y))),
  rotation: round(((((s.rotation + 180) % 360) + 360) % 360) - 180, 10),
});

function setKeyframes(p: Project, clipId: string, ks: TransformKeyframe[], now: number): Project {
  const main = p.main.map((c) => {
    if (c.id !== clipId) return c;
    const next = { ...c };
    if (ks.length) {
      next.motion = { keyframes: ks.slice().sort((a, b) => a.atMs - b.atMs) };
    } else delete next.motion;
    return next;
  });
  return touch({ ...p, main }, now);
}

/**
 * Thêm điểm ở `offMs` với dáng đang thấy ở đó (điểm đầu tiên lấy dáng tĩnh của đoạn). Đã có điểm gần đó thì giữ nguyên.
 */
export function addKeyframe(p: Project, clipId: string, offMs: number, now: number): Project {
  const c = p.main.find((x) => x.id === clipId);
  if (!c || keyframeNear(c, offMs) >= 0) return p;
  const len = clipDurationMs(c);
  const at = Math.round(Math.max(0, Math.min(len, offMs)));
  const kf: TransformKeyframe = { ...clampKf(clipTransformAt(c, at)), atMs: at, easing: 'ease-in-out' };
  return setKeyframes(p, clipId, [...keyframesOf(c), kf], now);
}

/**
 * Xoá điểm gần `offMs`. Hết điểm thì đoạn đứng yên ở dáng của điểm vừa xoá (không nhảy về mặc định).
 */
export function removeKeyframe(p: Project, clipId: string, offMs: number, now: number): Project {
  const c = p.main.find((x) => x.id === clipId);
  if (!c) return p;
  const i = keyframeNear(c, offMs);
  if (i < 0) return p;
  const ks = keyframesOf(c);
  const [gone] = ks.splice(i, 1);
  let next = setKeyframes(p, clipId, ks, now);
  if (!ks.length) {
    const { atMs: _a, easing: _e, ...rest } = gone;
    next = { ...next, main: next.main.map((x) => (x.id === clipId ? { ...x, transform: rest } : x)) };
  }
  return next;
}

/** Xoá hết điểm, đoạn đứng yên ở dáng tại `offMs`. */
export function clearKeyframes(p: Project, clipId: string, offMs: number, now: number): Project {
  const c = p.main.find((x) => x.id === clipId);
  if (!c || !c.motion?.keyframes.length) return p;
  const still = clampKf(clipTransformAt(c, offMs));
  const main = p.main.map((x) => {
    if (x.id !== clipId) return x;
    const { motion: _m, ...rest } = x;
    return { ...rest, transform: still } as MainClip;
  });
  return touch({ ...p, main }, now);
}

/**
 * Đổi dáng ở `offMs` (phóng, dịch, xoay), như CapCut: đoạn đã có keyframe thì sửa điểm ở đó, chưa có điểm ở đó thì
 * tự thêm; đoạn chưa có keyframe nào thì đổi dáng tĩnh.
 */
export function setTransformAt(
  p: Project,
  clipId: string,
  offMs: number,
  patch: Partial<TransformState>,
  now: number,
): Project {
  const c = p.main.find((x) => x.id === clipId);
  if (!c) return p;
  const ks = keyframesOf(c);
  if (!ks.length) {
    const cur = clampKf(clipTransformAt(c, 0));
    const t = clampKf({ ...cur, ...patch });
    if (JSON.stringify(t) === JSON.stringify(cur)) return p;
    return touch({ ...p, main: p.main.map((x) => (x.id === clipId ? { ...x, transform: t } : x)) }, now);
  }
  const i = keyframeNear(c, offMs);
  if (i >= 0) {
    const k = ks[i];
    const t = clampKf({ ...clipTransformAt({ ...c, motion: { keyframes: [k] } } as MainClip, k.atMs), ...patch });
    ks[i] = { ...k, ...t };
    return setKeyframes(p, clipId, ks, now);
  }
  const added = addKeyframe(p, clipId, offMs, now);
  return setTransformAt(added, clipId, offMs, patch, now);
}

/* ------------------------------------------------------------------ A5 file gốc bị xoá */

/**
 * File người dùng đưa vào (video, ảnh, bản thu) nằm ở `document/media` (`src/ui/media.ts`) hoặc là `content://` khi
 * chưa chuyển được. Nhạc, tiếng động, nhãn dán của app chép ra bộ nhớ đệm và tự chép lại khi mất: không tính.
 */
export function isUserFile(uri: string, mediaPrefix?: string): boolean {
  if (!uri) return false;
  if (uri.startsWith('content:')) return true;
  if (!uri.startsWith('file:')) return false;
  if (mediaPrefix) return uri.startsWith(mediaPrefix);
  return uri.includes('/media/') && !uri.includes('/cache/');
}

export type MissingMedia = { clips: string[]; overlays: string[]; audio: string[] };

/** Các đoạn, lớp, rãnh âm có file người dùng không còn (`exists(uri)` trả false). */
export function findMissing(p: Project, exists: (uri: string) => boolean, mediaPrefix?: string): MissingMedia {
  const bad = (uri: string) => isUserFile(uri, mediaPrefix) && !exists(uri);
  return {
    clips: p.main.filter((c) => bad(c.uri)).map((c) => c.id),
    overlays: (p.overlays ?? []).filter((o) => 'uri' in o && o.type !== 'sticker' && bad(o.uri)).map((o) => o.id),
    audio: (p.audio ?? []).filter((a) => bad(a.uri)).map((a) => a.id),
  };
}

export const missingCount = (m: MissingMedia) => m.clips.length + m.overlays.length + m.audio.length;

/** Bỏ các lớp và rãnh âm mất file (đoạn chính thì thay, không tự xoá). */
export function dropMissingLayers(p: Project, m: MissingMedia, now: number): Project {
  if (!m.overlays.length && !m.audio.length) return p;
  const ov = new Set(m.overlays);
  const au = new Set(m.audio);
  return touch(
    {
      ...p,
      overlays: (p.overlays ?? []).filter((o) => !ov.has(o.id)),
      audio: (p.audio ?? []).filter((a) => !au.has(a.id)),
    },
    now,
  );
}

/* ------------------------------------------------------------------ B3 chụm để phóng */

/** Mức phóng mới (px mỗi giây) khi hai ngón đi từ khoảng cách `d0` tới `d`, kẹp trong [min, max]. */
export function pinchPps(startPps: number, d0: number, d: number, min: number, max: number): number {
  if (!(d0 > 0) || !(d > 0)) return startPps;
  return Math.round(Math.max(min, Math.min(max, startPps * (d / d0))));
}
