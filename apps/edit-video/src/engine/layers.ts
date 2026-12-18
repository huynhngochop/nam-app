/**
 * Đợt 3 (engine 0.3.0): chuẩn hoá, kiểm tra và các phép tính thuần cho lớp video chồng, hoà trộn, mặt nạ, phông xanh,
 * tách nền (.evmask), làm đẹp (.evface), phụ đề từng chữ và chuyển động lặp. Không gọi native, chạy được trong test.
 * Engine native dùng đúng các công thức này (Layers.kt, Overlays.kt, ClipEffect.kt).
 */
import {
  BLEND_MODES,
  DEFAULT_ACTIVE_SCALE,
  DEFAULT_CHROMA_COLOR,
  DEFAULT_CHROMA_SIMILARITY,
  DEFAULT_CHROMA_SMOOTHNESS,
  DEFAULT_CHROMA_SPILL,
  DEFAULT_CUTOUT_FEATHER,
  DEFAULT_LOOP_AMOUNT,
  DEFAULT_MASK_FEATHER,
  DEFAULT_VIDEO_OVERLAY_WIDTH,
  MASK_SHAPES,
  MAX_ACTIVE_SCALE,
  MAX_SPEED,
  MAX_VIDEO_TRACKS,
  MIN_SPEED,
  OVERLAY_LOOPS,
} from './catalog';
import type {
  Beauty,
  BlendMode,
  CaptionWord,
  ChromaKey,
  ColorAdjust,
  Cutout,
  LayerMask,
  MaskShape,
  OverlayLoop,
  OverlayLoopType,
  TextStyle,
  VideoOverlay,
} from './types';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const finite = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const unit = (v: unknown, fallback: number) => clamp(finite(v, fallback), 0, 1);
const inUnit = (v: number | undefined) => v === undefined || (Number.isFinite(v) && v >= 0 && v <= 1);

const BLEND_IDS: ReadonlySet<string> = new Set(BLEND_MODES.map((b) => b.id));
const SHAPE_IDS: ReadonlySet<string> = new Set(MASK_SHAPES.map((m) => m.id));
const LOOP_IDS: ReadonlySet<string> = new Set(OVERLAY_LOOPS.map((l) => l.id));
const CUTOUT_BACKGROUNDS = ['transparent', 'color', 'blur', 'image'] as const;

/** '#RRGGBB' hoặc '#AARRGGBB' như quy ước màu của types.ts. */
export function isHexColor(s: unknown): s is string {
  return typeof s === 'string' && /^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(s);
}

export function isBlendMode(s: unknown): s is BlendMode {
  return typeof s === 'string' && BLEND_IDS.has(s);
}

export function isMaskShape(s: unknown): s is MaskShape {
  return typeof s === 'string' && SHAPE_IDS.has(s);
}

export function isOverlayLoopType(s: unknown): s is OverlayLoopType {
  return typeof s === 'string' && LOOP_IDS.has(s);
}

/** Mã số của chế độ hoà trộn trong shader: vị trí trong BLEND_MODES (0 = normal). */
export function blendCode(mode: BlendMode | undefined): number {
  const i = BLEND_MODES.findIndex((b) => b.id === mode);
  return i < 0 ? 0 : i;
}

// ---------------------------------------------------------------------------------------------
// Chuẩn hoá (điền mặc định, giới hạn khoảng, bỏ giá trị sai). Không sửa đối tượng gốc, gọi lại cho cùng kết quả.

export type ResolvedChromaKey = Required<ChromaKey>;

export function normalizeChromaKey(k: ChromaKey): ResolvedChromaKey {
  return {
    color: isHexColor(k.color) ? k.color : DEFAULT_CHROMA_COLOR,
    similarity: unit(k.similarity, DEFAULT_CHROMA_SIMILARITY),
    smoothness: unit(k.smoothness, DEFAULT_CHROMA_SMOOTHNESS),
    spill: unit(k.spill, DEFAULT_CHROMA_SPILL),
  };
}

export type ResolvedCutout = Cutout & Required<Pick<Cutout, 'background' | 'feather' | 'invert'>>;

