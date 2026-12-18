/**
 * Áp template vào ảnh/video của người dùng, ra một Project (hợp đồng bộ máy video, schema 1) để xem trước và xuất.
 *
 * - Ít tệp hơn số ô: lặp lại tệp theo vòng (fit 'repeat') hoặc chỉ giữ số ô bằng số tệp (fit 'trim').
 * - Nhiều tệp hơn số ô: nối thêm ô theo đúng nhịp của mẫu để dùng hết tệp (extend, mặc định bật).
 * - Video dài hơn ô: lấy đoạn gần đầu-giữa. Video ngắn hơn ô: chạy chậm lại (tối thiểu 0,5x), vẫn thiếu thì
 *   ô ngắn lại theo video.
 * - Chữ mẫu được thay bằng `texts` (theo thứ tự chữ trong mẫu) nếu có.
 *
 * Toàn bộ nội dung mẫu được chép vào Project, nên dự án đã lưu không đổi khi bộ sinh đổi phiên bản.
 */
import { ENGINE_SCHEMA_VERSION } from '../engine/types';
import type { AudioClip, MainClip, Project, TextOverlay } from '../engine/types';
import { fitTransition, GEN_VERSION } from './generator';
import { PALETTE_BY_ID } from './library';
import { engineFilter, engineMotion, engineTextAnim, engineTextLayout, engineTransition } from './render';
import type { TemplateDef, TemplateSlot } from './types';

/** Một ảnh hoặc video người dùng chọn. Video cần độ dài (lấy từ probe() của bộ máy). */
export type MediaRef = { uri: string; kind: 'image' | 'video'; durationMs?: number };

export type ApplyOptions = {
  fit?: 'repeat' | 'trim';
  extend?: boolean;
  /** Chữ thay cho chữ mẫu, theo thứ tự `template.texts`. Chuỗi rỗng giữ chữ mẫu. */
  texts?: string[];
  music?: { uri: string; durationMs: number; volume?: number };
  /** 0..1, mặc định 1. */
  filterIntensity?: number;
  /** Đổi mã font của template ('be-vietnam-pro'…) thành URI file font đã copy ra máy. Không có thì dùng font hệ thống. */
  resolveFont?: (fontId: string) => string | undefined;
  projectId?: string;
  name?: string;
  now?: number;
};

export class TemplateApplyError extends Error {}

const MIN_SPEED = 0.5;

export function applyTemplate(template: TemplateDef, media: MediaRef[], opts: ApplyOptions = {}): Project {
  if (!media.length) throw new TemplateApplyError('Cần ít nhất 1 ảnh hoặc video');
  for (const m of media)
    if (m.kind === 'video' && !(m.durationMs && m.durationMs > 0))
      throw new TemplateApplyError(`Video thiếu độ dài: ${m.uri}`);

  const base = template.slots;
  let slots: TemplateSlot[];
  if (media.length >= base.length) {
    slots = base.slice();
    if (opts.extend !== false)
      // Nối thêm ô theo nhịp của mẫu (bỏ ô đầu vì thường là ô mở màn).
      for (let i = 0; slots.length < media.length; i++) slots.push(base[1 + (i % Math.max(1, base.length - 1))]);
  } else {
    slots = opts.fit === 'trim' ? base.slice(0, media.length) : base.slice();
  }
  // Ô cuối luôn là ô kết của mẫu để giữ nhịp kết thúc.
  if (slots.length > 1 && slots[slots.length - 1] !== base[base.length - 1])
    slots[slots.length - 1] = base[base.length - 1];

  const now = opts.now ?? Date.now();
  const id = opts.projectId ?? `p-${now}`;
  const intensity = opts.filterIntensity ?? 1;
  const main: MainClip[] = [];
  const starts: number[] = [];
  const lengths: number[] = [];
  let t = 0;
  slots.forEach((slot, i) => {
    const m = media[i % media.length];
    const clipId = `${id}-c${i}`;
    let duration = slot.durationMs;
    const filter = engineFilter(slot.filter, intensity);
    if (m.kind === 'video') {
      const vd = m.durationMs!;
      let speed = 1;
      let trimIn = 0;
      if (vd >= duration) {
        trimIn = Math.round(Math.min((vd - duration) / 3, 3000));
      } else {
        speed = Math.max(MIN_SPEED, vd / duration);
        duration = Math.min(duration, Math.floor(vd / speed));
      }
      speed = Math.round(speed * 1000) / 1000;
      const clip: MainClip = {
        type: 'video',
        id: clipId,
        uri: m.uri,
        trimInMs: trimIn,
        trimOutMs: Math.min(vd, trimIn + Math.round(duration * speed)),
      };
      if (speed !== 1) clip.speed = speed;
      // Video tự chuyển động, chỉ giữ cú giật nhịp.
      if (slot.motion === 'punch') clip.motion = engineMotion('punch', duration);
      if (filter) clip.filter = filter;
      main.push(clip);
    } else {
      const clip: MainClip = { type: 'image', id: clipId, uri: m.uri, durationMs: duration };
      const motion = engineMotion(slot.motion, duration);
      if (motion) clip.motion = motion;
      if (filter) clip.filter = filter;
      main.push(clip);
    }
    starts.push(t);
    lengths.push(duration);
    t += duration;
  });
  // Chuyển cảnh tính lại theo độ dài thật của ô (ô có thể ngắn đi vì video ngắn).
  main.forEach((c, i) => {
    const tr = slots[i].transition;
    if (!tr || i === main.length - 1) return;
    const fit = fitTransition(tr.id, lengths[i], lengths[i + 1]);
    if (fit) c.transitionOut = { type: engineTransition(tr.id), durationMs: Math.min(tr.durationMs, fit.durationMs) };
  });
  const total = t;

  const palette = PALETTE_BY_ID.get(template.palette) ?? PALETTE_BY_ID.get('toi-gian')!;
  const n = main.length;
  const last = n - 1;
  const hasEnding = template.texts.some((x) => x.role === 'ending');
  const overlays: TextOverlay[] = [];
  template.texts.forEach((tx, i) => {
    // Chữ kết luôn ở ô cuối; chữ khác giữ vị trí, bỏ nếu ô không còn hoặc trùng ô kết.
    const ending = tx.role === 'ending';
    if (ending && n === 1) return;
    const from = ending ? last : tx.fromSlot;
    const to = ending ? last : Math.min(tx.toSlot, hasEnding && n > 1 ? last - 1 : last);
    if (!ending && (from > to || (hasEnding && n > 1 && from >= last))) return;
    const startMs = starts[from];
    const endMs = starts[to] + lengths[to];
    const { position, style } = engineTextLayout(tx.layout, tx.role, palette, opts.resolveFont?.(tx.font));
    const anim = engineTextAnim(tx.anim);
    const animMs = Math.min(400, Math.round((endMs - startMs) / 4));
    overlays.push({
      type: 'text',
      id: `${id}-t${i}`,
      startMs,
      endMs,
      position,
      text: opts.texts?.[i]?.trim() || tx.text,
      style,
      animationIn: { type: anim, durationMs: animMs },
      animationOut: { type: 'fade', durationMs: Math.min(250, animMs) },
    });
  });

  const audio: AudioClip[] = [];
  if (opts.music) {
    const md = opts.music.durationMs;
    const clip: AudioClip = {
      id: `${id}-a0`,
      uri: opts.music.uri,
      kind: 'music',
      startMs: 0,
      trimInMs: 0,
      trimOutMs: md,
      durationMs: total,
      fadeOutMs: Math.min(1500, Math.round(total / 4)),
    };
    if (md < total) clip.loop = true;
    if (opts.music.volume !== undefined) clip.volume = opts.music.volume;
    audio.push(clip);
  }

  const project: Project = {
    schemaVersion: ENGINE_SCHEMA_VERSION,
    id,
    name: opts.name ?? template.name,
    canvas: { aspect: template.aspect, background: { type: 'color', color: palette.bg } },
    fps: 30,
    main,
    overlays,
    createdAt: now,
    updatedAt: now,
    meta: {
      source: 'template',
      templateId: template.id,
      templateVersion: template.source === 'gen' ? GEN_VERSION : 0,
      fonts: template.texts.map((x) => x.font),
    },
  };
  if (audio.length) project.audio = audio;
  return project;
}

