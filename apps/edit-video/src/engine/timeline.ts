/**
 * Phép tính timeline thuần (không gọi native, chạy được trong test Node). Giao diện (A), template (C)
 * và video từ ảnh (D) dùng chung các hàm này để mọi phần hiểu thời gian giống nhau, và engine native
 * nhận dự án đã qua resolveForEngine().
 */
import {
  CLIP_ANIMATIONS,
  DEFAULT_CLIP_ANIMATION_MS,
  DEFAULT_EFFECT_INTENSITY,
  DEFAULT_TRANSITION_MS,
  findFilterPreset,
  MAX_EFFECTS_PER_CLIP,
  MAX_SPEED,
  MIN_CLIP_MS,
  MIN_SPEED,
  DEFAULT_ACTIVE_COLOR,
  DEFAULT_ACTIVE_SCALE,
  VIDEO_EFFECTS,
} from './catalog';
import {
  assignVideoTracks,
  captionWordRanges,
  checkAdjust3,
  checkBeauty,
  checkBlend,
  checkChromaKey,
  checkCutout,
  checkLayerMask,
  checkLoop,
  checkVideoOverlay,
  checkWords,
  normalizeBeauty,
  normalizeCaptionWords,
  normalizeChromaKey,
  normalizeCutout,
  normalizeLayerMask,
  normalizeOverlayLoop,
  normalizeTextStyle3,
  normalizeVideoOverlayFields,
  isBlendMode,
} from './layers';
import {
  ENGINE_SCHEMA_VERSION,
  type AspectRatio,
  type ClipAnimation,
  type ClipAnimationType,
  type ColorAdjust,
  type Easing,
  type ExportResolution,
  type BlendMode,
  type LayerMask,
  type TextStyle,
  type Filter,
  type MainClip,
  type Motion,
  type Overlay,
  type OverlayAnimation,
  type Project,
  type TransitionType,
  type TimedEffect,
  type TransformKeyframe,
  type TransformState,
  type VideoEffect,
  type VideoEffectType,
  type VideoOverlay,
  type SpeedPoint,
} from './types';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number) => Math.round(v);

// ---------------------------------------------------------------------------------------------
// Độ dài và vị trí

/** Số bậc của đường cong tốc độ gửi xuống bộ máy (mỗi bậc một tốc độ, chia đều đoạn nguồn). */
export const SPEED_CURVE_STEPS = 24;

/** Tốc độ của đường cong tại vị trí `at` (0..1) trong đoạn nguồn, nội suy tuyến tính. */
export function speedAt(points: SpeedPoint[], at: number): number {
  if (!points.length) return 1;
  const x = clamp(at, 0, 1);
  let prev = points[0];
  if (x <= prev.at) return clamp(prev.speed, MIN_SPEED, MAX_SPEED);
  for (const p of points) {
    if (x <= p.at) {
      const f = p.at > prev.at ? (x - prev.at) / (p.at - prev.at) : 1;
      return clamp(prev.speed + (p.speed - prev.speed) * f, MIN_SPEED, MAX_SPEED);
    }
    prev = p;
  }
  return clamp(prev.speed, MIN_SPEED, MAX_SPEED);
}

/**
 * Đường cong tốc độ của clip thành bậc thang (SPEED_CURVE_STEPS bậc, chia đều đoạn nguồn; tốc độ lấy ở giữa bậc).
 * null khi clip không có đường cong hợp lệ hoặc đang phát ngược (đảo ngược dùng tốc độ cố định).
 */
export function speedSteps(clip: MainClip): number[] | null {
  if (clip.type !== 'video' || clip.reverse || !clip.speedCurve || clip.speedCurve.length < 2) return null;
  const pts = clip.speedCurve;
  const out: number[] = [];
  for (let i = 0; i < SPEED_CURVE_STEPS; i++) {
    out.push(Math.round(speedAt(pts, (i + 0.5) / SPEED_CURVE_STEPS) * 1000) / 1000);
  }
  return out;
}

/** Tốc độ trung bình (đoạn nguồn / độ dài trên timeline). Clip có đường cong: trung bình theo thời gian. */
export function clipSpeed(clip: MainClip): number {
  if (clip.type !== 'video') return 1;
  const steps = speedSteps(clip);
  if (!steps) return clamp(clip.speed ?? 1, MIN_SPEED, MAX_SPEED);
  let t = 0;
  for (const s of steps) t += 1 / s;
  return steps.length / t;
}

/** Độ dài clip trên timeline (đã tính tốc độ), ms. */
export function clipDurationMs(clip: MainClip): number {
  if (clip.type === 'image') return Math.max(MIN_CLIP_MS, round(clip.durationMs));
  const src = Math.max(0, clip.trimOutMs - (clip.trimInMs ?? 0));
  const steps = speedSteps(clip);
  if (steps) {
    let t = 0;
    for (const s of steps) t += src / steps.length / s;
    return Math.max(1, round(t));
  }
  return Math.max(1, round(src / clipSpeed(clip)));
}