/** Không có rãnh mặt nạ thì bỏ hẳn (trả undefined). Nền 'image' thiếu ảnh hay kiểu nền lạ thì lùi về 'transparent'. */
export function normalizeCutout(c: Cutout): ResolvedCutout | undefined {
  if (!c || !c.mask || typeof c.mask.uri !== 'string' || !c.mask.uri) return undefined;
  let background = (CUTOUT_BACKGROUNDS as readonly string[]).includes(c.background as string)
    ? (c.background as ResolvedCutout['background'])
    : 'transparent';
  if (background === 'image' && !c.imageUri) background = 'transparent';
  const out: ResolvedCutout = {
    mask: { uri: c.mask.uri },
    background,
    feather: unit(c.feather, DEFAULT_CUTOUT_FEATHER),
    invert: !!c.invert,
  };
  if (background === 'color') out.color = isHexColor(c.color) ? c.color : '#000000';
  if (background === 'image') out.imageUri = c.imageUri;
  return out;
}

/** Mọi thanh 0..1 (mặc định 0). Thanh nào cũng 0 thì bỏ hẳn. Rãnh mặt thiếu uri thì bỏ rãnh (slim/eyes không chạy). */
export function normalizeBeauty(b: Beauty): Beauty | undefined {
  if (!b) return undefined;
  const out: Beauty = {
    smooth: unit(b.smooth, 0),
    whiten: unit(b.whiten, 0),
    slim: unit(b.slim, 0),
    eyes: unit(b.eyes, 0),
  };
  if (b.track && typeof b.track.uri === 'string' && b.track.uri) out.track = { uri: b.track.uri };
  if (!out.smooth && !out.whiten && !out.slim && !out.eyes) return undefined;
  return out;
}

export type ResolvedLayerMask = Required<LayerMask>;

/** Hình lạ thì bỏ mặt nạ (trả undefined). */
export function normalizeLayerMask(m: LayerMask): ResolvedLayerMask | undefined {
  if (!m || !isMaskShape(m.shape)) return undefined;
  return {
    shape: m.shape,
    center: { x: finite(m.center?.x, 0.5), y: finite(m.center?.y, 0.5) },
    size: { w: clamp(finite(m.size?.w, 0.6), 0.001, 10), h: clamp(finite(m.size?.h, 0.6), 0.001, 10) },
    rotation: finite(m.rotation, 0),
    feather: unit(m.feather, DEFAULT_MASK_FEATHER),
    invert: !!m.invert,
  };
}

export type ResolvedOverlayLoop = Required<OverlayLoop>;

/** Mã lạ thì bỏ (undefined). speed: chu kỳ/giây, 0,05..10 (mặc định 1). amount 0..1 (mặc định 0.5). */
export function normalizeOverlayLoop(l: OverlayLoop): ResolvedOverlayLoop | undefined {
  if (!l || !isOverlayLoopType(l.type)) return undefined;
  return {
    type: l.type,
    speed: clamp(finite(l.speed, 1), 0.05, 10),
    amount: unit(l.amount, DEFAULT_LOOP_AMOUNT),
  };
}

/** Chữ hợp lệ (có chữ, endMs > startMs ≥ 0), làm tròn ms, xếp theo startMs. */
export function normalizeCaptionWords(words: CaptionWord[] | undefined): CaptionWord[] {
  return (words ?? [])
    .filter(
      (w) =>
        w &&
        typeof w.text === 'string' &&
        w.text.trim().length > 0 &&
        Number.isFinite(w.startMs) &&
        Number.isFinite(w.endMs),
    )
    .map((w) => ({ text: w.text, startMs: Math.max(0, Math.round(w.startMs)), endMs: Math.round(w.endMs) }))
    .filter((w) => w.endMs > w.startMs)
    .sort((a, b) => a.startMs - b.startMs);
}

/** Giới hạn activeScale 1..1.5 và bỏ activeColor sai. Không thêm trường khi lớp chưa có. */
export function normalizeTextStyle3(style: TextStyle | undefined): TextStyle | undefined {
  if (!style) return style;
  const out: TextStyle = { ...style };
  if (out.activeColor !== undefined && !isHexColor(out.activeColor)) delete out.activeColor;
  if (out.activeScale !== undefined)
    out.activeScale = clamp(finite(out.activeScale, DEFAULT_ACTIVE_SCALE), 1, MAX_ACTIVE_SCALE);
  return out;
}

