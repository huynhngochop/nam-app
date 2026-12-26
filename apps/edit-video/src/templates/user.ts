/**
 * Mẫu do người dùng tự tạo (F3): lưu "dáng" của một dự án (độ dài từng ô, cách chuyển động, bộ lọc, chuyển cảnh,
 * chữ, nhạc có sẵn) mà không giữ ảnh/video nào. Dùng lại bằng cách đặt ảnh/video mới vào các ô.
 *
 * Thuần TypeScript, không chạm máy. File mẫu nhập từ ngoài đi qua `parseUserTemplate` (chặn đường dẫn file, clamp
 * số liệu) nên không mang được URI hay nhãn dán ảnh vào máy người khác.
 */
import { ENGINE_SCHEMA_VERSION } from '../engine/types';
import type { AudioClip, MainClip, Project, TextOverlay } from '../engine/types';
import { clipDurationMs } from '../engine/timeline';
import type { MediaRef } from './apply';
import { TemplateApplyError } from './apply';

export const USER_TEMPLATE_VERSION = 1;
const MAX_SLOTS = 60;
const MAX_TEXTS = 20;
const MAX_SLOT_MS = 60_000;
const MIN_SLOT_MS = 200;
const MIN_SPEED = 0.5;
const ASPECTS = ['9:16', '16:9', '1:1', '4:5'] as const;

/** Phần "vẻ ngoài" của một clip được giữ lại trong mẫu. */
const LOOK_KEYS = [
  'fit',
  'motion',
  'filter',
  'transitionOut',
  'background',
  'flipH',
  'flipV',
  'effects',
  'animationIn',
  'animationOut',
  'beauty',
] as const;
type LookKey = (typeof LOOK_KEYS)[number];
export type SlotLook = Partial<Pick<MainClip, LookKey>>;

export type UserSlot = { durationMs: number; look: SlotLook };
export type UserText = {
  startMs: number;
  endMs: number;
  overlay: Omit<TextOverlay, 'id' | 'startMs' | 'endMs' | 'words'>;
};

export type UserTemplate = {
  v: number;
  id: string;
  name: string;
  createdAt: number;
  aspect: (typeof ASPECTS)[number];
  background?: Project['canvas']['background'];
  slots: UserSlot[];
  texts: UserText[];
  /** Mã bài nhạc có sẵn trong app (không nhúng file nhạc). */
  musicId?: string;
  musicVolume?: number;
};

const pick = (c: MainClip): SlotLook => {
  const look: Record<string, unknown> = {};
  for (const k of LOOK_KEYS)
    if ((c as unknown as Record<string, unknown>)[k] !== undefined)
      look[k] = (c as unknown as Record<string, unknown>)[k];
  return look as SlotLook;
};

/** Dựng mẫu từ một dự án. Trả null nếu dự án chưa có clip nào. */
export function userTemplateFromProject(
  p: Project,
  opts: { id: string; name: string; now: number; musicId?: string },
): UserTemplate | null {
  if (!p.main.length) return null;
  const slots = p.main.slice(0, MAX_SLOTS).map((c) => ({ durationMs: clipDurationMs(c), look: pick(c) }));
  const texts: UserText[] = [];
  for (const o of p.overlays ?? []) {
    if (o.type !== 'text' || texts.length >= MAX_TEXTS) continue;
    const { id: _id, startMs, endMs, words: _w, ...rest } = o;
    texts.push({ startMs, endMs, overlay: rest });
  }
  const music = p.audio?.find((a) => a.kind === 'music');
  const t: UserTemplate = {
    v: USER_TEMPLATE_VERSION,
    id: opts.id,
    name: opts.name.trim().slice(0, 60) || 'Mẫu của tôi',
    createdAt: opts.now,
    aspect: p.canvas.aspect as UserTemplate['aspect'],
    slots,
    texts,
  };
  if (p.canvas.background) t.background = p.canvas.background;
  if (opts.musicId) {
    t.musicId = opts.musicId;
    if (music?.volume !== undefined) t.musicVolume = music.volume;
  }
  return t;
}