/** Thời gian nguồn (ms, tính từ điểm vào) ứng với `offsetMs` trên timeline của clip có đường cong tốc độ. */
function curveSourceOffset(steps: number[], srcMs: number, offsetMs: number): number {
  const stepSrc = srcMs / steps.length;
  let left = Math.max(0, offsetMs);
  let src = 0;
  for (const s of steps) {
    const dur = stepSrc / s;
    if (left <= dur) return src + left * s;
    left -= dur;
    src += stepSrc;
  }
  return srcMs;
}

/** Cắt đường cong theo đoạn [a, b] (0..1) của đoạn nguồn cũ, đưa về 0..1 của đoạn mới. */
export function subCurve(points: SpeedPoint[], a: number, b: number): SpeedPoint[] {
  const lo = clamp(Math.min(a, b), 0, 1);
  const hi = clamp(Math.max(a, b), 0, 1);
  if (hi - lo < 1e-6)
    return [
      { at: 0, speed: speedAt(points, lo) },
      { at: 1, speed: speedAt(points, lo) },
    ];
  const inner = points
    .filter((p) => p.at > lo && p.at < hi)
    .map((p) => ({ at: (p.at - lo) / (hi - lo), speed: p.speed }));
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return [
    { at: 0, speed: r(speedAt(points, lo)) },
    ...inner.map((p) => ({ at: r(p.at), speed: r(p.speed) })),
    { at: 1, speed: r(speedAt(points, hi)) },
  ];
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

/** Đoạn dài nhất đảo ngược được, ms (khớp Reverser.MAX_MS bên native). */
export const REVERSE_MAX_MS = 180_000;

/** Đổi vị trí trong clip (timeline) sang vị trí trong file gốc, ms. */
export function sourceTimeMs(clip: MainClip, offsetMs: number): number {
  if (clip.type === 'image') return 0;
  // Phát ngược: đi từ điểm ra về điểm vào.
  if (clip.reverse) return round(clip.trimOutMs - offsetMs * clipSpeed(clip));
  const steps = speedSteps(clip);
  if (steps) {
    const src = Math.max(0, clip.trimOutMs - (clip.trimInMs ?? 0));
    return round((clip.trimInMs ?? 0) + curveSourceOffset(steps, src, offsetMs));
  }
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
  // Đường cong tốc độ: mỗi nửa giữ phần đường cong của mình.
  const steps = speedSteps(clip);
  let curves: [SpeedPoint[] | undefined, SpeedPoint[] | undefined] = [clip.speedCurve, clip.speedCurve];
  if (steps && clip.speedCurve) {
    const src = Math.max(1, clip.trimOutMs - (clip.trimInMs ?? 0));
    const f = (srcCut - (clip.trimInMs ?? 0)) / src;
    curves = [subCurve(clip.speedCurve, 0, f), subCurve(clip.speedCurve, f, 1)];
  }
  // Phát ngược: phần phát trước nằm ở cuối đoạn nguồn.
  const a: MainClip = {
    ...clip,
    speedCurve: curves[0],
    ...(clip.reverse ? { trimInMs: srcCut } : { trimOutMs: srcCut }),
    motion: m1,
    transitionOut: undefined,
    audioFadeOutMs: undefined,
  };
  const b: MainClip = {
    ...clip,
    id: newId,
    speedCurve: curves[1],
    ...(clip.reverse ? { trimOutMs: srcCut } : { trimInMs: srcCut }),
    motion: m2,
    audioFadeInMs: undefined,
  };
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
  // Tốc độ cố định thay cho đường cong (B9).
  return replaceClip(project, i, { ...clip, speed: clamp(speed, MIN_SPEED, MAX_SPEED), speedCurve: undefined });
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
// Đợt 2: hiệu ứng hình, hoạt ảnh vào/ra của clip, chuyển động lớp chữ/sticker

/** Rãnh hiệu ứng: số hiệu ứng tối đa chạy cùng lúc. Thừa thì engine bỏ cái bắt đầu sau. */
export const MAX_ACTIVE_TIMED_EFFECTS = 3;

const EFFECT_IDS: ReadonlySet<string> = new Set(VIDEO_EFFECTS.map((e) => e.id));
const CLIP_ANIMATION_IDS: ReadonlySet<string> = new Set(CLIP_ANIMATIONS.map((a) => a.id));

const finite = (v: number | undefined, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

export function isVideoEffectType(type: string): type is VideoEffectType {
  return EFFECT_IDS.has(type);
}

/** Hiệu ứng đã điền mặc định: độ mạnh 0..1 (mặc định 0.6), tốc độ 0.25..4 (mặc định 1). */
export function normalizeEffect<T extends VideoEffect>(effect: T): T & Required<VideoEffect> {
  return {
    ...effect,
    intensity: clamp(finite(effect.intensity, DEFAULT_EFFECT_INTENSITY), 0, 1),
    speed: clamp(finite(effect.speed, 1), MIN_SPEED, MAX_SPEED),
  };
}

/** Độ dài thật của hoạt ảnh vào/ra của clip, ms. 0 nếu không có. Mỗi cái không quá nửa clip. */
export interface ClipAnimationWindow {
  inMs: number;
  outMs: number;
}

/**
 * Độ dài thật của hoạt ảnh vào và ra của clip (mặc định 500 ms, giới hạn ở nửa độ dài clip). `durationMs` là độ dài
 * clip trên timeline, bỏ trống thì tính bằng clipDurationMs(clip). Hoạt ảnh vào chạy trong [0, inMs) tính từ đầu clip,
 * hoạt ảnh ra trong [durationMs − outMs, durationMs).
 */
export function clipAnimationWindow(clip: MainClip, durationMs: number = clipDurationMs(clip)): ClipAnimationWindow {
  const half = Math.max(0, durationMs) / 2;
  const len = (a: ClipAnimation | undefined) =>
    !a || a.type === 'none' || !CLIP_ANIMATION_IDS.has(a.type)
      ? 0
      : Math.max(0, round(Math.min(finite(a.durationMs, DEFAULT_CLIP_ANIMATION_MS), half)));
  return { inMs: len(clip.animationIn), outMs: len(clip.animationOut) };
}

/** Vị trí (tâm, tỉ lệ khung), phóng và xoay (độ) của một lớp chữ/sticker. */
export interface OverlayPlacement {
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

/**
 * Vị trí, phóng, xoay của lớp tại thời điểm `timeMs` của DỰ ÁN (chưa tính hoạt ảnh vào/ra): position + x/y của keyframe,
 * scale × scale của keyframe, rotation + rotation của keyframe. Keyframe có atMs tính từ startMs của lớp. Engine native
 * dùng đúng công thức này (Overlays.kt).
 */
export function evalOverlayMotion(
  overlay: Pick<Overlay, 'startMs' | 'position' | 'scale' | 'rotation' | 'motion'>,
  timeMs: number,
): OverlayPlacement {
  const base: OverlayPlacement = {
    x: overlay.position?.x ?? 0.5,
    y: overlay.position?.y ?? 0.5,
    scale: overlay.scale ?? 1,
    rotation: overlay.rotation ?? 0,
  };
  const ks = overlay.motion?.keyframes;
  if (!ks || ks.length === 0) return base;
  const m = evalKeyframes(ks, timeMs - overlay.startMs);
  return { x: base.x + m.x, y: base.y + m.y, scale: base.scale * m.scale, rotation: base.rotation + m.rotation };
}

/**
 * Hiệu ứng trên rãnh hiệu ứng đang chạy ở `timeMs` (startMs ≤ t < endMs), theo đúng thứ tự engine chọn: xếp theo
 * startMs (bằng nhau thì theo thứ tự trong mảng), tối đa MAX_ACTIVE_TIMED_EFFECTS.
 */
export function activeEffectsAt(project: Pick<Project, 'effects'>, timeMs: number): TimedEffect[] {
  return sortedTimedEffects(project.effects)
    .filter((e) => e.startMs <= timeMs && timeMs < e.endMs)
    .slice(0, MAX_ACTIVE_TIMED_EFFECTS);
}

function sortedTimedEffects(effects: TimedEffect[] | undefined): TimedEffect[] {
  return (effects ?? [])
    .map((e, i) => ({ e, i }))
    .sort((a, b) => a.e.startMs - b.e.startMs || a.i - b.i)
    .map(({ e }) => e);
}

function normalizeAnimation(a: ClipAnimation | undefined, maxMs: number): ClipAnimation | undefined {
  if (!a || a.type === 'none' || !CLIP_ANIMATION_IDS.has(a.type)) return undefined;
  return {
    type: a.type as ClipAnimationType,
    durationMs: Math.max(0, round(Math.min(finite(a.durationMs, DEFAULT_CLIP_ANIMATION_MS), maxMs))),
  };
}

function normalizeMotion(m: Motion | undefined): Motion | undefined {
  if (!m || m.keyframes.length === 0) return undefined;
  return { keyframes: m.keyframes.slice().sort((a, b) => a.atMs - b.atMs) };
}

function normalizeEffects(effects: VideoEffect[] | undefined) {
  return (effects ?? [])
    .filter((e) => isVideoEffectType(e.type))
    .slice(0, MAX_EFFECTS_PER_CLIP)
    .map((e) => normalizeEffect(e));
}

/** Đợt 3 cho một lớp: chuyển động lặp, phụ đề từng chữ, hoà trộn và mặt nạ của nhãn dán, mọi trường của lớp video. */
function normalizeOverlay3(o: Overlay): Overlay {
  let out: Overlay = o;
  if (o.loop !== undefined) {
    out = { ...out, loop: o.loop ? normalizeOverlayLoop(o.loop) : undefined };
    if (!out.loop) delete out.loop;
  }
  if (out.type === 'text') {
    if (out.words !== undefined) {
      const words = normalizeCaptionWords(out.words);
      out = { ...out, words };
      if (words.length === 0) delete out.words;
    }
    if (out.style) out = { ...out, style: normalizeTextStyle3(out.style) };
  } else if (out.type === 'sticker') {
    if (out.blend !== undefined) {
      out = { ...out, blend: isBlendMode(out.blend) ? out.blend : 'normal' };
    }
    if (out.mask !== undefined) {
      out = { ...out, mask: out.mask ? normalizeLayerMask(out.mask) : undefined };
      if (!out.mask) delete out.mask;
    }
  } else if (out.type === 'video') {
    out = normalizeVideoOverlayFields(out);
    out.effects = normalizeEffects(out.effects);
  }
  return out;
}

/**
 * Điền mặc định cho các trường đợt 2 (không sửa dự án gốc, gọi lại nhiều lần cho cùng kết quả):
 * - clip: `flipH`/`flipV` thành boolean, `effects` chỉ giữ mã có trong VIDEO_EFFECTS, tối đa 3, đã điền độ mạnh/tốc độ;
 *   `animationIn/Out` bỏ nếu 'none' hoặc mã lạ, durationMs đã giới hạn ở nửa clip.
 * - lớp chữ/sticker: keyframes của `motion` xếp theo atMs, motion rỗng thì bỏ.
 * - `Project.effects`: bỏ mã lạ và khoảng rỗng (endMs ≤ startMs), làm tròn ms, xếp theo startMs, đã điền mặc định.
 * Đợt 3 (layers.ts): `cutout`/`beauty`/`chromaKey` của clip và lớp video đã điền mặc định (cutout thiếu file mặt nạ,
 * beauty toàn 0 thì bỏ); lớp: `loop` (mã lạ thì bỏ), `words` hợp lệ xếp theo thời gian, `style.activeScale` 1..1.5;
 * nhãn dán: `blend` lạ thành 'normal', `mask` hình lạ thì bỏ; lớp video: kind/trim/speed/volume/width/flip/blend/radius
 * điền mặc định, effects như clip.
 * Dự án đã qua validateProject thì normalizeProject không bỏ gì, chỉ điền mặc định.
 */
export function normalizeProject(project: Project): Project {
  const main = project.main.map((c) => {
    const dur = clipDurationMs(c);
    const out: MainClip = {
      ...c,
      flipH: !!c.flipH,
      flipV: !!c.flipV,
      effects: normalizeEffects(c.effects),
      animationIn: normalizeAnimation(c.animationIn, dur / 2),
      animationOut: normalizeAnimation(c.animationOut, dur / 2),
    };
    if (!out.animationIn) delete out.animationIn;
    if (!out.animationOut) delete out.animationOut;
    // Đợt 3: tách nền, làm đẹp, phông xanh. Khối sai (thiếu file mặt nạ, mọi thanh làm đẹp bằng 0) thì bỏ.
    if (c.cutout !== undefined) out.cutout = c.cutout ? normalizeCutout(c.cutout) : undefined;
    if (c.beauty !== undefined) out.beauty = c.beauty ? normalizeBeauty(c.beauty) : undefined;
    if (c.chromaKey !== undefined) out.chromaKey = c.chromaKey ? normalizeChromaKey(c.chromaKey) : undefined;
    if (!out.cutout) delete out.cutout;
    if (!out.beauty) delete out.beauty;
    if (!out.chromaKey) delete out.chromaKey;
    return out;
  });
  const overlays = project.overlays?.map((o) => {
    const motion = normalizeMotion(o.motion);
    if (motion) return normalizeOverlay3({ ...o, motion });
    const { motion: _drop, ...rest } = o;
    return normalizeOverlay3(rest as Overlay);
  });
  const effects = sortedTimedEffects(project.effects)
    .filter((e) => isVideoEffectType(e.type))
    .map((e) => normalizeEffect({ ...e, startMs: Math.max(0, round(e.startMs)), endMs: round(e.endMs) }))
    .filter((e) => e.endMs > e.startMs);
  const res: Project = { ...project, main, effects };
  if (overlays) res.overlays = overlays;
  return res;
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
    'sharpen',
    'denoise',
  ];
  const adjust = {} as Required<ColorAdjust>;
  for (const k of keys) {
    const fromPreset = (preset?.adjust[k] ?? 0) * intensity;
    const extra = filter?.adjust?.[k] ?? 0;
    const lim = k === 'hue' ? 180 : 1;
    // Tối góc, làm nét, giảm nhiễu chỉ 0..1 (preset không có làm nét/giảm nhiễu).
    const lo = k === 'vignette' || k === 'sharpen' || k === 'denoise' ? 0 : -lim;
    adjust[k] = clamp(fromPreset + extra, lo, lim);
  }
  return { adjust, lut: filter?.lut, intensity };
}

export interface ValidationIssue {
  path: string;
  message: string;
}

function checkEffect(e: VideoEffect, path: string, add: (path: string, message: string) => void) {
  if (!isVideoEffectType(e.type)) add(`${path}.type`, 'Hiệu ứng không có trong VIDEO_EFFECTS');
  if (e.intensity !== undefined && !(e.intensity >= 0 && e.intensity <= 1)) add(`${path}.intensity`, 'Phải trong 0..1');
  if (e.speed !== undefined && !(e.speed >= MIN_SPEED && e.speed <= MAX_SPEED)) {
    add(`${path}.speed`, `Phải trong ${MIN_SPEED}..${MAX_SPEED}`);
  }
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
      const sc = c.speedCurve;
      if (sc) {
        const ok =
          sc.length >= 2 &&
          sc.length <= 16 &&
          sc[0].at === 0 &&
          sc[sc.length - 1].at === 1 &&
          sc.every((q, k) => q.speed >= MIN_SPEED && q.speed <= MAX_SPEED && (k === 0 || q.at >= sc[k - 1].at));
        if (!ok) add(`${p}.speedCurve`, `2..16 điểm, at tăng dần từ 0 tới 1, tốc độ ${MIN_SPEED}..${MAX_SPEED}`);
      }
    } else if (c.type === 'image') {
      if (!(c.durationMs > 0)) add(`${p}.durationMs`, 'Phải lớn hơn 0');
    } else {
      add(`${p}.type`, 'Loại clip không hợp lệ');
    }
    const fx = c.effects ?? [];
    if (fx.length > MAX_EFFECTS_PER_CLIP) add(`${p}.effects`, `Tối đa ${MAX_EFFECTS_PER_CLIP} hiệu ứng mỗi clip`);
    fx.forEach((e, j) => checkEffect(e, `${p}.effects[${j}]`, add));
    for (const key of ['animationIn', 'animationOut'] as const) {
      const a = c[key];
      if (!a) continue;
      if (!CLIP_ANIMATION_IDS.has(a.type)) add(`${p}.${key}.type`, 'Hoạt ảnh không có trong CLIP_ANIMATIONS');
      if (a.durationMs !== undefined && !(a.durationMs >= 0)) add(`${p}.${key}.durationMs`, 'Không được âm');
    }
    checkAdjust3(c.filter?.adjust, `${p}.filter.adjust`, add);
    checkCutout(c.cutout, `${p}.cutout`, add);
    checkBeauty(c.beauty, `${p}.beauty`, add);
    checkChromaKey(c.chromaKey, `${p}.chromaKey`, add);
  });
  checkAdjust3(project.filter?.adjust, 'filter.adjust', add);
  (project.overlays ?? []).forEach((o, i) => {
    if (!(o.endMs > o.startMs)) add(`overlays[${i}]`, 'endMs phải sau startMs');
    if (o.type === 'sticker' && !o.uri) add(`overlays[${i}].uri`, 'Thiếu uri');
    (o.motion?.keyframes ?? []).forEach((k, j) => {
      if (!(k.atMs >= 0)) add(`overlays[${i}].motion.keyframes[${j}].atMs`, 'Không được âm');
    });
    checkLoop(o.loop, `overlays[${i}].loop`, add);
    if (o.type === 'text') checkWords(o.words, o.style, `overlays[${i}]`, add);
    if (o.type === 'sticker') {
      checkBlend(o.blend, `overlays[${i}].blend`, add);
      checkLayerMask(o.mask, `overlays[${i}].mask`, add);
    }
    if (o.type === 'video') {
      checkVideoOverlay(o, `overlays[${i}]`, add);
      const fx = o.effects ?? [];
      if (fx.length > MAX_EFFECTS_PER_CLIP)
        add(`overlays[${i}].effects`, `Tối đa ${MAX_EFFECTS_PER_CLIP} hiệu ứng mỗi lớp`);
      fx.forEach((e, j) => checkEffect(e, `overlays[${i}].effects[${j}]`, add));
    }
  });
  const timedIds = new Set<string>();
  (project.effects ?? []).forEach((e, i) => {
    const p = `effects[${i}]`;
    if (!e.id) add(`${p}.id`, 'Thiếu id');
    else if (timedIds.has(e.id)) add(`${p}.id`, 'Trùng id');
    timedIds.add(e.id);
    if (!(e.startMs >= 0)) add(`${p}.startMs`, 'Không được âm');
    if (!(e.endMs > e.startMs)) add(`${p}.endMs`, 'endMs phải sau startMs');
    checkEffect(e, p, add);
  });
  (project.audio ?? []).forEach((a, i) => {
    if (!a.uri) add(`audio[${i}].uri`, 'Thiếu uri');
    if (!(a.trimOutMs > (a.trimInMs ?? 0))) add(`audio[${i}].trimOutMs`, 'Điểm cuối phải sau điểm đầu');
    if (a.startMs < 0) add(`audio[${i}].startMs`, 'Không được âm');
    if (a.voiceEffect && !VOICE_FX.has(a.voiceEffect)) add(`audio[${i}].voiceEffect`, 'Hiệu ứng giọng lạ');
  });
  return issues;
}