/** Viền của lớp video: màu sai hay bề rộng ≤ 0 thì bỏ. width theo bề rộng lớp, 0..0.5. */
export function normalizeBorder(b: VideoOverlay['border']): VideoOverlay['border'] | undefined {
  if (!b || !isHexColor(b.color)) return undefined;
  const width = clamp(finite(b.width, 0), 0, 0.5);
  return width > 0 ? { color: b.color, width } : undefined;
}

/** Bỏ khoá có giá trị undefined để dự án gọn và so sánh được. */
export function dropUndefined<T extends object>(o: T): T {
  for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined) delete o[k];
  return o;
}

// ---------------------------------------------------------------------------------------------
// Kiểm tra (validateProject gọi các hàm này)

type Add = (path: string, message: string) => void;

export function checkAdjust3(a: ColorAdjust | undefined, path: string, add: Add) {
  if (!a) return;
  if (!inUnit(a.sharpen)) add(`${path}.sharpen`, 'Phải trong 0..1');
  if (!inUnit(a.denoise)) add(`${path}.denoise`, 'Phải trong 0..1');
}

export function checkChromaKey(k: ChromaKey | undefined, path: string, add: Add) {
  if (!k) return;
  if (k.color !== undefined && !isHexColor(k.color)) add(`${path}.color`, 'Màu phải dạng #RRGGBB');
  for (const key of ['similarity', 'smoothness', 'spill'] as const) {
    if (!inUnit(k[key])) add(`${path}.${key}`, 'Phải trong 0..1');
  }
}

export function checkCutout(c: Cutout | undefined, path: string, add: Add) {
  if (!c) return;
  if (!c.mask || !c.mask.uri) add(`${path}.mask.uri`, 'Thiếu file .evmask');
  if (c.background !== undefined && !(CUTOUT_BACKGROUNDS as readonly string[]).includes(c.background)) {
    add(`${path}.background`, 'Kiểu nền không hợp lệ');
  }
  if (c.background === 'image' && !c.imageUri) add(`${path}.imageUri`, 'Nền ảnh cần imageUri');
  if (c.color !== undefined && !isHexColor(c.color)) add(`${path}.color`, 'Màu phải dạng #RRGGBB');
  if (!inUnit(c.feather)) add(`${path}.feather`, 'Phải trong 0..1');
}

export function checkBeauty(b: Beauty | undefined, path: string, add: Add) {
  if (!b) return;
  for (const key of ['smooth', 'whiten', 'slim', 'eyes'] as const) {
    if (!inUnit(b[key])) add(`${path}.${key}`, 'Phải trong 0..1');
  }
  if (b.track && !b.track.uri) add(`${path}.track.uri`, 'Thiếu file .evface');
}

export function checkLayerMask(m: LayerMask | undefined, path: string, add: Add) {
  if (!m) return;
  if (!isMaskShape(m.shape)) add(`${path}.shape`, 'Hình mặt nạ không có trong MASK_SHAPES');
  if (!inUnit(m.feather)) add(`${path}.feather`, 'Phải trong 0..1');
  if (m.size && !(m.size.w > 0 && m.size.h > 0)) add(`${path}.size`, 'Phải lớn hơn 0');
}

export function checkBlend(b: BlendMode | undefined, path: string, add: Add) {
  if (b !== undefined && !isBlendMode(b)) add(path, 'Chế độ hoà trộn không có trong BLEND_MODES');
}

export function checkLoop(l: OverlayLoop | undefined, path: string, add: Add) {
  if (!l) return;
  if (!isOverlayLoopType(l.type)) add(`${path}.type`, 'Chuyển động lặp không có trong OVERLAY_LOOPS');
  if (l.speed !== undefined && !(l.speed > 0)) add(`${path}.speed`, 'Phải lớn hơn 0');
  if (!inUnit(l.amount)) add(`${path}.amount`, 'Phải trong 0..1');
}