/** Tổng độ dài các ô, ms. */
export const userTemplateDurationMs = (t: UserTemplate): number => t.slots.reduce((s, x) => s + x.durationMs, 0);

/** Áp mẫu lên ảnh/video mới. Cùng chính sách độ dài với `applyTemplate`. */
export function applyUserTemplate(
  tpl: UserTemplate,
  media: MediaRef[],
  opts: { projectId: string; name?: string; now: number; music?: { uri: string; durationMs: number } },
): Project {
  if (!media.length) throw new TemplateApplyError('Cần ít nhất 1 ảnh hoặc video');
  for (const m of media)
    if (m.kind === 'video' && !(m.durationMs && m.durationMs > 0))
      throw new TemplateApplyError(`Video thiếu độ dài: ${m.uri}`);
  const base = tpl.slots;
  const slots = base.slice();
  // Nhiều file hơn ô: nối thêm theo nhịp của mẫu (bỏ ô đầu).
  for (let i = 0; slots.length < media.length; i++) slots.push(base[base.length > 1 ? 1 + (i % (base.length - 1)) : 0]);

  const main: MainClip[] = [];
  const starts: number[] = [];
  const lengths: number[] = [];
  let t = 0;
  slots.forEach((slot, i) => {
    const m = media[i % media.length];
    const id = `${opts.projectId}-c${i}`;
    let duration = slot.durationMs;
    const look = JSON.parse(JSON.stringify(slot.look)) as SlotLook;
    if (m.kind === 'video') {
      const vd = m.durationMs!;
      let speed = 1;
      let trimIn = 0;
      if (vd >= duration) trimIn = Math.round(Math.min((vd - duration) / 3, 3000));
      else {
        speed = Math.max(MIN_SPEED, vd / duration);
        duration = Math.min(duration, Math.floor(vd / speed));
      }
      speed = Math.round(speed * 1000) / 1000;
      const clip: MainClip = {
        ...look,
        type: 'video',
        id,
        uri: m.uri,
        trimInMs: trimIn,
        trimOutMs: Math.min(vd, trimIn + Math.round(duration * speed)),
      };
      if (speed !== 1) clip.speed = speed;
      main.push(clip);
    } else {
      main.push({ ...look, type: 'image', id, uri: m.uri, durationMs: duration });
    }
    starts.push(t);
    lengths.push(duration);
    t += duration;
  });
  main[main.length - 1] && delete main[main.length - 1].transitionOut;
  main.forEach((c, i) => {
    if (!c.transitionOut || i === main.length - 1) return;
    const cap = Math.floor(Math.min(lengths[i], lengths[i + 1]) / 2);
    if (cap < 100) delete c.transitionOut;
    else c.transitionOut = { ...c.transitionOut, durationMs: Math.min(c.transitionOut.durationMs ?? cap, cap) };
  });
  const total = t;
  const baseTotal = userTemplateDurationMs(tpl);

  const overlays: TextOverlay[] = [];
  tpl.texts.forEach((tx, i) => {
    // Chữ chạm cuối mẫu thì kéo theo cuối dự án mới.
    const startMs = Math.min(tx.startMs, total);
    const endMs = tx.endMs >= baseTotal ? total : Math.min(tx.endMs, total);
    if (endMs - startMs < 100) return;
    overlays.push({ ...tx.overlay, type: 'text', id: `${opts.projectId}-t${i}`, startMs, endMs } as TextOverlay);
  });

  const audio: AudioClip[] = [];
  if (opts.music) {
    const clip: AudioClip = {
      id: `${opts.projectId}-a0`,
      uri: opts.music.uri,
      kind: 'music',
      startMs: 0,
      trimInMs: 0,
      trimOutMs: opts.music.durationMs,
      durationMs: total,
      fadeOutMs: Math.min(1500, Math.round(total / 4)),
    };
    if (opts.music.durationMs < total) clip.loop = true;
    if (tpl.musicVolume !== undefined) clip.volume = tpl.musicVolume;
    audio.push(clip);
  }
  const project: Project = {
    schemaVersion: ENGINE_SCHEMA_VERSION,
    id: opts.projectId,
    name: opts.name ?? tpl.name,
    canvas: { aspect: tpl.aspect, ...(tpl.background ? { background: tpl.background } : {}) },
    fps: 30,
    main,
    overlays,
    createdAt: opts.now,
    updatedAt: opts.now,
    meta: { source: 'user-template', templateId: tpl.id },
  } as Project;
  if (audio.length) project.audio = audio;
  return project;
}

