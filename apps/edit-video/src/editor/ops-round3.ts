/**
 * Thao tác thuần của đợt 3 cho màn chỉnh sửa (cùng kiểu ops.ts: không đổi dữ liệu cũ, không đổi gì thì trả lại đúng dự
 * án cũ để lịch sử hoàn tác bỏ qua). Chạy được trong test Node.
 *
 * - Lớp video chồng (`VideoOverlay`): thêm, sửa, cắt, hoà trộn, mặt nạ, viền, bo góc.
 * - Phông xanh, tách nền, làm đẹp: áp cho đoạn trên lớp chính hoặc lớp video chồng (`LayerRef`).
 * - Nhãn dán ảnh (vector đã dựng PNG) và chuyển động lặp (`OverlayLoop`).
 * - Phụ đề tự động (lớp chữ có `words`), giọng đọc (AudioClip 'voice'), bộ lọc phim (LUT).
 */
import { MAX_SPEED, MIN_CLIP_MS, MIN_SPEED } from '../engine/catalog';
import type {
  AudioClip,
  Beauty,
  BlendMode,
  CaptionWord,
  ChromaKey,
  Cutout,
  Filter,
  LayerMask,
  MainClip,
  MaskShape,
  Overlay,
  OverlayLoop,
  Project,
  StickerOverlay,
  TextOverlay,
  VideoOverlay,
} from '../engine/types';
import { metaOf, type ProjectMeta } from './model';
import { IMAGE_DEFAULT_MS, projectMs, type MediaInput } from './ops';
import { LOOP_SPEED_MAX, LOOP_SPEED_MIN } from '../resources/stickers';

const touch = (p: Project, now: number): Project => ({ ...p, updatedAt: now });
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const clampN = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const unit = (v: number) => r2(clampN(v, 0, 1));
const withMeta = (p: Project, patch: Partial<ProjectMeta>): Project => ({ ...p, meta: { ...metaOf(p), ...patch } });

/** Bỏ các khoá có giá trị undefined (giữ JSON dự án gọn, so sánh "không đổi" chính xác). */
function compact<T extends object>(o: T): T {
  const out = { ...o };
  for (const k of Object.keys(out) as (keyof T)[]) if (out[k] === undefined) delete out[k];
  return out;
}

function mapOverlay(p: Project, id: string, f: (o: Overlay) => Overlay, now: number): Project {
  const list = p.overlays ?? [];
  const i = list.findIndex((o) => o.id === id);
  if (i < 0) return p;
  const next = f(list[i]);
  if (next === list[i] || same(next, list[i])) return p;
  const overlays = list.slice();
  overlays[i] = next;
  return touch({ ...p, overlays }, now);
}

function mapMain(p: Project, id: string, f: (c: MainClip) => MainClip, now: number): Project {
  const i = p.main.findIndex((c) => c.id === id);
  if (i < 0) return p;
  const next = f(p.main[i]);
  if (next === p.main[i] || same(next, p.main[i])) return p;
  const main = p.main.slice();
  main[i] = next;
  return touch({ ...p, main }, now);
}

function rangeAt(p: Project, at: number, ms: number): { startMs: number; endMs: number } {
  const total = projectMs(p);
  const startMs = Math.max(0, Math.min(Math.round(at), Math.max(0, total - MIN_CLIP_MS)));
  const endMs = Math.min(Math.max(total, startMs + MIN_CLIP_MS), startMs + Math.max(MIN_CLIP_MS, Math.round(ms)));
  return { startMs, endMs };
}

/* ================================================================== Đoạn chính hoặc lớp video chồng */

/** Thứ mang phông xanh / tách nền / làm đẹp: đoạn trên lớp chính hoặc lớp video chồng. */
export type LayerRef = { kind: 'clip' | 'layer'; id: string };

/** Phần chung của MainClip và VideoOverlay mà các thao tác dưới đây sửa. */
type Visual = { chromaKey?: ChromaKey; cutout?: Cutout; beauty?: Beauty };

export function layerOf(p: Project, ref: LayerRef): (MainClip | VideoOverlay) | undefined {
  if (ref.kind === 'clip') return p.main.find((c) => c.id === ref.id);
  const o = (p.overlays ?? []).find((x) => x.id === ref.id);
  return o?.type === 'video' ? o : undefined;
}