/** Độ dài trên timeline của một clip chính, ms. */
export function clipLengthMs(c: MainClip): number {
  return c.type === 'image' ? c.durationMs : Math.round((c.trimOutMs - (c.trimInMs ?? 0)) / (c.speed ?? 1));
}

/**
 * Khoác "kiểu" của template lên một Project đã dựng sẵn (ví dụ video từ ảnh của phần D): bộ lọc, chuyển cảnh, màu
 * nền, kiểu và hiệu ứng chữ. Giữ nguyên clip, thứ tự, thời lượng, chuyển động, nội dung chữ và âm thanh.
 * Trả về Project mới, không sửa bản cũ.
 */
export function restyleProject(
  project: Project,
  template: TemplateDef,
  opts: Pick<ApplyOptions, 'filterIntensity' | 'resolveFont'> & { now?: number } = {},
): Project {
  const slots = template.slots;
  const palette = PALETTE_BY_ID.get(template.palette) ?? PALETTE_BY_ID.get('toi-gian')!;
  const intensity = opts.filterIntensity ?? 1;
  const lengths = project.main.map(clipLengthMs);
  const main = project.main.map((c, i) => {
    const slot = slots[i % slots.length];
    const next = { ...c };
    const filter = engineFilter(slot.filter, intensity);
    if (filter) next.filter = filter;
    else delete next.filter;
    delete next.transitionOut;
    // Ô cuối của mẫu không có chuyển cảnh; khi lặp vòng thì nối bằng chuyển cảnh của ô đầu.
    const tr = slot.transition ?? slots[0].transition;
    if (tr && i < project.main.length - 1) {
      const fit = fitTransition(tr.id, lengths[i], lengths[i + 1]);
      if (fit)
        next.transitionOut = { type: engineTransition(tr.id), durationMs: Math.min(tr.durationMs, fit.durationMs) };
    }
    return next;
  });
  const title = template.texts.find((x) => x.role === 'title') ?? template.texts[0];
  const caption = template.texts.find((x) => x.role === 'caption') ?? title;
  const overlays = project.overlays?.map((o, i) => {
    if (o.type !== 'text' || !title) return o;
    const src = i === 0 ? title : caption;
    const { position, style } = engineTextLayout(src.layout, src.role, palette, opts.resolveFont?.(src.font));
    return {
      ...o,
      position,
      style,
      animationIn: { type: engineTextAnim(src.anim), durationMs: o.animationIn?.durationMs ?? 400 },
    };
  });
  const background = project.canvas.background;
  const out: Project = {
    ...project,
    canvas: {
      ...project.canvas,
      background: background?.type === 'blur' ? background : { type: 'color', color: palette.bg },
    },
    main,
    meta: { ...project.meta, templateId: template.id, templateVersion: template.source === 'gen' ? GEN_VERSION : 0 },
  };
  if (overlays) out.overlays = overlays;
  if (opts.now !== undefined) out.updatedAt = opts.now;
  return out;
}