/* ---------------------------------------------------------------- Nhập / xuất file */

export const serializeUserTemplate = (t: UserTemplate): string => JSON.stringify(t);

const num = (v: unknown, lo: number, hi: number, d: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;

/** Gỡ mọi chuỗi trông như đường dẫn file / URL trong cây dữ liệu (nền ảnh, ảnh của hiệu ứng...). */
function scrub(v: unknown, depth = 0): unknown {
  if (depth > 6) return undefined;
  if (Array.isArray(v)) return v.slice(0, 50).map((x) => scrub(x, depth + 1));
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      if (k === 'uri' || k === 'url' || k === 'path' || k === 'src') continue;
      if (k === '__proto__' || k === 'constructor') continue;
      const s = scrub(x, depth + 1);
      if (s !== undefined) out[k] = s;
    }
    return out;
  }
  if (typeof v === 'string') return /^(file|content|https?|data):/i.test(v) ? undefined : v.slice(0, 2000);
  return v;
}

/** Đọc file mẫu từ ngoài. Trả null nếu không hợp lệ. Luôn cấp mã mới, bỏ URI, kẹp giới hạn. */
export function parseUserTemplate(json: string, newId: string, now: number): UserTemplate | null {
  if (json.length > 500_000) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== USER_TEMPLATE_VERSION) return null;
  if (!ASPECTS.includes(r.aspect as never)) return null;
  if (!Array.isArray(r.slots) || !r.slots.length) return null;
  const slots: UserSlot[] = r.slots.slice(0, MAX_SLOTS).map((s) => {
    const o = (s ?? {}) as Record<string, unknown>;
    const lookIn = (o.look ?? {}) as Record<string, unknown>;
    const look: Record<string, unknown> = {};
    for (const k of LOOK_KEYS) if (lookIn[k] !== undefined) look[k] = scrub(lookIn[k]);
    return { durationMs: num(o.durationMs, MIN_SLOT_MS, MAX_SLOT_MS, 2000), look: look as SlotLook };
  });
  const texts: UserText[] = [];
  if (Array.isArray(r.texts))
    for (const x of r.texts.slice(0, MAX_TEXTS)) {
      const o = (x ?? {}) as Record<string, unknown>;
      const ov = scrub(o.overlay) as Record<string, unknown> | undefined;
      if (!ov || typeof ov.text !== 'string' || ov.type !== 'text') continue;
      const startMs = num(o.startMs, 0, 3_600_000, 0);
      const endMs = num(o.endMs, startMs + 100, 3_600_000, startMs + 1000);
      texts.push({ startMs, endMs, overlay: ov as UserText['overlay'] });
    }
  const t: UserTemplate = {
    v: USER_TEMPLATE_VERSION,
    id: newId,
    name: typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 60) : 'Mẫu nhập vào',
    createdAt: now,
    aspect: r.aspect as UserTemplate['aspect'],
    slots,
    texts,
  };
  const bg = scrub(r.background) as { type?: string; color?: string } | undefined;
  if (bg && bg.type === 'color' && typeof bg.color === 'string') t.background = bg as UserTemplate['background'];
  if (typeof r.musicId === 'string') t.musicId = r.musicId.slice(0, 40);
  if (typeof r.musicVolume === 'number') t.musicVolume = num(r.musicVolume, 0, 2, 1);
  return t;
}
