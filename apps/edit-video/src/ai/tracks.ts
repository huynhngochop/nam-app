/**
 * Rãnh phân tích trước của đợt 3 (hàm thuần, có kiểm thử ở tests/edit-video-round3-vision.test.ts):
 *
 * - `.evmask`: mặt nạ người từng khung. Định dạng ở `MaskTrack` (src/engine/types.ts): 16 byte đầu
 *   ("EVMK", u16 phiên bản, u16 W, u16 H, u16 N, f32 fps), rồi N khung (u32 ms nguồn, u32 độ dài, zlib W×H byte).
 *   Native (VideoAnalyzer.kt) ghi; ở đây có bản đọc/ghi tương ứng để kiểm tra và cho công cụ trong JS.
 * - `.evface`: mốc khuôn mặt (JSON). Định dạng ở `FaceTrack`. Toạ độ chuẩn hoá 0..1 theo khung nguồn đã xoay; bán kính
 *   mắt `r` chuẩn hoá theo BỀ RỘNG khung. `le` là mắt trái của người (thường nằm bên phải ảnh), như ML Kit.
 */
import type { DetectedFace, FaceDetection } from './types';

export const EVMASK_MAGIC = 'EVMK';
export const EVMASK_VERSION = 1;
export const EVMASK_HEADER_BYTES = 16;
/** Cạnh dài tối đa của mặt nạ. */
export const MASK_LONG_SIDE = 256;
/** Số mẫu mỗi giây khi phân tích. */
export const ANALYSIS_FPS = 10;
/** Tối đa số mẫu một lần phân tích (đoạn dài hơn 5 phút thì thưa hơn). */
export const ANALYSIS_MAX_SAMPLES = 3000;

export interface EvmaskHeader {
  version: number;
  width: number;
  height: number;
  frames: number;
  fps: number;
}

export interface EvmaskFrameRef {
  /** Thời điểm nguồn, ms. */
  timeMs: number;
  /** Vị trí dữ liệu zlib trong file. */
  offset: number;
  length: number;
}

/** Cỡ mặt nạ cho khung nguồn w×h: giữ tỉ lệ, cạnh dài 256 (giống native). */
export function maskSize(w: number, h: number): { width: number; height: number } {
  if (!(w > 0 && h > 0)) return { width: MASK_LONG_SIDE, height: MASK_LONG_SIDE };
  if (w >= h) return { width: MASK_LONG_SIDE, height: Math.max(1, Math.round((MASK_LONG_SIDE * h) / w)) };
  return { width: Math.max(1, Math.round((MASK_LONG_SIDE * w) / h)), height: MASK_LONG_SIDE };
}

/** Số mẫu/giây cho đoạn dài spanMs (giống native). */
export function analysisFps(spanMs: number): number {
  const s = spanMs / 1000;
  return s > ANALYSIS_MAX_SAMPLES / ANALYSIS_FPS ? ANALYSIS_MAX_SAMPLES / s : ANALYSIS_FPS;
}

export function writeEvmaskHeader(h: EvmaskHeader): Uint8Array {
  const out = new Uint8Array(EVMASK_HEADER_BYTES);
  const dv = new DataView(out.buffer);
  for (let i = 0; i < 4; i++) out[i] = EVMASK_MAGIC.charCodeAt(i);
  dv.setUint16(4, h.version, true);
  dv.setUint16(6, h.width, true);
  dv.setUint16(8, h.height, true);
  dv.setUint16(10, h.frames, true);
  dv.setFloat32(12, h.fps, true);
  return out;
}

export function readEvmaskHeader(bytes: Uint8Array): EvmaskHeader | null {
  if (bytes.length < EVMASK_HEADER_BYTES) return null;
  for (let i = 0; i < 4; i++) if (bytes[i] !== EVMASK_MAGIC.charCodeAt(i)) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const h: EvmaskHeader = {
    version: dv.getUint16(4, true),
    width: dv.getUint16(6, true),
    height: dv.getUint16(8, true),
    frames: dv.getUint16(10, true),
    fps: dv.getFloat32(12, true),
  };
  if (h.version !== EVMASK_VERSION || !h.width || !h.height) return null;
  if (Math.max(h.width, h.height) > MASK_LONG_SIDE) return null;
  return h;
}

