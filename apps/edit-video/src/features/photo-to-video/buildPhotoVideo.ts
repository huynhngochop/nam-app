// Dựng dự án video từ danh sách ảnh. Hàm thuần: không gọi React Native, không đọc file, không dùng mạng.
// Màn hình chọn ảnh gọi nó ngay; bộ tự sinh theo lịch (giai đoạn 3) gọi y hệt khi app chạy nền.
import { TEXT_POSITIONS } from '../../engine/catalog';
import {
  ENGINE_SCHEMA_VERSION,
  type AudioClip,
  type Filter,
  type ImageClip,
  type Project,
  type TextOverlay,
  type TextStyle,
} from '../../engine/types';
import {
  aspectValue,
  decodeMaxPx,
  OUTPUT_SIZE,
  smartCrop,
  type FitMode,
  type FocusPoint,
  type PhotoAspect,
} from './geometry';
import { buildMotion, chooseMotion, MAX_ZOOM, toEngineKeyframes, type MotionKind, type MotionStyle } from './motion';
import { sortByTaken } from './photoList';
import { makeRng, seedFrom } from './rng';
import { planTiming, type TimingOption } from './timing';
import { chooseTransitions, transitionDuration, type TransitionMood, type TransitionStyle } from './transitions';

export interface PhotoInput {
  uri: string;
  /** Kích thước sau khi xoay theo EXIF (đúng chiều người xem thấy). */
  width: number;
  height: number;
  /** Thời điểm chụp (ms), để sắp theo ngày. */
  takenAt?: number;
  /** Điểm cần giữ trong khung (0..1), ví dụ khuôn mặt nếu có bộ dò. */
  focus?: FocusPoint;
  caption?: string;
}

export interface MusicInput {
  /** URI file nhạc (nhạc đóng trong app được phần sở hữu tài sản chép ra file trước). */
  uri: string;
  durationMs: number;
  beatsMs?: number[];
  bpm?: number;
  volume?: number;
}

/** Tuỳ chọn chỉ gồm dữ liệu thuần (JSON được), để lưu thành "công thức" cho lịch tự sinh. */
export interface PhotoVideoOptions {
  aspect?: PhotoAspect;
  fit?: FitMode;
  /** Mặc định: theo nhịp nếu có nhạc, không thì 2,5 giây mỗi ảnh. */
  timing?: TimingOption;
  motion?: MotionStyle;
  transitions?: TransitionStyle;
  mood?: TransitionMood;
  order?: 'asIs' | 'takenAt' | 'shuffle';
  title?: string;
  /** Dòng cuối video, ví dụ "Hè 2026". */
  ending?: string;
  showCaptions?: boolean;
  /** Kiểu chữ; mặc định theo mood (phần C có thể truyền preset của template). */
  textStyle?: TextStyle;
  textPosition?: keyof typeof TEXT_POSITIONS;
  /** Bộ lọc chung cho cả video. */
  filter?: Filter;
  music?: MusicInput;
  /** Cùng seed và cùng ảnh luôn ra cùng video. Mặc định suy từ danh sách ảnh. */
  seed?: number;
  name?: string;
  /** Mã dự án; mặc định suy từ seed để không phụ thuộc giờ máy. */
  id?: string;
}

export const MAX_PHOTOS = 200;
/** Video ảnh dài tối đa 10 phút. */
export const MAX_TOTAL_MS = 10 * 60 * 1000;

export class PhotoVideoError extends Error {
  constructor(
    public code: 'noPhotos' | 'tooManyPhotos' | 'badPhoto',
    message: string,
  ) {
    super(message);
  }
}