function patchVisual(p: Project, ref: LayerRef, f: (v: Visual) => Visual, now: number): Project {
  const apply = <T extends Visual>(x: T): T => compact({ ...x, ...f(x) }) as T;
  if (ref.kind === 'clip') return mapMain(p, ref.id, (c) => apply(c), now);
  return mapOverlay(p, ref.id, (o) => (o.type === 'video' ? apply(o) : o), now);
}

/* ------------------------------------------------------------------ Phông xanh */

export const CHROMA_DEFAULT: Required<ChromaKey> = { color: '#00FF00', similarity: 0.4, smoothness: 0.1, spill: 0.3 };
/** Màu gợi ý: xanh lá, xanh dương phông chụp, trắng, đen. */
export const CHROMA_SWATCHES = ['#00FF00', '#00B140', '#0047BB', '#0000FF', '#FFFFFF', '#000000'] as const;

/** '#rgb', '#rrggbb', 'rrggbb' → '#RRGGBB'; sai thì undefined. */
export function normalizeHex(input: string): string | undefined {
  let v = input.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(v)) v = v.replace(/(.)/g, '$1$1');
  if (!/^[0-9a-f]{6}$/i.test(v)) return undefined;
  return `#${v.toUpperCase()}`;
}

/** Bật/sửa phông xanh (gộp với giá trị cũ), `null` để tắt. */
export function setChromaKey(p: Project, ref: LayerRef, patch: ChromaKey | null, now: number): Project {
  return patchVisual(
    p,
    ref,
    (v) => {
      if (!patch) return { chromaKey: undefined };
      const cur = { ...CHROMA_DEFAULT, ...v.chromaKey };
      const next = { ...cur, ...compact(patch) };
      return {
        chromaKey: {
          color: normalizeHex(next.color) ?? cur.color,
          similarity: unit(next.similarity),
          smoothness: unit(next.smoothness),
          spill: unit(next.spill),
        },
      };
    },
    now,
  );
}

/* ------------------------------------------------------------------ Tách nền (rãnh mặt nạ .evmask) */

export type CutoutBackground = NonNullable<Cutout['background']>;
export const CUTOUT_BACKGROUNDS: readonly CutoutBackground[] = ['transparent', 'color', 'blur', 'image'];

/** Gắn rãnh mặt nạ vừa phân tích. Giữ cách đặt nền cũ nếu đã có. */
export function setCutoutMask(p: Project, ref: LayerRef, maskUri: string, now: number): Project {
  if (!maskUri) return p;
  return patchVisual(
    p,
    ref,
    (v) => ({ cutout: { feather: 0.3, background: 'transparent', ...v.cutout, mask: { uri: maskUri } } }),
    now,
  );
}

/** Sửa cách hiện phần nền (chỉ khi đã có mặt nạ). */
export function updateCutout(p: Project, ref: LayerRef, patch: Partial<Omit<Cutout, 'mask'>>, now: number): Project {
  return patchVisual(
    p,
    ref,
    (v) => {
      if (!v.cutout) return {};
      const next: Cutout = compact({ ...v.cutout, ...patch });
      if (next.feather !== undefined) next.feather = unit(next.feather);
      if (next.color !== undefined) next.color = normalizeHex(next.color) ?? v.cutout.color;
      if (next.background !== 'color') delete next.color;
      if (next.background !== 'image') delete next.imageUri;
      if (next.background === 'color' && !next.color) next.color = '#00FF00';
      if (next.background === 'image' && !next.imageUri) next.background = v.cutout.background ?? 'transparent';
      if (!next.invert) delete next.invert;
      return { cutout: next };
    },
    now,
  );
}

export function clearCutout(p: Project, ref: LayerRef, now: number): Project {
  return patchVisual(p, ref, () => ({ cutout: undefined }), now);
}

/* ------------------------------------------------------------------ Làm đẹp */

export type BeautyKey = 'smooth' | 'whiten' | 'slim' | 'eyes';
export const BEAUTY_KEYS: readonly BeautyKey[] = ['smooth', 'whiten', 'slim', 'eyes'];
/** Thanh cần rãnh mốc mặt (phân tích một lần). */
export const BEAUTY_NEEDS_TRACK: readonly BeautyKey[] = ['slim', 'eyes'];

