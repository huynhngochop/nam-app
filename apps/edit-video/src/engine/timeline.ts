/**
 * Phép tính timeline thuần (không gọi native, chạy được trong test Node). Giao diện (A), template (C)
 * và video từ ảnh (D) dùng chung các hàm này để mọi phần hiểu thời gian giống nhau, và engine native
 * nhận dự án đã qua resolveForEngine().
 */
import { DEFAULT_TRANSITION_MS, findFilterPreset, MAX_SPEED, MIN_CLIP_MS, MIN_SPEED } from './catalog';
import {
  ENGINE_SCHEMA_VERSION,
  type AspectRatio,
  type ColorAdjust,
  type Easing,
  type ExportResolution,
  type Filter,
  type MainClip,
  type Motion,
  type Project,
  type TransformKeyframe,
  type TransformState,
} from './types';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number) => Math.round(v);

// ---------------------------------------------------------------------------------------------
// Độ dài và vị trí

export function clipSpeed(clip: MainClip): number {
  return clip.type === 'video' ? clamp(clip.speed ?? 1, MIN_SPEED, MAX_SPEED) : 1;
}

/** Độ dài clip trên timeline (đã tính tốc độ), ms. */
export function clipDurationMs(clip: MainClip): number {
  if (clip.type === 'image') return Math.max(MIN_CLIP_MS, round(clip.durationMs));
  const src = Math.max(0, clip.trimOutMs - (clip.trimInMs ?? 0));
  return Math.max(1, round(src / clipSpeed(clip)));
}

/** Thời điểm bắt đầu của từng clip lớp chính trên timeline. */
export function clipStartsMs(project: Pick<Project, 'main'>): number[] {
  const starts: number[] = [];
  let t = 0;
  for (const c of project.main) {
    starts.push(t);
    t += clipDurationMs(c);
  }
  return starts;
}

/** Độ dài cả video = tổng lớp chính. Chữ và nhạc dài hơn thì bị cắt ở cuối. */
export function projectDurationMs(project: Pick<Project, 'main'>): number {
  let t = 0;
  for (const c of project.main) t += clipDurationMs(c);
  return t;
}

/** Clip đang hiện ở thời điểm `timeMs`. Ở đúng ranh giới thì trả clip sau. */
export function clipAt(
  project: Pick<Project, 'main'>,
  timeMs: number,
): { index: number; clip: MainClip; startMs: number; offsetMs: number } | null {
  let t = 0;
  for (let i = 0; i < project.main.length; i++) {
    const c = project.main[i];
    const d = clipDurationMs(c);
    if (timeMs < t + d || i === project.main.length - 1) {
      return { index: i, clip: c, startMs: t, offsetMs: clamp(timeMs - t, 0, d) };
    }
    t += d;
  }
  return null;
}

/** Đổi vị trí trong clip (timeline) sang vị trí trong file gốc, ms. */
export function sourceTimeMs(clip: MainClip, offsetMs: number): number {
  if (clip.type === 'image') return 0;
  return round((clip.trimInMs ?? 0) + offsetMs * clipSpeed(clip));
}

/**
 * Độ dài thật của chuyển cảnh sau clip `index`: không quá nửa clip trước và nửa clip sau.
 * Trả 0 nếu không có chuyển cảnh hoặc là clip cuối.
 */
export function transitionDurationMs(project: Pick<Project, 'main'>, index: number): number {
  const a = project.main[index];
  const b = project.main[index + 1];
  if (!a || !b || !a.transitionOut || a.transitionOut.type === 'none') return 0;
  const want = a.transitionOut.durationMs ?? DEFAULT_TRANSITION_MS;
  return Math.max(0, round(Math.min(want, clipDurationMs(a) / 2, clipDurationMs(b) / 2)));
}

// ---------------------------------------------------------------------------------------------
// Sửa timeline (luôn trả dự án mới, không sửa tại chỗ)