/** Phần đợt 3 của một lớp khi gửi xuống native (lớp đã qua normalizeProject). */
export interface ResolvedLayerFields {
  words?: { text: string; startMs: number; endMs: number }[];
  style?: TextStyle;
  /** Vị trí ký tự [từ, tới) của từng chữ trong text, [-1, -1] nếu không tìm thấy. */
  wordRanges?: [number, number][];
  blend?: BlendMode;
  mask?: Required<LayerMask> | null;
  track?: number;
  kind?: 'video' | 'image';
  trimInMs?: number;
  /** -1: dùng tới khi đủ độ dài lớp (native giới hạn ở độ dài file). */
  trimOutMs?: number;
  speed?: number;
  volume?: number;
  width?: number;
  flipH?: boolean;
  flipV?: boolean;
  filter?: ReturnType<typeof resolveFilter> | null;
  effects?: { type: VideoEffectType; intensity: number; speed: number }[];
  chromaKey?: VideoOverlay['chromaKey'] | null;
  cutout?: VideoOverlay['cutout'] | null;
  beauty?: VideoOverlay['beauty'] | null;
  border?: VideoOverlay['border'] | null;
  radius?: number;
}

function resolveLayerFields(o: Overlay, track: number): ResolvedLayerFields {
  if (o.type === 'text') {
    const words = o.words ?? [];
    if (words.length === 0) return { words: [], wordRanges: [] };
    return {
      words,
      wordRanges: captionWordRanges(o.text, words),
      style: {
        ...o.style,
        activeColor: o.style?.activeColor ?? DEFAULT_ACTIVE_COLOR,
        activeScale: o.style?.activeScale ?? DEFAULT_ACTIVE_SCALE,
      },
    };
  }
  if (o.type === 'sticker') return { blend: o.blend ?? 'normal', mask: (o.mask as Required<LayerMask>) ?? null };
  return {
    track,
    kind: o.kind ?? 'video',
    trimInMs: o.trimInMs ?? 0,
    trimOutMs: o.trimOutMs ?? -1,
    speed: o.speed ?? 1,
    volume: o.volume ?? 1,
    width: o.width ?? 0.5,
    flipH: !!o.flipH,
    flipV: !!o.flipV,
    filter: o.filter ? resolveFilter(o.filter) : null,
    effects: (o.effects ?? []).map((e) => ({ type: e.type, intensity: e.intensity!, speed: e.speed! })),
    blend: o.blend ?? 'normal',
    mask: (o.mask as Required<LayerMask>) ?? null,
    chromaKey: o.chromaKey ?? null,
    cutout: o.cutout ?? null,
    beauty: o.beauty ?? null,
    border: o.border ?? null,
    radius: o.radius ?? 0,
  };
}