/** Đặt một thanh làm đẹp (0 là bỏ). Hết thanh và không còn rãnh mặt thì bỏ cả mục. */
export function setBeauty(p: Project, ref: LayerRef, key: BeautyKey, value: number, now: number): Project {
  return patchVisual(
    p,
    ref,
    (v) => {
      const next: Beauty = { ...v.beauty };
      const x = unit(value);
      if (x === 0) delete next[key];
      else next[key] = x;
      const hasValue = BEAUTY_KEYS.some((k) => (next[k] ?? 0) > 0);
      return { beauty: hasValue || next.track ? next : undefined };
    },
    now,
  );
}

export function setBeautyTrack(p: Project, ref: LayerRef, faceUri: string, now: number): Project {
  if (!faceUri) return p;
  return patchVisual(p, ref, (v) => ({ beauty: { ...v.beauty, track: { uri: faceUri } } }), now);
}

export function clearBeauty(p: Project, ref: LayerRef, now: number): Project {
  return patchVisual(p, ref, () => ({ beauty: undefined }), now);
}

/** Thanh này cần rãnh mặt mà chưa có. */
export function beautyNeedsTrack(b: Beauty | undefined, key: BeautyKey): boolean {
  return BEAUTY_NEEDS_TRACK.includes(key) && !b?.track;
}

/* ================================================================== Lớp video chồng */

export const VIDEO_LAYER_WIDTH = 0.5;
export const LAYER_RADIUS_MAX = 0.5;
export const LAYER_BORDER_MAX = 0.1;

/**
 * Thêm lớp video (hoặc ảnh) chồng lên tại đầu phát, giữa khung, rộng nửa khung. Video dài bằng đoạn gốc (không quá hết
 * video), ảnh 3 giây. Ghi độ dài file gốc (giới hạn cắt) và tỉ lệ khung (vẽ khung chọn).
 */
export function addVideoLayer(p: Project, id: string, m: MediaInput, at: number, now: number): Project {
  if (!p.main.length || !m.uri) return p;
  const isVideo = m.kind === 'video' && !!m.durationMs;
  const src = isVideo ? Math.max(MIN_CLIP_MS, Math.round(m.durationMs!)) : 0;
  const item: VideoOverlay = {
    id,
    type: 'video',
    uri: m.uri,
    kind: isVideo ? 'video' : 'image',
    ...rangeAt(p, at, isVideo ? src : IMAGE_DEFAULT_MS),
    position: { x: 0.5, y: 0.5 },
    width: VIDEO_LAYER_WIDTH,
  };
  if (isVideo) {
    item.trimInMs = 0;
    item.trimOutMs = src;
  }
  const meta = metaOf(p);
  const patch: Partial<ProjectMeta> = {};
  if (isVideo && !meta.sources?.[m.uri]) patch.sources = { ...meta.sources, [m.uri]: src };
  if (m.width && m.height) patch.aspects = { ...meta.aspects, [m.uri]: r3(m.width / m.height) };
  const next = touch({ ...p, overlays: [...(p.overlays ?? []), item] }, now);
  return Object.keys(patch).length ? withMeta(next, patch) : next;
}

/** Sửa lớp video chồng; giá trị được kẹp trong giới hạn của hợp đồng, `undefined` là bỏ trường. */
export function updateVideoLayer(
  p: Project,
  id: string,
  patch: Partial<Omit<VideoOverlay, 'id' | 'type' | 'uri'>>,
  now: number,
): Project {
  return mapOverlay(
    p,
    id,
    (o) => {
      if (o.type !== 'video') return o;
      const n: VideoOverlay = { ...o, ...patch };
      for (const k of Object.keys(patch) as (keyof typeof patch)[]) if (patch[k] === undefined) delete n[k];
      if (n.opacity !== undefined) n.opacity = unit(n.opacity);
      if (n.volume !== undefined) n.volume = r2(clampN(n.volume, 0, 2));
      if (n.speed !== undefined) n.speed = r2(clampN(n.speed, MIN_SPEED, MAX_SPEED));
      if (n.width !== undefined) n.width = r3(clampN(n.width, 0.05, 2));
      if (n.radius !== undefined) n.radius = r3(clampN(n.radius, 0, LAYER_RADIUS_MAX));
      if (n.radius === 0) delete n.radius;
      if (n.border) {
        const w = r3(clampN(n.border.width, 0, LAYER_BORDER_MAX));
        if (w === 0) delete n.border;
        else n.border = { color: normalizeHex(n.border.color) ?? '#FFFFFF', width: w };
      }
      if (n.blend === 'normal') delete n.blend;
      if (n.opacity === 1) delete n.opacity;
      if (n.volume === 1) delete n.volume;
      if (n.speed === 1) delete n.speed;
      if (!n.flipH) delete n.flipH;
      if (!n.flipV) delete n.flipV;
      n.startMs = Math.max(0, Math.round(n.startMs));
      n.endMs = Math.max(n.startMs + MIN_CLIP_MS, Math.round(n.endMs));
      return n;
    },
    now,
  );
}