function replaceClip(project: Project, index: number, ...clips: MainClip[]): Project {
  const main = project.main.slice();
  main.splice(index, 1, ...clips);
  return { ...project, main };
}

function indexOf(project: Project, clipId: string): number {
  const i = project.main.findIndex((c) => c.id === clipId);
  if (i < 0) throw new Error(`Không có clip ${clipId}`);
  return i;
}

function splitMotion(motion: Motion | undefined, atMs: number): [Motion?, Motion?] {
  if (!motion || motion.keyframes.length === 0) return [motion, motion];
  const mid: TransformKeyframe = { ...evalKeyframes(motion.keyframes, atMs), atMs };
  const first = motion.keyframes.filter((k) => k.atMs < atMs);
  const second = motion.keyframes.filter((k) => k.atMs > atMs).map((k) => ({ ...k, atMs: k.atMs - atMs }));
  return [{ keyframes: [...first, mid] }, { keyframes: [{ ...mid, atMs: 0 }, ...second] }];
}

/**
 * Tách clip tại thời điểm `atProjectMs` của dự án. Phần sau nhận `newId` và giữ chuyển cảnh cũ.
 * Không tách nếu một trong hai phần ngắn hơn MIN_CLIP_MS (trả lại dự án cũ).
 */
export function splitClip(project: Project, clipId: string, atProjectMs: number, newId: string): Project {
  const i = indexOf(project, clipId);
  const clip = project.main[i];
  const start = clipStartsMs(project)[i];
  const dur = clipDurationMs(clip);
  const cut = round(atProjectMs - start);
  if (cut < MIN_CLIP_MS || dur - cut < MIN_CLIP_MS) return project;
  const [m1, m2] = splitMotion(clip.motion, cut);
  if (clip.type === 'image') {
    const a: MainClip = { ...clip, durationMs: cut, motion: m1, transitionOut: undefined };
    const b: MainClip = { ...clip, id: newId, durationMs: dur - cut, motion: m2 };
    return replaceClip(project, i, a, b);
  }
  const srcCut = sourceTimeMs(clip, cut);
  const a: MainClip = {
    ...clip,
    trimOutMs: srcCut,
    motion: m1,
    transitionOut: undefined,
    audioFadeOutMs: undefined,
  };
  const b: MainClip = { ...clip, id: newId, trimInMs: srcCut, motion: m2, audioFadeInMs: undefined };
  return replaceClip(project, i, a, b);
}

/** Cắt đầu/đuôi clip video theo thời gian file gốc, giữ trong [0, sourceDurationMs]. */
export function trimVideoClip(
  project: Project,
  clipId: string,
  trim: { inMs?: number; outMs?: number },
  sourceDurationMs: number,
): Project {
  const i = indexOf(project, clipId);
  const clip = project.main[i];
  if (clip.type !== 'video') return project;
  const minSrc = MIN_CLIP_MS * clipSpeed(clip);
  let inMs = trim.inMs ?? clip.trimInMs ?? 0;
  let outMs = trim.outMs ?? clip.trimOutMs;
  inMs = clamp(round(inMs), 0, Math.max(0, sourceDurationMs - minSrc));
  outMs = clamp(round(outMs), inMs + minSrc, sourceDurationMs);
  return replaceClip(project, i, { ...clip, trimInMs: inMs, trimOutMs: outMs });
}

export function setImageDuration(project: Project, clipId: string, durationMs: number): Project {
  const i = indexOf(project, clipId);
  const clip = project.main[i];
  if (clip.type !== 'image') return project;
  return replaceClip(project, i, { ...clip, durationMs: Math.max(MIN_CLIP_MS, round(durationMs)) });
}

export function setClipSpeed(project: Project, clipId: string, speed: number): Project {
  const i = indexOf(project, clipId);
  const clip = project.main[i];
  if (clip.type !== 'video') return project;
  return replaceClip(project, i, { ...clip, speed: clamp(speed, MIN_SPEED, MAX_SPEED) });
}