export function checkWords(words: CaptionWord[] | undefined, style: TextStyle | undefined, path: string, add: Add) {
  (words ?? []).forEach((w, i) => {
    if (!w.text) add(`${path}.words[${i}].text`, 'Thiếu chữ');
    if (!(w.startMs >= 0)) add(`${path}.words[${i}].startMs`, 'Không được âm');
    if (!(w.endMs > w.startMs)) add(`${path}.words[${i}].endMs`, 'endMs phải sau startMs');
  });
  if (style?.activeColor !== undefined && !isHexColor(style.activeColor)) {
    add(`${path}.style.activeColor`, 'Màu phải dạng #RRGGBB');
  }
  if (style?.activeScale !== undefined && !(style.activeScale >= 1 && style.activeScale <= MAX_ACTIVE_SCALE)) {
    add(`${path}.style.activeScale`, `Phải trong 1..${MAX_ACTIVE_SCALE}`);
  }
}

/** Phần riêng của lớp video (hiệu ứng kiểm ở timeline.ts cùng chỗ với clip). */
export function checkVideoOverlay(o: VideoOverlay, path: string, add: Add) {
  if (!o.uri) add(`${path}.uri`, 'Thiếu uri');
  if (o.kind !== undefined && o.kind !== 'video' && o.kind !== 'image') add(`${path}.kind`, 'Phải là video hoặc image');
  if (o.trimInMs !== undefined && !(o.trimInMs >= 0)) add(`${path}.trimInMs`, 'Không được âm');
  if (o.trimOutMs !== undefined && !(o.trimOutMs > (o.trimInMs ?? 0)))
    add(`${path}.trimOutMs`, 'Điểm cuối phải sau điểm đầu');
  if (o.speed !== undefined && !(o.speed >= MIN_SPEED && o.speed <= MAX_SPEED)) {
    add(`${path}.speed`, `Phải trong ${MIN_SPEED}..${MAX_SPEED}`);
  }
  if (o.volume !== undefined && !(o.volume >= 0 && o.volume <= 2)) add(`${path}.volume`, 'Phải trong 0..2');
  if (o.width !== undefined && !(o.width > 0)) add(`${path}.width`, 'Phải lớn hơn 0');
  if (o.border && (!isHexColor(o.border.color) || !(o.border.width >= 0))) add(`${path}.border`, 'Viền không hợp lệ');
  if (o.radius !== undefined && !(o.radius >= 0)) add(`${path}.radius`, 'Không được âm');
  checkAdjust3(o.filter?.adjust, `${path}.filter.adjust`, add);
  checkBlend(o.blend, `${path}.blend`, add);
  checkLayerMask(o.mask, `${path}.mask`, add);
  checkChromaKey(o.chromaKey, `${path}.chromaKey`, add);
  checkCutout(o.cutout, `${path}.cutout`, add);
  checkBeauty(o.beauty, `${path}.beauty`, add);
}

// ---------------------------------------------------------------------------------------------
// Phụ đề từng chữ

/** Chữ đang đọc ở thời điểm DỰ ÁN `timeMs`: chữ đầu tiên có startMs ≤ t < endMs. -1 nếu không có. */
export function activeWordIndex(words: readonly CaptionWord[] | undefined, timeMs: number): number {
  if (!words) return -1;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w.startMs <= timeMs && timeMs < w.endMs) return i;
  }
  return -1;
}

/**
 * Vị trí ký tự [từ, tới) của từng chữ trong `text` (tìm lần lượt từ trái sang). Chữ không tìm thấy thì [-1, -1]
 * (engine vẫn vẽ cả câu, chỉ không tô chữ đó).
 */
export function captionWordRanges(text: string, words: readonly CaptionWord[]): [number, number][] {
  let cursor = 0;
  return words.map((w) => {
    const i = text.indexOf(w.text, cursor);
    if (i < 0) return [-1, -1];
    cursor = i + w.text.length;
    return [i, cursor];
  });
}

// ---------------------------------------------------------------------------------------------
// Chuyển động lặp

export interface LoopOffset {
  /** Dịch theo tỉ lệ khung. */
  dx: number;
  dy: number;
  /** Nhân vào scale. */
  scale: number;
  /** Cộng vào rotation, độ. */
  rotation: number;
  /** Nhân vào opacity. */
  alpha: number;
}

const TAU = Math.PI * 2;

function heartPulse(x: number): number {
  const f = x - Math.floor(x);
  const a = (f - 0.06) * 22;
  const b = (f - 0.26) * 22;
  return Math.min(1, Math.exp(-a * a) + 0.6 * Math.exp(-b * b));
}