/** Độ dài file gốc của lớp video (ms), không biết thì đoạn đang dùng. */
export function layerSourceMs(p: Project, o: VideoOverlay): number {
  return Math.max(metaOf(p).sources?.[o.uri] ?? 0, o.trimOutMs ?? 0);
}

/**
 * Cắt lớp video theo thời gian file gốc. Độ dài lớp trên timeline theo đoạn mới (chia tốc độ), không quá hết video.
 */
export function trimVideoLayer(p: Project, id: string, inMs: number, outMs: number, now: number): Project {
  const o = (p.overlays ?? []).find((x) => x.id === id);
  if (!o || o.type !== 'video' || o.kind === 'image') return p;
  const src = layerSourceMs(p, o);
  const a = Math.round(clampN(inMs, 0, Math.max(0, src - MIN_CLIP_MS)));
  const b = Math.round(clampN(outMs, a + MIN_CLIP_MS, src || a + MIN_CLIP_MS));
  const len = Math.max(MIN_CLIP_MS, Math.round((b - a) / (o.speed ?? 1)));
  const total = projectMs(p);
  const endMs = Math.min(Math.max(total, o.startMs + MIN_CLIP_MS), o.startMs + len);
  return updateVideoLayer(p, id, { trimInMs: a, trimOutMs: b, endMs }, now);
}

/** Tỉ lệ rộng/cao đã biết của lớp video (vẽ khung chọn); mặc định 16:9. */
export function layerAspect(p: Project, o: VideoOverlay): number {
  return metaOf(p).aspects?.[o.uri] ?? 16 / 9;
}

/* ------------------------------------------------------------------ Hoà trộn và mặt nạ (lớp video, nhãn dán ảnh) */

export const BLEND_MODES: readonly BlendMode[] = [
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'add',
  'difference',
  'soft-light',
  'color-dodge',
];

export const MASK_SHAPES: readonly MaskShape[] = ['linear', 'mirror', 'circle', 'rect', 'heart', 'star'];

export function setLayerBlend(p: Project, id: string, mode: BlendMode, now: number): Project {
  return mapOverlay(
    p,
    id,
    (o) => {
      if (o.type === 'text') return o;
      const { blend: _old, ...rest } = o;
      return mode === 'normal' ? rest : { ...rest, blend: mode };
    },
    now,
  );
}

export const MASK_DEFAULT: Required<Omit<LayerMask, 'shape'>> = {
  center: { x: 0.5, y: 0.5 },
  size: { w: 0.6, h: 0.6 },
  rotation: 0,
  feather: 0.1,
  invert: false,
};

/** Chuẩn hoá mặt nạ theo giới hạn của hợp đồng (tâm 0..1, cỡ 0.02..2, xoay −180..180, mềm 0..1). */
export function normalizeMask(m: LayerMask): LayerMask {
  const center = m.center ?? MASK_DEFAULT.center;
  const size = m.size ?? MASK_DEFAULT.size;
  const rot = (((Math.round(m.rotation ?? 0) % 360) + 540) % 360) - 180;
  const out: LayerMask = {
    shape: MASK_SHAPES.includes(m.shape) ? m.shape : 'circle',
    center: { x: r3(clampN(center.x, 0, 1)), y: r3(clampN(center.y, 0, 1)) },
    size: { w: r3(clampN(size.w, 0.02, 2)), h: r3(clampN(size.h, 0.02, 2)) },
    rotation: rot,
    feather: unit(m.feather ?? MASK_DEFAULT.feather),
  };
  if (m.invert) out.invert = true;
  return out;
}