export function moveClip(project: Project, fromIndex: number, toIndex: number): Project {
  const main = project.main.slice();
  const [c] = main.splice(fromIndex, 1);
  if (!c) return project;
  main.splice(clamp(toIndex, 0, main.length), 0, c);
  return { ...project, main };
}

export function removeClip(project: Project, clipId: string): Project {
  return { ...project, main: project.main.filter((c) => c.id !== clipId) };
}

export function duplicateClip(project: Project, clipId: string, newId: string): Project {
  const i = indexOf(project, clipId);
  const clip = project.main[i];
  return replaceClip(project, i, clip, { ...clip, id: newId });
}

// ---------------------------------------------------------------------------------------------
// Chuyển động

export function ease(t: number, e: Easing = 'ease-in-out'): number {
  const x = clamp(t, 0, 1);
  switch (e) {
    case 'linear':
      return x;
    case 'ease-in':
      return x * x;
    case 'ease-out':
      return 1 - (1 - x) * (1 - x);
    default:
      return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  }
}

const IDENTITY: Required<TransformState> = { scale: 1, x: 0, y: 0, rotation: 0 };

function full(s: TransformState | undefined): Required<TransformState> {
  return {
    scale: s?.scale ?? IDENTITY.scale,
    x: s?.x ?? IDENTITY.x,
    y: s?.y ?? IDENTITY.y,
    rotation: s?.rotation ?? IDENTITY.rotation,
  };
}

/** Nội suy keyframes tại `tMs` (tính từ đầu clip). Native dùng đúng công thức này (MotionTransform.kt). */
export function evalKeyframes(keyframes: TransformKeyframe[], tMs: number): Required<TransformState> {
  if (keyframes.length === 0) return { ...IDENTITY };
  const ks = keyframes.slice().sort((a, b) => a.atMs - b.atMs);
  if (tMs <= ks[0].atMs) return full(ks[0]);
  const last = ks[ks.length - 1];
  if (tMs >= last.atMs) return full(last);
  for (let i = 0; i < ks.length - 1; i++) {
    const a = ks[i];
    const b = ks[i + 1];
    if (tMs >= a.atMs && tMs <= b.atMs) {
      const span = b.atMs - a.atMs;
      const p = span <= 0 ? 1 : ease((tMs - a.atMs) / span, a.easing);
      const fa = full(a);
      const fb = full(b);
      return {
        scale: fa.scale + (fb.scale - fa.scale) * p,
        x: fa.x + (fb.x - fa.x) * p,
        y: fa.y + (fb.y - fa.y) * p,
        rotation: fa.rotation + (fb.rotation - fa.rotation) * p,
      };
    }
  }
  return full(last);
}

/** Biến đổi của clip tại `offsetMs` tính từ đầu clip. */
export function clipTransformAt(clip: MainClip, offsetMs: number): Required<TransformState> {
  if (clip.motion && clip.motion.keyframes.length > 0) return evalKeyframes(clip.motion.keyframes, offsetMs);
  return full(clip.transform);
}

export type KenBurnsPreset =
  'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'pan-up' | 'pan-down' | 'zoom-in-left' | 'zoom-in-right';

export const KEN_BURNS_PRESETS: readonly KenBurnsPreset[] = [
  'zoom-in',
  'zoom-out',
  'pan-left',
  'pan-right',
  'pan-up',
  'pan-down',
  'zoom-in-left',
  'zoom-in-right',
];

/**
 * Chuyển động kiểu Ken Burns cho ảnh tĩnh (phần D). `strength` 0..1: 0.5 ≈ phóng 15%, lướt 6% khung.
 * Lướt luôn đi kèm phóng nhẹ để mép ảnh không lộ nền.
 */