// ---------------------------------------------------------------------------------------------
// Chuyển cảnh chồng lớp (mã `x-…`). Native không biết các mã này: ở đây đổi thành MỘT lớp video chồng lên đầu clip sau,
// là phần đuôi của clip trước (chạy tiếp qua điểm cắt, hết hình thì đứng ở khung cuối) biến mất theo kiểu đã chọn. Lớp
// tự vừa khung như clip chính (`fit`), nên hai hình khớp nhau. Độ dài timeline không đổi.

export const isOverlapTransition = (type: string): boolean => type.startsWith('x-');

/** Mã chuyển cảnh gửi cho bản native khi không dựng được lớp chồng (clip đảo ngược, hết rãnh): vẽ như mờ dần. */
const overlapFallback = (type: string): TransitionType =>
  isOverlapTransition(type) ? 'fade' : (type as TransitionType);

const OVERLAP_TRAVEL = 1.6;

interface OverlapLayer extends VideoOverlay {
  fit: 'cover' | 'contain';
}

function overlapLayers(project: Project, starts: number[]): { layers: OverlapLayer[]; used: Set<number> } {
  const layers: OverlapLayer[] = [];
  const used = new Set<number>();
  for (let i = 0; i < project.main.length - 1; i++) {
    const a = project.main[i];
    const type = a.transitionOut?.type;
    if (!type || !isOverlapTransition(type)) continue;
    const d = transitionDurationMs(project, i);
    if (d <= 0 || (a.type === 'video' && a.reverse)) continue;
    const cut = starts[i + 1];
    const tr = clipTransformAt(a, clipDurationMs(a));
    // Đuôi đoạn trước chạy tiếp với tốc độ ở cuối đoạn (đường cong: bậc cuối).
    const tail = speedSteps(a);
    const speed = tail ? tail[tail.length - 1] : clipSpeed(a);
    const motion = (kf: Partial<TransformKeyframe>[]): Motion => ({
      keyframes: kf.map((k, n) => ({ atMs: n === 0 ? 0 : d, easing: 'ease-in' as Easing, ...k })),
    });
    let animationOut: OverlayAnimation = { type: 'none' };
    let layerMotion: Motion | undefined;
    switch (type) {
      case 'x-dissolve':
        animationOut = { type: 'fade', durationMs: d };
        break;
      case 'x-slide-left':
        layerMotion = motion([{ x: 0 }, { x: -OVERLAP_TRAVEL }]);
        break;
      case 'x-slide-right':
        layerMotion = motion([{ x: 0 }, { x: OVERLAP_TRAVEL }]);
        break;
      case 'x-slide-up':
        layerMotion = motion([{ y: 0 }, { y: -OVERLAP_TRAVEL }]);
        break;
      case 'x-slide-down':
        layerMotion = motion([{ y: 0 }, { y: OVERLAP_TRAVEL }]);
        break;
      case 'x-zoom':
        animationOut = { type: 'fade', durationMs: d };
        layerMotion = motion([{ scale: 1 }, { scale: 1.5 }]);
        break;
      case 'x-spin':
        animationOut = { type: 'spin', durationMs: d };
        break;
    }
    const isVideo = a.type === 'video';
    layers.push({
      id: `x-${a.id}`,
      type: 'video',
      uri: a.uri,
      kind: isVideo ? 'video' : 'image',
      startMs: cut,
      endMs: cut + d,
      // Phần nguồn ngay sau điểm ra; hết file thì engine giữ khung cuối.
      trimInMs: isVideo ? a.trimOutMs : 0,
      trimOutMs: isVideo ? a.trimOutMs + round(d * speed) : -1,
      speed,
      volume: 0,
      width: 1,
      fit: a.fit ?? 'cover',
      position: { x: 0.5 + tr.x, y: 0.5 + tr.y },
      scale: tr.scale,
      rotation: tr.rotation,
      flipH: !!a.flipH,
      flipV: !!a.flipV,
      filter: a.filter,
      effects: a.effects,
      animationOut,
      motion: layerMotion,
      z: -1,
    });
    used.add(i);
  }
  return { layers, used };
}

