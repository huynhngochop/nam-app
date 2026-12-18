/**
 * Dựng dự án (kiểu `Project` của bộ máy video) từ kết quả AI. Hàm thuần, có kiểm thử ở
 * tests/edit-video-round2-ai.test.ts.
 *
 * Mọi dự án AI có nhãn chữ "Tạo bằng AI" ở góc trên phải suốt video và `meta.aiLabel = true`. Thay mặt thì nhãn không
 * gỡ được (`meta.aiLocked = true`): trình sửa dùng `canRemoveOverlay` trước khi xoá lớp chữ, và gọi `syncAiLabel` sau
 * khi đổi độ dài video.
 */
import { uid } from '@nam/core';
import { projectDurationMs } from '../engine/timeline';
import type {
  AspectRatio,
  ImageClip,
  Motion,
  Project,
  StickerOverlay,
  TextOverlay,
  TransitionType,
} from '../engine/types';
import { ENGINE_SCHEMA_VERSION } from '../engine/types';
import { AI_KINDS_WITHOUT_LABEL, type AiKind, type AiMeta } from './types';

export const AI_LABEL_TEXT = 'Tạo bằng AI';

const ASPECT_VALUE: Record<AspectRatio, number> = {
  '9:16': 9 / 16,
  '16:9': 16 / 9,
  '1:1': 1,
  '4:5': 4 / 5,
  '3:4': 3 / 4,
  '4:3': 4 / 3,
};

/** Tỉ lệ khung hợp với ảnh: dọc → 9:16, hơi dọc → 4:5, ngang → 16:9, vuông → 1:1. */
export function aspectForImage(width: number, height: number): AspectRatio {
  if (!(width > 0 && height > 0)) return '9:16';
  const r = width / height;
  if (r > 1.15) return '16:9';
  if (r < 0.7) return '9:16';
  if (r < 0.9) return '4:5';
  return '1:1';
}

export function aiMetaOf(p: Project): AiMeta {
  return (p.meta ?? {}) as AiMeta;
}

function baseProject(id: string, name: string, now: number, aspect: AspectRatio): Project {
  return {
    schemaVersion: ENGINE_SCHEMA_VERSION,
    id,
    name,
    canvas: { aspect, background: { type: 'blur' } },
    fps: 30,
    main: [],
    overlays: [],
    audio: [],
    createdAt: now,
    updatedAt: now,
  };
}

/** Lớp chữ nhãn AI: nhỏ, góc trên phải, nền tối mờ để đọc được trên mọi ảnh. */
export function aiLabelOverlay(id: string, durationMs: number): TextOverlay {
  return {
    id,
    type: 'text',
    text: AI_LABEL_TEXT,
    startMs: 0,
    endMs: Math.max(1, Math.round(durationMs)),
    position: { x: 0.85, y: 0.045 },
    z: 1000,
    style: {
      size: 0.022,
      color: '#FFFFFF',
      bold: true,
      align: 'center',
      box: { color: '#73000000', padding: 0.35, radius: 0.5 },
    },
  };
}

/** Gắn nhãn AI vào dự án (thay nhãn cũ nếu có). Thay mặt thì khoá nhãn. */
export function withAiLabel(p: Project, kind: AiKind): Project {
  const meta = aiMetaOf(p);
  const labelId = meta.aiLabelId ?? `ai-label-${uid()}`;
  const locked = !!meta.aiLocked || kind === 'face-swap';
  const others = (p.overlays ?? []).filter((o) => o.id !== labelId);
  const nextMeta: AiMeta = { ...meta, aiLabel: true, aiLabelId: labelId, aiKind: meta.aiKind ?? kind };
  if (locked) nextMeta.aiLocked = true;
  return {
    ...p,
    overlays: [...others, aiLabelOverlay(labelId, projectDurationMs(p))],
    meta: { ...(p.meta ?? {}), ...nextMeta },
  };
}

/**
 * Giữ nhãn AI phủ hết video sau khi sửa. Nhãn khoá mà bị mất thì gắn lại. Không đổi gì thì trả về chính dự án cũ.
 */
export function syncAiLabel(p: Project): Project {
  const meta = aiMetaOf(p);
  if (!meta.aiLabel || !meta.aiLabelId) return p;
  const dur = Math.max(1, projectDurationMs(p));
  const overlays = p.overlays ?? [];
  const label = overlays.find((o) => o.id === meta.aiLabelId);
  if (!label) return meta.aiLocked ? withAiLabel(p, meta.aiKind ?? 'face-swap') : p;
  if (label.startMs === 0 && label.endMs === dur) return p;
  return { ...p, overlays: overlays.map((o) => (o.id === label.id ? { ...o, startMs: 0, endMs: dur } : o)) };
}