export function kenBurns(preset: KenBurnsPreset, durationMs: number, strength = 0.5): Motion {
  const z = 1 + 0.3 * clamp(strength, 0, 1);
  const p = 0.12 * clamp(strength, 0, 1);
  const zp = 1 + p * 2.2; // phóng đủ để lướt không lộ mép
  const d = Math.max(MIN_CLIP_MS, round(durationMs));
  const k = (a: TransformState, b: TransformState): Motion => ({
    keyframes: [
      { atMs: 0, easing: 'linear', ...a },
      { atMs: d, ...b },
    ],
  });
  switch (preset) {
    case 'zoom-in':
      return k({ scale: 1 }, { scale: z });
    case 'zoom-out':
      return k({ scale: z }, { scale: 1 });
    case 'pan-left':
      return k({ scale: zp, x: p }, { scale: zp, x: -p });
    case 'pan-right':
      return k({ scale: zp, x: -p }, { scale: zp, x: p });
    case 'pan-up':
      return k({ scale: zp, y: p }, { scale: zp, y: -p });
    case 'pan-down':
      return k({ scale: zp, y: -p }, { scale: zp, y: p });
    case 'zoom-in-left':
      return k({ scale: 1 }, { scale: z, x: -p / 2 });
    case 'zoom-in-right':
      return k({ scale: 1 }, { scale: z, x: p / 2 });
  }
}

/** Hình chữ nhật chuẩn hoá theo ảnh gốc (0..1, có thể vượt ra ngoài để lộ nền). */
export interface NormRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Đổi "vùng ảnh hiện trên khung" (cách phần D mô tả khung máy) sang TransformState của engine, với
 * clip fit = 'cover'. Cạnh của rect nên theo đúng tỉ lệ khung; lệch thì engine lấy theo bề ngang.
 * srcAspect và canvasAspect là rộng/cao (ảnh đã xoay EXIF).
 */
export function rectToTransform(rect: NormRect, srcAspect: number, canvasAspect: number): Required<TransformState> {
  // Ở scale 1 (cover), phần ảnh nhìn thấy theo mỗi chiều:
  const visW = Math.min(1, canvasAspect / srcAspect);
  const visH = Math.min(1, srcAspect / canvasAspect);
  const scale = rect.w > 0 ? visW / rect.w : 1;
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  return {
    scale,
    x: (0.5 - cx) * (scale / visW),
    y: (0.5 - cy) * (scale / visH),
    rotation: 0,
  };
}

// ---------------------------------------------------------------------------------------------
// Kích thước khung

const ASPECTS: Record<AspectRatio, [number, number]> = {
  '9:16': [9, 16],
  '16:9': [16, 9],
  '1:1': [1, 1],
  '4:5': [4, 5],
  '3:4': [3, 4],
  '4:3': [4, 3],
};

const SHORT_SIDE: Record<ExportResolution, number> = {
  '480p': 480,
  '720p': 720,
  '1080p': 1080,
  '1440p': 1440,
  '2160p': 2160,
};

/** Kích thước pixel của khung (luôn chẵn, bộ mã hoá cần số chẵn). */
export function canvasSize(aspect: AspectRatio, resolution: ExportResolution): { width: number; height: number } {
  const [aw, ah] = ASPECTS[aspect];
  const short = SHORT_SIDE[resolution];
  const even = (v: number) => Math.max(2, Math.round(v / 2) * 2);
  return aw <= ah
    ? { width: even(short), height: even((short * ah) / aw) }
    : { width: even((short * aw) / ah), height: even(short) };
}

/** bit/giây mặc định: khoảng 0,1 bit mỗi pixel mỗi khung hình (H.264), HEVC bớt 35%. */
export function defaultBitrate(width: number, height: number, fps: number, codec: 'h264' | 'hevc' = 'h264'): number {
  const bpp = codec === 'hevc' ? 0.065 : 0.1;
  return Math.round(clamp(width * height * fps * bpp, 1_000_000, 40_000_000));
}

// ---------------------------------------------------------------------------------------------
// Chuẩn hoá trước khi gửi xuống native