/**
 * Dạng dự án gửi xuống native: đã điền mặc định, đã tính sẵn thời điểm và độ dài, đã gộp bộ lọc.
 * Native không cần biết catalog hay quy tắc mặc định, nên hai bên không lệch nhau.
 */
export function resolveForEngine(input: Project) {
  const project = normalizeProject(input);
  const starts = clipStartsMs(project);
  const durationMs = projectDurationMs(project);
  const { layers: overlapExtra, used: overlapUsed } = overlapLayers(project, starts);
  const main = project.main.map((c, i) => {
    const dur = clipDurationMs(c);
    // Chuyển cảnh chồng lớp đã thành lớp video riêng: clip chính không vẽ nửa vào/ra nữa.
    const tOut = overlapUsed.has(i) ? 0 : transitionDurationMs(project, i);
    const tIn = i > 0 && !overlapUsed.has(i - 1) ? transitionDurationMs(project, i - 1) : 0;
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
      transitionIn:
        tIn > 0 ? { type: overlapFallback(project.main[i - 1].transitionOut!.type), durationMs: tIn } : null,
      transitionOut: tOut > 0 ? { type: overlapFallback(c.transitionOut!.type), durationMs: tOut } : null,
      background: c.background ?? project.canvas.background ?? { type: 'color' as const, color: '#000000' },
      flipH: !!c.flipH,
      flipV: !!c.flipV,
      effects: (c.effects ?? []).map((e) => ({ type: e.type, intensity: e.intensity!, speed: e.speed! })),
      animationIn: c.animationIn ? { type: c.animationIn.type, durationMs: c.animationIn.durationMs! } : null,
      animationOut: c.animationOut ? { type: c.animationOut.type, durationMs: c.animationOut.durationMs! } : null,
      // Đợt 3 (đã điền mặc định ở normalizeProject).
      cutout: c.cutout ?? null,
      beauty: c.beauty ?? null,
      chromaKey: c.chromaKey ?? null,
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
      // B9: bậc thang tốc độ (chia đều đoạn nguồn); rỗng = dùng `speed`.
      speedSteps: speedSteps(c) ?? [],
      keepPitch: c.keepPitch ?? true,
      volume: clamp(c.volume ?? 1, 0, 2),
      audioFadeInMs: Math.max(0, c.audioFadeInMs ?? 0),
      audioFadeOutMs: Math.max(0, c.audioFadeOutMs ?? 0),
      reverse: !!c.reverse,
      // C10: engine bỏ qua khi có đường cong tốc độ (speedSteps).
      stabilize: c.stabilize ?? 0,
      smoothSlow: !!c.smoothSlow,
    };
  });
  const shown = [...(project.overlays ?? []), ...overlapExtra]
    .map((o, i) => ({ o, i }))
    .filter(({ o }) => o.startMs < durationMs && o.endMs > o.startMs);
  // Lớp video chia vào rãnh (bộ giải mã); lớp không còn rãnh thì bỏ (assignVideoTracks).
  const videos = shown.filter(({ o }) => o.type === 'video');
  const tracks = assignVideoTracks(
    videos.map(({ o }) => ({ startMs: o.startMs, endMs: Math.min(o.endMs, durationMs) })),
  );
  const trackOf = new Map<number, number>(videos.map(({ i }, k) => [i, tracks[k]]));
  const overlays = shown
    .filter(({ o, i }) => o.type !== 'video' || (trackOf.get(i) ?? -1) >= 0)
    .sort((a, b) => (a.o.z ?? a.i) - (b.o.z ?? b.i))
    .map(({ o: { motion, ...o }, i }) => ({
      ...o,
      // Chuyển động theo keyframe (atMs tính từ startMs của lớp), dạng đầy đủ như keyframes của clip. Rỗng = đứng yên.
      keyframes: (motion?.keyframes ?? []).map((k) => ({
        ...full(k),
        atMs: k.atMs,
        easing: k.easing ?? 'ease-in-out',
      })),
      endMs: Math.min(o.endMs, durationMs),
      position: o.position ?? { x: 0.5, y: 0.5 },
      scale: o.scale ?? 1,
      rotation: o.rotation ?? 0,
      opacity: clamp(o.opacity ?? 1, 0, 1),
      animationIn: o.animationIn ?? { type: 'none' },
      animationOut: o.animationOut ?? { type: 'none' },
      // Đợt 3: chuyển động lặp cho mọi lớp, và phần riêng theo loại lớp.
      loop: o.loop ?? null,
      ...resolveLayerFields(o as Overlay, trackOf.get(i) ?? -1),
      ...('fit' in o ? { fit: (o as OverlapLayer).fit } : {}),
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
    // Rãnh hiệu ứng, đã xếp theo startMs và cắt theo độ dài video. Engine chọn tối đa 3 cái đang chạy mỗi khung.
    effects: (project.effects ?? [])
      .filter((e) => e.startMs < durationMs)
      .map((e) => ({
        id: e.id,
        type: e.type,
        intensity: e.intensity!,
        speed: e.speed!,
        startMs: e.startMs,
        endMs: Math.min(e.endMs, durationMs),
      })),
  };
}

export type ResolvedProject = ReturnType<typeof resolveForEngine>;

/** Dự án trống để giao diện bắt đầu. */
export function emptyProject(id: string, aspect: AspectRatio = '9:16'): Project {
  return { schemaVersion: ENGINE_SCHEMA_VERSION, id, canvas: { aspect }, fps: 30, main: [], overlays: [], audio: [] };
}

/** B9: đặt (hoặc bỏ, `points` null) đường cong tốc độ cho clip video; tốc độ cố định về 1. */
export function setClipSpeedCurve(project: Project, clipId: string, points: SpeedPoint[] | null): Project {
  const i = indexOf(project, clipId);
  const clip = project.main[i];
  if (clip.type !== 'video') return project;
  if (!points) return replaceClip(project, i, { ...clip, speedCurve: undefined });
  const pts = points
    .map((q) => ({ at: clamp(q.at, 0, 1), speed: clamp(q.speed, MIN_SPEED, MAX_SPEED) }))
    .sort((a, b) => a.at - b.at)
    .slice(0, 16);
  if (pts.length < 2) return project;
  pts[0] = { ...pts[0], at: 0 };
  pts[pts.length - 1] = { ...pts[pts.length - 1], at: 1 };
  return replaceClip(project, i, { ...clip, speed: undefined, speedCurve: pts });
}

/** E6: mã hiệu ứng giọng bộ máy nhận (khớp VoiceFxProcessor.TYPES). */
const VOICE_FX = new Set(['chipmunk', 'deep', 'robot', 'echo', 'radio', 'denoise']);