/**
 * Chốt chặn dùng trong mọi lần sửa của trình sửa: nhãn AI bị khoá (ảnh thay mặt) giữ nguyên chữ và kiểu như
 * trước khi sửa, không xoá được; mọi nhãn AI luôn phủ hết video. Không đổi gì thì trả về chính `next`.
 */
export function guardAiLabel(prev: Project, next: Project): Project {
  const meta = aiMetaOf(next);
  if (!meta.aiLabel || !meta.aiLabelId) return next;
  let out = next;
  if (meta.aiLocked) {
    const before = (prev.overlays ?? []).find((o) => o.id === meta.aiLabelId);
    const after = (next.overlays ?? []).find((o) => o.id === meta.aiLabelId);
    if (before && after !== before) {
      const rest = (next.overlays ?? []).filter((o) => o.id !== meta.aiLabelId);
      out = { ...next, overlays: [...rest, before] };
    }
  }
  return syncAiLabel(out);
}

/** Trình sửa hỏi trước khi xoá một lớp: nhãn AI của ảnh thay mặt không gỡ được. */
export function canRemoveOverlay(p: Project, overlayId: string): boolean {
  const meta = aiMetaOf(p);
  return !(meta.aiLocked && meta.aiLabelId === overlayId);
}

/** Trình sửa hỏi trước khi sửa chữ hay ẩn một lớp: nhãn khoá thì không cho đổi chữ, độ mờ, thời gian. */
export function isLockedOverlay(p: Project, overlayId: string): boolean {
  return !canRemoveOverlay(p, overlayId);
}

// ---------------------------------------------------------------------------------------------

export interface ImageInput {
  uri: string;
  width: number;
  height: number;
}

/**
 * Ảnh AI (thay mặt, hoạt hình, xoá phông, phong cách tranh, làm nét) thành video ngắn: một ảnh, phóng chậm, có nhãn
 * AI. Làm nét (AI_KINDS_WITHOUT_LABEL) không đổi nội dung ảnh nên không gắn nhãn.
 */
export function buildImageProject(opts: {
  id: string;
  name: string;
  now: number;
  image: ImageInput;
  kind: AiKind;
  durationMs?: number;
}): Project {
  const dur = Math.round(opts.durationMs ?? 5000);
  const aspect = aspectForImage(opts.image.width, opts.image.height);
  const clip: ImageClip = {
    id: uid(),
    type: 'image',
    uri: opts.image.uri,
    durationMs: dur,
    fit: 'cover',
    motion: {
      keyframes: [
        { atMs: 0, scale: 1, easing: 'linear' },
        { atMs: dur, scale: 1.1 },
      ],
    },
  };
  const p: Project = {
    ...baseProject(opts.id, opts.name, opts.now, aspect),
    main: [clip],
    fadeInMs: 300,
    fadeOutMs: 400,
  };
  return AI_KINDS_WITHOUT_LABEL.includes(opts.kind) ? p : withAiLabel(p, opts.kind);
}

/**
 * Ảnh động 3D: lớp nền là ảnh đã lấp chỗ người, phóng chậm và trôi một hướng; người tách nền là nhãn dán phủ đúng
 * chỗ cũ, trôi ngược hướng và phóng nhanh hơn, nên trông như có chiều sâu. Thêm hiệu ứng lọt sáng nhẹ.
 */
export function buildPhoto3dProject(opts: {
  id: string;
  name: string;
  now: number;
  /** Cỡ ảnh gốc (để nhãn dán người khớp đúng chỗ trên nền). */
  photo: { width: number; height: number };
  /** Nền đã lấp chỗ người (hoặc ảnh gốc nếu không có). */
  plateUri: string;
  /** PNG người nền trong suốt, cùng cỡ ảnh gốc. */
  cutoutUri: string;
  durationMs?: number;
  direction?: 'left' | 'right';
}): Project {
  const dur = Math.round(Math.min(8000, Math.max(5000, opts.durationMs ?? 6000)));
  const aspect = aspectForImage(opts.photo.width, opts.photo.height);
  const dir = opts.direction === 'right' ? 1 : -1;
  const bgMotion: Motion = {
    keyframes: [
      { atMs: 0, scale: 1, x: 0, easing: 'ease-in-out' },
      { atMs: dur, scale: 1.08, x: 0.03 * dir },
    ],
  };
  const subjectMotion: Motion = {
    keyframes: [
      { atMs: 0, scale: 1, x: 0, y: 0, easing: 'ease-in-out' },
      { atMs: dur, scale: 1.14, x: -0.025 * dir, y: -0.01 },
    ],
  };
  const photoAspect = opts.photo.width / Math.max(1, opts.photo.height);
  const subject: StickerOverlay = {
    id: uid(),
    type: 'sticker',
    uri: opts.cutoutUri,
    startMs: 0,
    endMs: dur,
    position: { x: 0.5, y: 0.5 },
    // Ảnh nền 'cover': ảnh dọc hơn khung thì vừa bề ngang, ảnh ngang hơn khung thì tràn ngang theo tỉ lệ.
    width: Math.max(1, photoAspect / ASPECT_VALUE[aspect]),
    motion: subjectMotion,
    z: 10,
  };
  const bg: ImageClip = {
    id: uid(),
    type: 'image',
    uri: opts.plateUri,
    durationMs: dur,
    fit: 'cover',
    motion: bgMotion,
    effects: [{ type: 'light-leak', intensity: 0.3, speed: 0.6 }],
  };
  const p: Project = {
    ...baseProject(opts.id, opts.name, opts.now, aspect),
    main: [bg],
    overlays: [subject],
    fadeInMs: 300,
    fadeOutMs: 500,
  };
  return withAiLabel(p, 'photo-3d');
}