/**
 * Độ lệch của chuyển động lặp sau `elapsedMs` tính từ startMs của lớp. Native dùng đúng công thức này (Layers.kt
 * OverlayPlacement.loop). Biên độ ở amount = 1: nảy 8% khung, phập phồng ±15%, xoay 720°/chu kỳ, lắc 10°, bồng bềnh 4%,
 * đung đưa 25°, nhịp tim +25%, nhấp nháy tắt hẳn.
 */
export function evalOverlayLoop(loop: OverlayLoop | null | undefined, elapsedMs: number): LoopOffset {
  const out: LoopOffset = { dx: 0, dy: 0, scale: 1, rotation: 0, alpha: 1 };
  if (!loop || !isOverlayLoopType(loop.type)) return out;
  const a = unit(loop.amount, DEFAULT_LOOP_AMOUNT);
  const t = (Math.max(0, elapsedMs) / 1000) * clamp(finite(loop.speed, 1), 0.05, 10);
  switch (loop.type) {
    case 'bounce':
      out.dy = -0.08 * a * Math.abs(Math.sin(Math.PI * t));
      break;
    case 'pulse':
      out.scale = 1 + 0.15 * a * (0.5 - 0.5 * Math.cos(TAU * t));
      break;
    case 'spin':
      out.rotation = 720 * a * (t - Math.floor(t));
      break;
    case 'wiggle':
      out.rotation = 10 * a * Math.sin(TAU * t * 2);
      out.dx = 0.01 * a * Math.sin(TAU * t * 3);
      break;
    case 'float':
      out.dy = 0.04 * a * Math.sin(TAU * t);
      out.dx = 0.015 * a * Math.sin(Math.PI * t);
      break;
    case 'swing':
      out.rotation = 25 * a * Math.sin(TAU * t);
      break;
    case 'heartbeat':
      out.scale = 1 + 0.25 * a * heartPulse(t);
      break;
    case 'blink': {
      // Bắt đầu chu kỳ là hiện đủ (lớp vừa xuất hiện không bị tắt), tắt ở nửa chu kỳ.
      const s = 0.5 - 0.5 * Math.cos(TAU * t);
      const k = clamp((s - 0.3) / 0.4, 0, 1);
      out.alpha = 1 - a * k * k * (3 - 2 * k);
      break;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Lớp video chồng

/** Thời điểm trong file gốc (ms) của lớp video ở thời điểm DỰ ÁN `timeMs`. Hết đoạn thì đứng ở cuối đoạn. */
export function videoOverlaySourceMs(o: VideoOverlay, timeMs: number): number {
  if (o.kind === 'image') return 0;
  const speed = clamp(finite(o.speed, 1), MIN_SPEED, MAX_SPEED);
  const trimIn = Math.max(0, finite(o.trimInMs, 0));
  const t = trimIn + Math.max(0, timeMs - o.startMs) * speed;
  const end = o.trimOutMs !== undefined && o.trimOutMs > trimIn ? o.trimOutMs : Infinity;
  return Math.round(Math.min(t, end));
}

/**
 * Chia lớp video vào rãnh (mỗi rãnh một bộ giải mã). Lớp xếp theo startMs, vào rãnh đầu tiên đã trống (lớp trước kết thúc
 * ≤ startMs). Hết MAX_VIDEO_TRACKS rãnh thì lớp đó bị bỏ (-1). Trả mảng rãnh theo đúng thứ tự `overlays`.
 */
export function assignVideoTracks(
  overlays: readonly Pick<VideoOverlay, 'startMs' | 'endMs'>[],
  maxTracks: number = MAX_VIDEO_TRACKS,
): number[] {
  const order = overlays.map((o, i) => ({ o, i })).sort((a, b) => a.o.startMs - b.o.startMs || a.i - b.i);
  const trackEnd: number[] = [];
  const res = overlays.map(() => -1);
  for (const { o, i } of order) {
    if (!(o.endMs > o.startMs)) continue;
    let k = trackEnd.findIndex((end) => end <= o.startMs);
    if (k < 0 && trackEnd.length < maxTracks) k = trackEnd.push(0) - 1;
    if (k < 0) continue;
    trackEnd[k] = o.endMs;
    res[i] = k;
  }
  return res;
}

/** Lớp video đã điền mặc định (normalizeProject). Các khối tuỳ chọn sai thì bỏ. */
export function normalizeVideoOverlayFields(o: VideoOverlay): VideoOverlay {
  const out: VideoOverlay = {
    ...o,
    kind: o.kind === 'image' ? 'image' : 'video',
    trimInMs: Math.max(0, Math.round(finite(o.trimInMs, 0))),
    speed: clamp(finite(o.speed, 1), MIN_SPEED, MAX_SPEED),
    volume: clamp(finite(o.volume, 1), 0, 2),
    width: clamp(finite(o.width, DEFAULT_VIDEO_OVERLAY_WIDTH), 0.01, 4),
    flipH: !!o.flipH,
    flipV: !!o.flipV,
    blend: isBlendMode(o.blend) ? o.blend : 'normal',
    radius: clamp(finite(o.radius, 0), 0, 0.5),
    mask: o.mask ? normalizeLayerMask(o.mask) : undefined,
    chromaKey: o.chromaKey ? normalizeChromaKey(o.chromaKey) : undefined,
    cutout: o.cutout ? normalizeCutout(o.cutout) : undefined,
    beauty: o.beauty ? normalizeBeauty(o.beauty) : undefined,
    border: o.border ? normalizeBorder(o.border) : undefined,
  };
  if (o.trimOutMs !== undefined) {
    const t = Math.round(finite(o.trimOutMs, 0));
    out.trimOutMs = t > out.trimInMs! ? t : undefined;
  }
  return dropUndefined(out);
}

// ---------------------------------------------------------------------------------------------
// File .evmask (rãnh mặt nạ). Engine native đọc file; hàm này để module AI và test kiểm tra đầu file.

export interface EvmaskHeader {
  version: number;
  width: number;
  height: number;
  frames: number;
  fps: number;
  /** Byte bắt đầu khung đầu tiên (= 16). */
  dataOffset: number;
}

export const EVMASK_HEADER_BYTES = 16;

/** Đọc đầu file .evmask (little-endian). Sai chữ ký, sai phiên bản hay kích thước 0 thì trả null. */
export function parseEvmaskHeader(bytes: Uint8Array): EvmaskHeader | null {
  if (!bytes || bytes.length < EVMASK_HEADER_BYTES) return null;
  if (bytes[0] !== 0x45 || bytes[1] !== 0x56 || bytes[2] !== 0x4d || bytes[3] !== 0x4b) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = v.getUint16(4, true);
  const width = v.getUint16(6, true);
  const height = v.getUint16(8, true);
  const frames = v.getUint16(10, true);
  const fps = v.getFloat32(12, true);
  if (version !== 1 || width === 0 || height === 0 || frames === 0) return null;
  return { version, width, height, frames, fps: Number.isFinite(fps) ? fps : 0, dataOffset: EVMASK_HEADER_BYTES };
}

/**
 * Đọc bảng khung của .evmask: thời điểm nguồn (ms), vị trí và độ dài phần nén của từng khung. Dừng ở khung hỏng.
 */
export function readEvmaskIndex(bytes: Uint8Array): { timeMs: number; offset: number; length: number }[] | null {
  const h = parseEvmaskHeader(bytes);
  if (!h) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: { timeMs: number; offset: number; length: number }[] = [];
  let pos = h.dataOffset;
  for (let i = 0; i < h.frames && pos + 8 <= bytes.length; i++) {
    const timeMs = v.getUint32(pos, true);
    const length = v.getUint32(pos + 4, true);
    if (pos + 8 + length > bytes.length) break;
    out.push({ timeMs, offset: pos + 8, length });
    pos += 8 + length;
  }
  return out;
}

/** Khung dùng ở thời điểm nguồn `sourceMs`: khung có thời điểm lớn nhất ≤ sourceMs, trước khung đầu thì khung đầu. */
export function evmaskFrameAt(times: readonly number[], sourceMs: number): number {
  if (times.length === 0) return -1;
  let lo = 0;
  let hi = times.length - 1;
  if (sourceMs < times[0]) return 0;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (times[mid] <= sourceMs) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