function orderPhotos(photos: PhotoInput[], order: PhotoVideoOptions['order'], seed: number): PhotoInput[] {
  // Ổn định: ảnh không có ngày giữ chỗ cũ tương đối.
  if (order === 'takenAt') return sortByTaken(photos);
  if (order === 'shuffle') {
    const out = photos.slice();
    const rng = makeRng(seed ^ 0x9e3779b9);
    for (let i = out.length - 1; i > 0; i--) {
      const j = rng.int(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
  return photos;
}

export function buildPhotoVideo(photos: PhotoInput[], options: PhotoVideoOptions = {}): Project {
  if (!photos.length) throw new PhotoVideoError('noPhotos', 'Chưa chọn ảnh nào');
  if (photos.length > MAX_PHOTOS) throw new PhotoVideoError('tooManyPhotos', `Tối đa ${MAX_PHOTOS} ảnh mỗi video`);
  for (const p of photos)
    if (!p.uri || !(p.width > 0) || !(p.height > 0)) throw new PhotoVideoError('badPhoto', 'Ảnh thiếu kích thước');

  const aspect = options.aspect ?? '9:16';
  const { width, height } = OUTPUT_SIZE[aspect];
  const canvasAspect = aspectValue(aspect);
  const seed = options.seed ?? seedFrom(photos.map((p) => p.uri).join('|') + aspect);
  const rng = makeRng(seed);
  const ordered = orderPhotos(photos, options.order, seed);
  const music = options.music;
  const mood: TransitionMood = options.mood ?? (music && (music.bpm ?? 0) >= 110 ? 'energetic' : 'calm');
  const timing: TimingOption =
    options.timing ??
    (music && (music.beatsMs?.length || music.bpm)
      ? { mode: 'beats', beatsMs: music.beatsMs, bpm: music.bpm, targetMs: mood === 'energetic' ? 1200 : 2400 }
      : { mode: 'perPhoto', perPhotoMs: 2500 });
  const plan = planTiming(ordered.length, timing);
  // Cắt bớt ảnh nếu tổng vượt giới hạn.
  let total = 0;
  let count = 0;
  while (count < ordered.length && total + plan.durations[count] <= MAX_TOTAL_MS) total += plan.durations[count++];

  const motionStyle = options.motion ?? 'auto';
  const subtle = motionStyle === 'subtle';
  const cuts = chooseTransitions(Math.max(0, count - 1), options.transitions ?? 'auto', mood, rng);

  const main: ImageClip[] = [];
  const starts: number[] = [];
  let t = 0;
  let prevMotion: MotionKind | undefined;
  for (let i = 0; i < count; i++) {
    const p = ordered[i];
    const d = plan.durations[i];
    const crop = smartCrop(p.width, p.height, aspect, options.fit ?? 'smart', p.focus);
    const kind: MotionKind =
      motionStyle === 'auto' || motionStyle === 'subtle'
        ? chooseMotion(crop.rect, crop.letterboxed, prevMotion, rng)
        : motionStyle;
    prevMotion = kind;
    const clip: ImageClip = {
      id: `p${i}`,
      type: 'image',
      uri: p.uri,
      durationMs: d,
      decodeMaxPx: decodeMaxPx(p.width, p.height, crop.rect, width, height, kind === 'none' ? 1 : MAX_ZOOM),
      fit: 'cover',
    };
    const kf = toEngineKeyframes(buildMotion(crop.rect, kind, d, subtle), d, p.width / p.height, canvasAspect);
    if (kf.length > 1) clip.motion = { keyframes: kf };
    else if (kf.length === 1) {
      // Ảnh đứng yên: chỉ cần khung cắt cố định.
      const { scale, x, y } = kf[0];
      clip.transform = { scale, x, y };
    }
    if (crop.letterboxed) clip.background = { type: 'blur' };
    // Chuyển cảnh nằm ở cuối clip trước, nối sang clip này.
    const cut = i > 0 ? cuts[i - 1] : null;
    if (cut) main[i - 1].transitionOut = { type: cut, durationMs: transitionDuration(mood, plan.durations[i - 1], d) };
    main.push(clip);
    starts.push(t);
    t += d;
  }

  const overlays: TextOverlay[] = [];
  const style: TextStyle = options.textStyle ?? (mood === 'energetic' ? BOLD_TEXT : CLASSIC_TEXT);
  const pos = options.textPosition ?? 'bottom';
  const addText = (
    id: string,
    s: string | undefined,
    start: number,
    dur: number,
    where: keyof typeof TEXT_POSITIONS,
  ) => {
    const v = s?.trim();
    if (!v || dur <= 0) return;
    overlays.push({
      id,
      type: 'text',
      text: v.slice(0, 120),
      startMs: start,
      endMs: start + dur,
      position: { ...TEXT_POSITIONS[where] },
      style,
      animationIn: { type: mood === 'energetic' ? 'pop' : 'slide-up' },
      animationOut: { type: 'fade' },
    });
  };
  addText('title', options.title, 0, Math.min(main[0].durationMs, 3000), 'center');
  if (options.showCaptions) {
    for (let i = 0; i < main.length; i++) {
      // Ảnh đầu đã có tiêu đề thì không chồng chú thích.
      if (i === 0 && options.title?.trim()) continue;
      addText(`c${i}`, ordered[i].caption, starts[i], main[i].durationMs, pos);
    }
  }
  const lastIdx = main.length - 1;
  addText('ending', options.ending, starts[lastIdx], main[lastIdx].durationMs, 'center');

  const audio: AudioClip[] = [];
  if (music?.uri && music.durationMs > 0) {
    const trimInMs = plan.musicStartMs < music.durationMs ? plan.musicStartMs : 0;
    audio.push({
      id: 'music',
      uri: music.uri,
      kind: 'music',
      startMs: 0,
      trimInMs,
      trimOutMs: music.durationMs,
      durationMs: total,
      volume: music.volume ?? 1,
      fadeInMs: trimInMs > 0 ? 300 : 0,
      fadeOutMs: Math.min(1500, Math.round(total / 4)),
      loop: music.durationMs - trimInMs < total,
    });
  }

  const project: Project = {
    schemaVersion: ENGINE_SCHEMA_VERSION,
    id: options.id ?? `photo-${seed.toString(36)}`,
    name: options.name ?? (options.title?.trim() || 'Video từ ảnh'),
    canvas: { aspect, background: { type: 'color', color: '#000000' } },
    fps: 30,
    main,
    overlays,
    audio,
    meta: { source: 'photo-to-video', seed, photos: count, skipped: ordered.length - count },
  };
  if (options.filter) project.filter = options.filter;
  return project;
}

/** Kiểu chữ mặc định (font hệ thống); template của phần C ghi đè bằng font riêng. */
const CLASSIC_TEXT: TextStyle = {
  size: 0.055,
  color: '#FFFFFF',
  shadow: { color: '#99000000', blur: 0.25, dy: 0.05 },
};
const BOLD_TEXT: TextStyle = {
  size: 0.07,
  color: '#FFFFFF',
  bold: true,
  stroke: { color: '#000000', width: 0.08 },
};