/** Gộp preset + adjust thành một bộ thông số màu cụ thể. */
export function resolveFilter(filter: Filter | undefined): {
  adjust: Required<ColorAdjust>;
  lut?: string;
  intensity: number;
} {
  const preset = findFilterPreset(filter?.preset);
  const intensity = clamp(filter?.intensity ?? 1, 0, 1);
  const keys: (keyof ColorAdjust)[] = [
    'brightness',
    'contrast',
    'saturation',
    'temperature',
    'tint',
    'hue',
    'vignette',
  ];
  const adjust = {} as Required<ColorAdjust>;
  for (const k of keys) {
    const fromPreset = (preset?.adjust[k] ?? 0) * intensity;
    const extra = filter?.adjust?.[k] ?? 0;
    const lim = k === 'hue' ? 180 : 1;
    const lo = k === 'vignette' ? 0 : -lim;
    adjust[k] = clamp(fromPreset + extra, lo, lim);
  }
  return { adjust, lut: filter?.lut, intensity };
}

export interface ValidationIssue {
  path: string;
  message: string;
}

/** Kiểm tra dự án trước khi xem trước hay xuất. Rỗng là hợp lệ. */
export function validateProject(project: Project): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });
  if (project.schemaVersion !== ENGINE_SCHEMA_VERSION) add('schemaVersion', `Cần ${ENGINE_SCHEMA_VERSION}`);
  if (!ASPECTS[project.canvas?.aspect]) add('canvas.aspect', 'Tỉ lệ khung không hợp lệ');
  if (project.main.length === 0) add('main', 'Chưa có clip nào');
  const ids = new Set<string>();
  project.main.forEach((c, i) => {
    const p = `main[${i}]`;
    if (!c.id) add(`${p}.id`, 'Thiếu id');
    if (ids.has(c.id)) add(`${p}.id`, 'Trùng id');
    ids.add(c.id);
    if (!c.uri) add(`${p}.uri`, 'Thiếu uri');
    if (c.type === 'video') {
      if (!(c.trimOutMs > (c.trimInMs ?? 0))) add(`${p}.trimOutMs`, 'Điểm cuối phải sau điểm đầu');
      if ((c.trimInMs ?? 0) < 0) add(`${p}.trimInMs`, 'Không được âm');
    } else if (c.type === 'image') {
      if (!(c.durationMs > 0)) add(`${p}.durationMs`, 'Phải lớn hơn 0');
    } else {
      add(`${p}.type`, 'Loại clip không hợp lệ');
    }
  });
  (project.overlays ?? []).forEach((o, i) => {
    if (!(o.endMs > o.startMs)) add(`overlays[${i}]`, 'endMs phải sau startMs');
    if (o.type === 'sticker' && !o.uri) add(`overlays[${i}].uri`, 'Thiếu uri');
  });
  (project.audio ?? []).forEach((a, i) => {
    if (!a.uri) add(`audio[${i}].uri`, 'Thiếu uri');
    if (!(a.trimOutMs > (a.trimInMs ?? 0))) add(`audio[${i}].trimOutMs`, 'Điểm cuối phải sau điểm đầu');
    if (a.startMs < 0) add(`audio[${i}].startMs`, 'Không được âm');
  });
  return issues;
}

/**
 * Dạng dự án gửi xuống native: đã điền mặc định, đã tính sẵn thời điểm và độ dài, đã gộp bộ lọc.
 * Native không cần biết catalog hay quy tắc mặc định, nên hai bên không lệch nhau.
 */