const COSTUME_MOTIONS: readonly Motion['keyframes'][] = [
  [
    { atMs: 0, scale: 1, easing: 'linear' },
    { atMs: 1, scale: 1.12 },
  ],
  [
    { atMs: 0, scale: 1.12, y: 0.02, easing: 'linear' },
    { atMs: 1, scale: 1, y: 0 },
  ],
  [
    { atMs: 0, scale: 1.1, y: 0.03, easing: 'linear' },
    { atMs: 1, scale: 1.1, y: -0.03 },
  ],
];

/**
 * Video hoá thân: mỗi khung đã dựng (ảnh 1080×1920) là một đoạn phóng chậm, nối bằng chuyển cảnh, tiêu đề của từng
 * khung hiện ở phía trên.
 */
export function buildCostumeProject(opts: {
  id: string;
  name: string;
  now: number;
  images: { uri: string; title: string; accent?: string }[];
  perImageMs?: number;
  transition?: TransitionType;
}): Project {
  const per = Math.round(Math.max(2000, opts.perImageMs ?? 3500));
  const transition = opts.transition ?? 'zoom-fade';
  const main: ImageClip[] = opts.images.map((img, i) => ({
    id: uid(),
    type: 'image',
    uri: img.uri,
    durationMs: per,
    fit: 'cover',
    motion: {
      keyframes: COSTUME_MOTIONS[i % COSTUME_MOTIONS.length].map((k) => ({ ...k, atMs: k.atMs ? per : 0 })),
    },
    ...(i < opts.images.length - 1 ? { transitionOut: { type: transition, durationMs: 600 } } : {}),
  }));
  const titles: TextOverlay[] = opts.images.map((img, i) => ({
    id: uid(),
    type: 'text',
    text: img.title,
    startMs: i * per + (i ? 300 : 200),
    endMs: (i + 1) * per - 200,
    position: { x: 0.5, y: 0.12 },
    animationIn: { type: 'pop', durationMs: 400 },
    animationOut: { type: 'fade', durationMs: 300 },
    style: {
      size: 0.055,
      bold: true,
      color: '#FFFFFF',
      stroke: { color: img.accent && /^#[0-9a-f]{6}$/i.test(img.accent) ? img.accent : '#5b3fd6', width: 0.12 },
      shadow: { color: '#80000000', blur: 0.2, dy: 0.06 },
    },
  }));
  const p: Project = {
    ...baseProject(opts.id, opts.name, opts.now, '9:16'),
    main,
    overlays: titles,
    fadeInMs: 300,
    fadeOutMs: 500,
  };
  return withAiLabel(p, 'costume');
}

/** Thêm người đã tách nền vào dự án đang sửa làm nhãn dán (giữa khung, 60% bề ngang), kèm nhãn AI gỡ được. */
export function addCutoutSticker(
  p: Project,
  cutout: ImageInput,
  now: number,
  opts: { atMs?: number; id?: string } = {},
): Project {
  const total = projectDurationMs(p);
  const start = Math.max(0, Math.min(Math.round(opts.atMs ?? 0), Math.max(0, total - 500)));
  const end = total > start ? total : start + 3000;
  const sticker: StickerOverlay = {
    id: opts.id ?? uid(),
    type: 'sticker',
    uri: cutout.uri,
    startMs: start,
    endMs: end,
    position: { x: 0.5, y: 0.55 },
    width: 0.6,
  };
  return withAiLabel({ ...p, overlays: [...(p.overlays ?? []), sticker], updatedAt: now }, 'remove-bg');
}

/** Mọi URI file một dự án dùng (clip, nhãn dán, nhạc), để dọn file AI không còn ai dùng. */
export function projectUris(p: Project): string[] {
  const out: string[] = [];
  for (const c of p.main) out.push(c.uri);
  for (const o of p.overlays ?? []) if (o.type === 'sticker') out.push(o.uri);
  for (const a of p.audio ?? []) out.push(a.uri);
  return out;
}