/** Đặt mặt nạ (gộp với mặt nạ cũ: đổi hình vẫn giữ tâm, cỡ), `null` để bỏ. */
export function setLayerMask(p: Project, id: string, patch: Partial<LayerMask> | null, now: number): Project {
  return mapOverlay(
    p,
    id,
    (o) => {
      if (o.type === 'text') return o;
      const n = { ...o };
      if (!patch) {
        delete n.mask;
        return n;
      }
      const base: LayerMask = o.mask ?? { shape: patch.shape ?? 'circle', ...MASK_DEFAULT };
      n.mask = normalizeMask({ ...base, ...compact(patch) });
      return n;
    },
    now,
  );
}

/* ================================================================== Nhãn dán ảnh và chuyển động lặp */

/** Thêm nhãn dán ảnh (PNG nền trong) tại đầu phát, giữa khung. */
export function addImageSticker(
  p: Project,
  id: string,
  uri: string,
  at: number,
  width: number,
  now: number,
  ms = 3000,
): Project {
  if (!p.main.length || !uri) return p;
  const item: StickerOverlay = {
    id,
    type: 'sticker',
    uri,
    ...rangeAt(p, at, ms),
    position: { x: 0.5, y: 0.5 },
    width: r3(clampN(width, 0.05, 1)),
    animationIn: { type: 'pop' },
  };
  return touch({ ...p, overlays: [...(p.overlays ?? []), item] }, now);
}

/** Đặt chuyển động lặp cho lớp (chữ, nhãn dán, lớp video), `null` để tắt. */
export function setOverlayLoop(p: Project, id: string, loop: OverlayLoop | null, now: number): Project {
  return mapOverlay(
    p,
    id,
    (o) => {
      const n = { ...o };
      if (!loop) {
        delete n.loop;
        return n;
      }
      n.loop = {
        type: loop.type,
        speed: r2(clampN(loop.speed ?? 1, LOOP_SPEED_MIN, LOOP_SPEED_MAX)),
        amount: unit(loop.amount ?? 0.5),
      };
      return n;
    },
    now,
  );
}

/* ================================================================== Phụ đề tự động */

/** Lớp chữ là phụ đề tự động (có thời gian từng chữ). */
export function isCaption(o: Overlay): o is TextOverlay {
  return o.type === 'text' && !!o.words?.length;
}

export function captionOverlays(p: Project): TextOverlay[] {
  return (p.overlays ?? []).filter(isCaption).sort((a, b) => a.startMs - b.startMs);
}

/** Kẹp thời gian từng chữ vào trong dòng, nối lại thành `text` (hợp đồng: words nối bằng dấu cách ra text). */
function fitWords(o: TextOverlay): TextOverlay {
  const words = (o.words ?? [])
    .filter((w) => w.text.trim())
    .map((w) => {
      const s = Math.round(clampN(w.startMs, o.startMs, o.endMs));
      return { text: w.text.trim(), startMs: s, endMs: Math.round(clampN(w.endMs, s, o.endMs)) };
    });
  if (!words.length) {
    const n = { ...o };
    delete n.words;
    return n;
  }
  return { ...o, words, text: words.map((w) => w.text).join(' ') };
}

/**
 * Chèn phụ đề vừa nhận giọng. `replace` (mặc định): bỏ phụ đề tự động cũ trước. Thời gian kẹp trong video; dòng rỗng bỏ.
 */
export function insertCaptions(p: Project, lines: readonly TextOverlay[], now: number, replace = true): Project {
  const total = projectMs(p);
  if (!p.main.length || !lines.length) return p;
  const kept = (p.overlays ?? []).filter((o) => !(replace && isCaption(o)));
  const added: TextOverlay[] = [];
  for (const l of lines) {
    const startMs = Math.round(clampN(l.startMs, 0, Math.max(0, total - MIN_CLIP_MS)));
    const endMs = Math.round(clampN(l.endMs, startMs + MIN_CLIP_MS, Math.max(total, startMs + MIN_CLIP_MS)));
    const o = fitWords({ ...l, startMs, endMs });
    if (o.text.trim()) added.push(o);
  }
  if (!added.length) return p;
  return touch({ ...p, overlays: [...kept, ...added] }, now);
}

/**
 * Sửa chữ của một dòng phụ đề. Cùng số chữ thì giữ thời gian từng chữ; khác số chữ thì chia đều thời gian của dòng theo
 * độ dài chữ (vẫn tô karaoke được). Chuỗi rỗng là xoá dòng.
 */