export function resolveForEngine(project: Project) {
  const starts = clipStartsMs(project);
  const durationMs = projectDurationMs(project);
  const main = project.main.map((c, i) => {
    const dur = clipDurationMs(c);
    const tOut = transitionDurationMs(project, i);
    const tIn = i > 0 ? transitionDurationMs(project, i - 1) : 0;
    const base = {
      id: c.id,
      type: c.type,
      uri: c.uri,
      startMs: starts[i],
      durationMs: dur,
      fit: c.fit ?? 'cover',
      keyframes:
        c.motion && c.motion.keyframes.length > 0
          ? c.motion.keyframes
              .slice()
              .sort((a, b) => a.atMs - b.atMs)
              .map((k) => ({ ...full(k), atMs: k.atMs, easing: k.easing ?? 'ease-in-out' }))
          : [{ ...full(c.transform), atMs: 0, easing: 'linear' as Easing }],
      filter: c.filter ? resolveFilter(c.filter) : null,
      // Nửa sau của chuyển cảnh trước đó chạy trên đầu clip này, nửa đầu của chuyển cảnh ra chạy trên cuối.
      transitionIn: tIn > 0 ? { type: project.main[i - 1].transitionOut!.type, durationMs: tIn } : null,
      transitionOut: tOut > 0 ? { type: c.transitionOut!.type, durationMs: tOut } : null,
      background: c.background ?? project.canvas.background ?? { type: 'color' as const, color: '#000000' },
    };
    if (c.type === 'image') {
      return {
        ...base,
        trimInMs: 0,
        trimOutMs: dur,
        speed: 1,
        keepPitch: true,
        volume: 0,
        decodeMaxPx: c.decodeMaxPx ? Math.max(256, round(c.decodeMaxPx)) : 0,
      };
    }
    return {
      ...base,
      trimInMs: Math.max(0, round(c.trimInMs ?? 0)),
      trimOutMs: round(c.trimOutMs),
      speed: clipSpeed(c),
      keepPitch: c.keepPitch ?? true,
      volume: clamp(c.volume ?? 1, 0, 2),
      audioFadeInMs: Math.max(0, c.audioFadeInMs ?? 0),
      audioFadeOutMs: Math.max(0, c.audioFadeOutMs ?? 0),
      reverse: !!c.reverse,
    };
  });
  const overlays = (project.overlays ?? [])
    .map((o, i) => ({ o, i }))
    .filter(({ o }) => o.startMs < durationMs && o.endMs > o.startMs)
    .sort((a, b) => (a.o.z ?? a.i) - (b.o.z ?? b.i))
    .map(({ o }) => ({
      ...o,
      endMs: Math.min(o.endMs, durationMs),
      position: o.position ?? { x: 0.5, y: 0.5 },
      scale: o.scale ?? 1,
      rotation: o.rotation ?? 0,
      opacity: clamp(o.opacity ?? 1, 0, 1),
      animationIn: o.animationIn ?? { type: 'none' },
      animationOut: o.animationOut ?? { type: 'none' },
    }));
  const audio = (project.audio ?? [])
    .filter((a) => a.startMs < durationMs && a.trimOutMs > (a.trimInMs ?? 0))
    .map((a) => ({
      ...a,
      durationMs: Math.max(
        1,
        Math.min(
          durationMs - a.startMs,
          round(a.durationMs ?? (a.loop ? durationMs - a.startMs : a.trimOutMs - (a.trimInMs ?? 0))),
        ),
      ),
      trimInMs: Math.max(0, a.trimInMs ?? 0),
      volume: clamp(a.volume ?? 1, 0, 2),
      fadeInMs: Math.max(0, a.fadeInMs ?? 0),
      fadeOutMs: Math.max(0, a.fadeOutMs ?? 0),
      loop: !!a.loop,
    }));
  return {
    schemaVersion: project.schemaVersion,
    aspect: project.canvas.aspect,
    background: project.canvas.background ?? { type: 'color' as const, color: '#000000' },
    fps: clamp(round(project.fps ?? 30), 1, 60),
    durationMs,
    fadeInMs: Math.max(0, project.fadeInMs ?? 0),
    fadeOutMs: Math.max(0, project.fadeOutMs ?? 0),
    filter: project.filter ? resolveFilter(project.filter) : null,
    main,
    overlays,
    audio,
  };
}

export type ResolvedProject = ReturnType<typeof resolveForEngine>;

/** Dự án trống để giao diện bắt đầu. */
export function emptyProject(id: string, aspect: AspectRatio = '9:16'): Project {
  return { schemaVersion: ENGINE_SCHEMA_VERSION, id, canvas: { aspect }, fps: 30, main: [], overlays: [], audio: [] };
}