/** Mục lục khung (không giải nén). null khi file hỏng hoặc thiếu khung so với đầu file. */
export function indexEvmask(bytes: Uint8Array): { header: EvmaskHeader; frames: EvmaskFrameRef[] } | null {
  const header = readEvmaskHeader(bytes);
  if (!header) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const frames: EvmaskFrameRef[] = [];
  let p = EVMASK_HEADER_BYTES;
  for (let i = 0; i < header.frames; i++) {
    if (p + 8 > bytes.length) return null;
    const timeMs = dv.getUint32(p, true);
    const length = dv.getUint32(p + 4, true);
    p += 8;
    if (p + length > bytes.length) return null;
    frames.push({ timeMs, offset: p, length });
    p += length;
  }
  return { header, frames };
}

/**
 * Ghi cả file .evmask. `deflate` nén zlib (ví dụ zlib.deflateSync của Node, hay pako). Mỗi khung phải có đúng W×H byte.
 */
export function encodeEvmask(
  size: { width: number; height: number; fps: number },
  frames: { timeMs: number; data: Uint8Array }[],
  deflate: (raw: Uint8Array) => Uint8Array,
): Uint8Array {
  const n = size.width * size.height;
  const parts: Uint8Array[] = [writeEvmaskHeader({ version: EVMASK_VERSION, frames: frames.length, ...size })];
  for (const f of frames) {
    if (f.data.length !== n) throw new Error(`Khung ${f.timeMs} ms có ${f.data.length} byte, cần ${n}`);
    const z = deflate(f.data);
    const head = new Uint8Array(8);
    const dv = new DataView(head.buffer);
    dv.setUint32(0, Math.max(0, Math.round(f.timeMs)) >>> 0, true);
    dv.setUint32(4, z.length, true);
    parts.push(head, z);
  }
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** Khung dùng ở thời điểm nguồn t: khung gần nhất có thời điểm ≤ t (trước khung đầu thì lấy khung đầu). -1 khi rỗng. */
export function maskFrameAt(frames: readonly { timeMs: number }[], t: number): number {
  if (!frames.length) return -1;
  let lo = 0;
  let hi = frames.length - 1;
  if (t <= frames[0].timeMs) return 0;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (frames[mid].timeMs <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

// ---------------------------------------------------------------------------------------------
// .evface

export const FACE_TRACK_VERSION = 1;
export const FACE_OVAL_POINTS = 36;
export const FACE_MAX = 3;

export type XY = [number, number];

export interface FaceTrackFace {
  box: [number, number, number, number];
  oval: XY[];
  /** Mắt trái của người: [x, y, r], r theo bề rộng khung. */
  le: [number, number, number];
  re: [number, number, number];
  nose: XY;
  mouth: XY;
}

export interface FaceTrackSample {
  /** Thời điểm nguồn, ms. */
  t: number;
  faces: FaceTrackFace[];
}

export interface FaceTrackData {
  v: 1;
  /** Cỡ khung nguồn (đã xoay), điểm ảnh. */
  w: number;
  h: number;
  samples: FaceTrackSample[];
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const r4 = (v: number) => Math.round(v * 10000) / 10000;

function nums(v: unknown, n: number): number[] | null {
  if (!Array.isArray(v) || v.length < n) return null;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = num(v[i]);
    if (x === null) return null;
    out.push(x);
  }
  return out;
}

/** Chuẩn hoá một điểm về 0..1 (cho phép tràn nhẹ ra ngoài khung như mép cằm). */
const pt = (x: number, y: number): XY => [r4(clamp(x, -0.5, 1.5)), r4(clamp(y, -0.5, 1.5))];

function parseFace(v: unknown): FaceTrackFace | null {
  const f = v as Record<string, unknown>;
  if (!f || typeof f !== 'object') return null;
  const box = nums(f.box, 4);
  const le = nums(f.le, 3);
  const re = nums(f.re, 3);
  const nose = nums(f.nose, 2);
  const mouth = nums(f.mouth, 2);
  if (!box || !le || !re || !nose || !mouth || !Array.isArray(f.oval)) return null;
  if (f.oval.length !== FACE_OVAL_POINTS) return null;
  const oval: XY[] = [];
  for (const p of f.oval) {
    const xy = nums(p, 2);
    if (!xy) return null;
    oval.push(pt(xy[0], xy[1]));
  }
  if (!(box[2] > 0 && box[3] > 0)) return null;
  return {
    box: [r4(clamp(box[0], 0, 1)), r4(clamp(box[1], 0, 1)), r4(clamp(box[2], 0, 1)), r4(clamp(box[3], 0, 1))],
    oval,
    le: [...pt(le[0], le[1]), r4(clamp(le[2], 0, 0.5))],
    re: [...pt(re[0], re[1]), r4(clamp(re[2], 0, 0.5))],
    nose: pt(nose[0], nose[1]),
    mouth: pt(mouth[0], mouth[1]),
  };
}

/**
 * Đọc và làm sạch dữ liệu .evface (chuỗi JSON hoặc object): bỏ mặt hỏng, tối đa 3 mặt mỗi mẫu, xếp mẫu theo thời gian.
 * null khi không phải rãnh mặt hợp lệ.
 */
export function parseFaceTrack(input: string | unknown): FaceTrackData | null {
  let o: unknown = input;
  if (typeof input === 'string') {
    try {
      o = JSON.parse(input);
    } catch {
      return null;
    }
  }
  const d = o as Record<string, unknown>;
  if (!d || typeof d !== 'object' || d.v !== FACE_TRACK_VERSION || !Array.isArray(d.samples)) return null;
  const w = num(d.w);
  const h = num(d.h);
  if (!w || !h || w <= 0 || h <= 0) return null;
  const samples: FaceTrackSample[] = [];
  for (const s of d.samples as unknown[]) {
    const t = num((s as Record<string, unknown>)?.t);
    const faces = (s as Record<string, unknown>)?.faces;
    if (t === null || t < 0 || !Array.isArray(faces)) continue;
    const ok = faces
      .map(parseFace)
      .filter((f): f is FaceTrackFace => !!f)
      .slice(0, FACE_MAX);
    samples.push({ t: Math.round(t), faces: ok });
  }
  samples.sort((a, b) => a.t - b.t);
  return { v: 1, w: Math.round(w), h: Math.round(h), samples };
}

export function serializeFaceTrack(d: FaceTrackData): string {
  return JSON.stringify(d);
}

function centroid(a: number[] | undefined): XY | null {
  if (!a || a.length < 2) return null;
  let x = 0;
  let y = 0;
  const n = Math.floor(a.length / 2);
  for (let i = 0; i < n; i++) {
    x += a[i * 2];
    y += a[i * 2 + 1];
  }
  return [x / n, y / n];
}

/**
 * Mặt từ tìm mặt trên ảnh (DetectedFace, điểm ảnh) sang dạng .evface chuẩn hoá. Thiếu đường viền thì ước theo khung
 * mặt (elip 36 điểm bắt đầu ở đỉnh, theo chiều kim đồng hồ, như ML Kit).
 */
export function normalizeDetectedFace(face: DetectedFace, w: number, h: number): FaceTrackFace {
  const [bx, by, bw, bh] = face.box;
  const box: [number, number, number, number] = [
    r4(clamp(bx / w, 0, 1)),
    r4(clamp(by / h, 0, 1)),
    r4(clamp(bw / w, 0, 1)),
    r4(clamp(bh / h, 0, 1)),
  ];
  const c = face.contours;
  const ovalSrc = c.face;
  const oval: XY[] = [];
  if (ovalSrc && ovalSrc.length >= FACE_OVAL_POINTS * 2) {
    for (let i = 0; i < FACE_OVAL_POINTS; i++) oval.push(pt(ovalSrc[i * 2] / w, ovalSrc[i * 2 + 1] / h));
  } else {
    for (let i = 0; i < FACE_OVAL_POINTS; i++) {
      const a = -Math.PI / 2 + (2 * Math.PI * i) / FACE_OVAL_POINTS;
      oval.push(pt((bx + bw * (0.5 + 0.5 * Math.cos(a))) / w, (by + bh * (0.52 + 0.52 * Math.sin(a))) / h));
    }
  }
  const eye = (pts: number[] | undefined, fx: number): [number, number, number] => {
    const m = centroid(pts);
    if (m && pts) {
      let r = 0;
      for (let i = 0; i + 1 < pts.length; i += 2) r = Math.max(r, Math.hypot(pts[i] - m[0], pts[i + 1] - m[1]));
      return [...pt(m[0] / w, m[1] / h), r4(r / w)];
    }
    return [...pt((bx + bw * fx) / w, (by + bh * 0.4) / h), r4((bw * 0.09) / w)];
  };
  const noseB = c.noseBottom;
  const nose: XY =
    noseB && noseB.length >= 2
      ? pt(noseB[Math.floor(noseB.length / 4) * 2] / w, noseB[Math.floor(noseB.length / 4) * 2 + 1] / h)
      : pt((bx + bw * 0.5) / w, (by + bh * 0.6) / h);
  const lipA = centroid(c.upperLipBottom);
  const lipB = centroid(c.lowerLipTop);
  const mouth: XY =
    lipA && lipB
      ? pt((lipA[0] + lipB[0]) / 2 / w, (lipA[1] + lipB[1]) / 2 / h)
      : pt((bx + bw * 0.5) / w, (by + bh * 0.8) / h);
  return { box, oval, le: eye(c.leftEye, 0.68), re: eye(c.rightEye, 0.32), nose, mouth };
}

/** Rãnh mặt cho ảnh tĩnh (một mẫu ở 0 ms) từ kết quả detectFaces: tối đa 3 mặt lớn nhất. */
export function stillFaceTrack(det: FaceDetection): FaceTrackData {
  const faces = [...det.faces]
    .sort((a, b) => b.box[2] * b.box[3] - a.box[2] * a.box[3])
    .slice(0, FACE_MAX)
    .map((f) => normalizeDetectedFace(f, det.width, det.height));
  return { v: 1, w: det.width, h: det.height, samples: [{ t: 0, faces }] };
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const lerpXY = (a: XY, b: XY, k: number): XY => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];

function lerpFace(a: FaceTrackFace, b: FaceTrackFace, k: number): FaceTrackFace {
  return {
    box: [
      lerp(a.box[0], b.box[0], k),
      lerp(a.box[1], b.box[1], k),
      lerp(a.box[2], b.box[2], k),
      lerp(a.box[3], b.box[3], k),
    ],
    oval: a.oval.map((p, i) => lerpXY(p, b.oval[i] ?? p, k)),
    le: [lerp(a.le[0], b.le[0], k), lerp(a.le[1], b.le[1], k), lerp(a.le[2], b.le[2], k)],
    re: [lerp(a.re[0], b.re[0], k), lerp(a.re[1], b.re[1], k), lerp(a.re[2], b.re[2], k)],
    nose: lerpXY(a.nose, b.nose, k),
    mouth: lerpXY(a.mouth, b.mouth, k),
  };
}

/**
 * Mặt ở thời điểm nguồn t: nội suy tuyến tính giữa hai mẫu kề nhau, ghép mặt theo thứ tự (native giữ thứ tự ổn định).
 * Mẫu cách nhau quá [maxGapMs] (mặt mất rồi hiện lại) thì không nội suy, lấy mẫu gần hơn.
 */
export function faceTrackAt(track: FaceTrackData, t: number, maxGapMs = 400): FaceTrackFace[] {
  const s = track.samples;
  if (!s.length) return [];
  if (t <= s[0].t) return s[0].faces;
  const last = s[s.length - 1];
  if (t >= last.t) return last.faces;
  const i = maskFrameAt(
    s.map((x) => ({ timeMs: x.t })),
    t,
  );
  const a = s[i];
  const b = s[i + 1];
  const span = b.t - a.t;
  const k = span > 0 ? (t - a.t) / span : 0;
  if (span > maxGapMs) return k < 0.5 ? a.faces : b.faces;
  const n = Math.min(a.faces.length, b.faces.length);
  const out: FaceTrackFace[] = [];
  for (let j = 0; j < n; j++) out.push(lerpFace(a.faces[j], b.faces[j], k));
  // Mặt chỉ có ở một mẫu: lấy từ mẫu gần hơn.
  const more = k < 0.5 ? a.faces : b.faces;
  for (let j = n; j < more.length; j++) out.push(more[j]);
  return out;
}