export function updateCaptionText(p: Project, id: string, text: string, now: number): Project {
  const list = p.overlays ?? [];
  const cur = list.find((o) => o.id === id);
  if (!cur || !isCaption(cur)) return p;
  const tokens = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean).slice(0, 60);
  if (!tokens.length) return touch({ ...p, overlays: list.filter((o) => o.id !== id) }, now);
  const old = cur.words ?? [];
  let words: CaptionWord[];
  if (tokens.length === old.length) {
    words = tokens.map((t, i) => ({ ...old[i], text: t }));
  } else {
    const span = cur.endMs - cur.startMs;
    const weight = tokens.map((t) => Math.max(1, t.length));
    const sum = weight.reduce((a, b) => a + b, 0);
    let at = cur.startMs;
    words = tokens.map((t, i) => {
      const len = (span * weight[i]) / sum;
      const w = { text: t, startMs: Math.round(at), endMs: Math.round(i === tokens.length - 1 ? cur.endMs : at + len) };
      at += len;
      return w;
    });
  }
  return mapOverlay(p, id, () => fitWords({ ...cur, words }), now);
}

/** Bỏ mọi phụ đề tự động. */
export function clearCaptions(p: Project, now: number): Project {
  const list = p.overlays ?? [];
  if (!list.some(isCaption)) return p;
  return touch({ ...p, overlays: list.filter((o) => !isCaption(o)) }, now);
}

/* ================================================================== Giọng đọc (đọc chữ thành giọng) */

/** Chèn file giọng đọc làm một rãnh âm thanh 'voice' tại đầu phát, ghi tên để hiện trên timeline. */
export function addVoiceAudio(
  p: Project,
  id: string,
  v: { uri: string; durationMs: number; title: string },
  at: number,
  now: number,
): Project {
  if (!v.uri || !p.main.length) return p;
  const total = projectMs(p);
  const len = Math.max(MIN_CLIP_MS, Math.round(v.durationMs));
  const clip: AudioClip = {
    id,
    uri: v.uri,
    kind: 'voice',
    startMs: Math.round(clampN(at, 0, Math.max(0, total - MIN_CLIP_MS))),
    trimInMs: 0,
    trimOutMs: len,
    volume: 1,
  };
  const audioTitles = { ...metaOf(p).audioTitles, [id]: v.title.slice(0, 80) };
  return touch(withMeta({ ...p, audio: [...(p.audio ?? []), clip] }, { audioTitles }), now);
}

/* ================================================================== Bộ lọc phim (LUT) */

/**
 * Đặt bộ lọc phim (LUT) cho một đoạn, hoặc cả video khi `clipId` null; bỏ bộ lọc có sẵn (preset) vì hai loại không
 * chồng nhau, giữ phần Điều chỉnh. `lutUri` null là bỏ bộ lọc phim.
 */
export function setLook(
  p: Project,
  clipId: string | null,
  lutUri: string | null,
  intensity: number,
  now: number,
): Project {
  const put = (f: Filter | undefined): Filter | undefined => {
    const next: Filter = {};
    if (lutUri) {
      next.lut = lutUri;
      next.intensity = unit(intensity);
    }
    if (f?.adjust) next.adjust = f.adjust;
    return Object.keys(next).length ? next : undefined;
  };
  if (clipId === null) {
    const filter = put(p.filter);
    return same(filter, p.filter) ? p : touch(compact({ ...p, filter }), now);
  }
  return mapMain(p, clipId, (c) => compact({ ...c, filter: put(c.filter) }), now);
}

/* ================================================================== Độ rõ của chữ (C3) */

/** Đặt độ rõ 0..1 cho một lớp chữ (làm tròn 1%); 1 thì bỏ trường cho gọn. Không phải chữ hay không đổi: trả dự án cũ. */
export function setTextOpacity(p: Project, id: string, v: number, now: number): Project {
  const list = p.overlays ?? [];
  const cur = list.find((o) => o.id === id);
  if (!cur || cur.type !== 'text') return p;
  const x = Math.round(clampN(v, 0, 1) * 100) / 100;
  if ((cur.opacity ?? 1) === x) return p;
  const { opacity: _old, ...rest } = cur;
  const next = x === 1 ? rest : { ...rest, opacity: x };
  return touch({ ...p, overlays: list.map((o) => (o.id === id ? next : o)) }, now);
}
