// Dựng dự án video từ danh sách ảnh. Hàm thuần: không gọi React Native, không đọc file, không dùng mạng.
// Màn hình chọn ảnh gọi nó ngay; bộ tự sinh theo lịch (giai đoạn 3) gọi y hệt khi app chạy nền.
import type { AspectRatio, AudioClip, ImageClip, Project, TextClip, TextPosition } from './engineTypes';
import { decodeMaxPx, OUTPUT_SIZE, smartCrop, type FitMode, type FocusPoint } from './geometry';
import { buildMotion, chooseMotion, MAX_ZOOM, type MotionKind, type MotionStyle } from './motion';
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
  /** Nhạc đóng trong app (assetId) hoặc file người dùng chọn (uri). */
  assetId?: string;
  uri?: string;
  durationMs: number;
  beatsMs?: number[];
  bpm?: number;
  volume?: number;
}

/** Tuỳ chọn chỉ gồm dữ liệu thuần (JSON được), để lưu thành "công thức" cho lịch tự sinh. */
export interface PhotoVideoOptions {
  aspect?: AspectRatio;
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
  textStyle?: string;
  textPosition?: TextPosition;
  filter?: { id: string; intensity: number };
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

  const video: ImageClip[] = [];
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
      kind: 'image',
      src: {
        uri: p.uri,
        width: p.width,
        height: p.height,
        decodeMaxPx: decodeMaxPx(p.width, p.height, crop.rect, width, height, kind === 'none' ? 1 : MAX_ZOOM),
      },
      startMs: t,
      durationMs: d,
      background: crop.letterboxed ? 'blur' : 'none',
      transform: buildMotion(crop.rect, kind, d, subtle),
    };
    const cut = i > 0 ? cuts[i - 1] : null;
    if (cut) clip.transitionIn = { type: cut, durationMs: transitionDuration(mood, plan.durations[i - 1], d) };
    if (options.filter) clip.filter = options.filter;
    video.push(clip);
    t += d;
  }

  const text: TextClip[] = [];
  const style = options.textStyle ?? (mood === 'energetic' ? 'bold' : 'classic');
  const pos = options.textPosition ?? 'bottom';
  const addText = (id: string, s: string | undefined, start: number, dur: number, position: TextPosition) => {
    const v = s?.trim();
    if (!v || dur <= 0) return;
    text.push({
      id,
      kind: 'text',
      text: v.slice(0, 120),
      startMs: start,
      durationMs: dur,
      stylePreset: style,
      position,
      animIn: 'fadeUp',
      animOut: 'fade',
    });
  };
  addText('title', options.title, 0, Math.min(video[0].durationMs, 3000), 'center');
  if (options.showCaptions) {
    for (let i = 0; i < video.length; i++) {
      // Ảnh đầu đã có tiêu đề thì không chồng chú thích.
      if (i === 0 && options.title?.trim()) continue;
      addText(`c${i}`, ordered[i].caption, video[i].startMs, video[i].durationMs, pos);
    }
  }
  const last = video[video.length - 1];
  addText('ending', options.ending, last.startMs, last.durationMs, 'center');

  const audio: AudioClip[] = [];
  if (music && (music.assetId || music.uri) && music.durationMs > 0) {
    const fade = Math.min(1500, Math.round(total / 4));
    audio.push({
      id: 'music',
      kind: 'audio',
      src: music.assetId ? { assetId: music.assetId } : { uri: music.uri },
      startMs: 0,
      durationMs: total,
      sourceStartMs: plan.musicStartMs < music.durationMs ? plan.musicStartMs : 0,
      volume: music.volume ?? 1,
      fadeInMs: plan.musicStartMs > 0 ? 300 : 0,
      fadeOutMs: fade,
      loop: music.durationMs - plan.musicStartMs < total,
    });
  }

  return {
    version: 1,
    id: options.id ?? `photo-${seed.toString(36)}`,
    name: options.name ?? options.title?.trim() ?? 'Video từ ảnh',
    aspect,
    width,
    height,
    fps: 30,
    durationMs: total,
    video,
    text,
    audio,
    meta: { source: 'photo-to-video', seed, photos: count, skipped: ordered.length - count },
  };
}
