/**
 * Phép tính cho thay mặt và hoá thân, viết bằng TS thuần để kiểm thử được (native chỉ lo phần điểm ảnh):
 * - chọn điểm mốc tương ứng trên hai khuôn mặt (đường viền ML Kit),
 * - lưới tam giác Delaunay dựng trên điểm mốc (dùng chung chỉ số cho cả hai mặt → biến dạng từng mảnh tam giác),
 * - ma trận đặt mặt đã cắt vào ô mặt của khung hoá thân.
 */
import type { ContourName, CutFaceResult, DetectedFace, FaceDetection, FaceSlot } from './types';

export type XY = [number, number];

/**
 * Các đường viền dùng để thay mặt, theo thứ tự cố định. `step` = lấy 1 điểm mỗi `step` điểm (mắt có 16 điểm, lấy 8 là đủ).
 * Bỏ môi trong (miệng há hay ngậm khác nhau giữa hai ảnh) và lông mày dưới (quá sát lông mày trên).
 */
export const SWAP_CONTOURS: readonly { name: ContourName; step: number }[] = [
  { name: 'face', step: 1 },
  { name: 'leftEyebrowTop', step: 1 },
  { name: 'rightEyebrowTop', step: 1 },
  { name: 'leftEye', step: 2 },
  { name: 'rightEye', step: 2 },
  { name: 'noseBridge', step: 1 },
  { name: 'noseBottom', step: 1 },
  { name: 'upperLipTop', step: 1 },
  { name: 'lowerLipBottom', step: 1 },
];

/** ML Kit trả 36 điểm viền mặt. */
export const FACE_OVAL_POINTS = 36;

function toXY(flat: number[] | undefined, step: number): XY[] {
  const out: XY[] = [];
  if (!flat) return out;
  for (let i = 0; i + 1 < flat.length; i += 2 * step) out.push([flat[i], flat[i + 1]]);
  return out;
}

/** Điểm mốc khớp nhau của hai mặt. Đường viền nào thiếu hoặc lệch số điểm ở một bên thì bỏ ở cả hai bên. */
export function matchLandmarks(a: DetectedFace, b: DetectedFace): { a: XY[]; b: XY[]; oval: number } | null {
  const pa: XY[] = [];
  const pb: XY[] = [];
  let oval = 0;
  for (const { name, step } of SWAP_CONTOURS) {
    const ca = toXY(a.contours[name], step);
    const cb = toXY(b.contours[name], step);
    if (ca.length === 0 || ca.length !== cb.length) {
      if (name === 'face') return null;
      continue;
    }
    if (name === 'face') oval = ca.length;
    pa.push(...ca);
    pb.push(...cb);
  }
  return oval >= 12 ? { a: pa, b: pb, oval } : null;
}

/** Mặt lớn nhất, hoặc mặt thứ `index` (đếm từ trái sang). */
export function pickFace(det: FaceDetection, index?: number): DetectedFace | null {
  if (!det.faces.length) return null;
  if (index !== undefined && index >= 0 && index < det.faces.length) return det.faces[index];
  return det.faces.reduce((best, f) => (f.box[2] * f.box[3] > best.box[2] * best.box[3] ? f : best));
}

/** Phép đồng dạng (xoay, co giãn, dời) bình phương nhỏ nhất đưa `src` gần `dst` nhất (Procrustes). */
export function similarity(src: XY[], dst: XY[]): { a: number; b: number; tx: number; ty: number } {
  const m = Math.min(src.length, dst.length);
  let sx = 0;
  let sy = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < m; i++) {
    sx += src[i][0];
    sy += src[i][1];
    dx += dst[i][0];
    dy += dst[i][1];
  }
  sx /= m;
  sy /= m;
  dx /= m;
  dy /= m;
  let num1 = 0;
  let num2 = 0;
  let den = 0;
  for (let i = 0; i < m; i++) {
    const x = src[i][0] - sx;
    const y = src[i][1] - sy;
    const u = dst[i][0] - dx;
    const v = dst[i][1] - dy;
    num1 += x * u + y * v;
    num2 += x * v - y * u;
    den += x * x + y * y;
  }
  const a = den > 0 ? num1 / den : 1;
  const b = den > 0 ? num2 / den : 0;
  // x' = a x − b y + tx ; y' = b x + a y + ty
  return { a, b, tx: dx - (a * sx - b * sy), ty: dy - (b * sx + a * sy) };
}

export function applySimilarity(t: { a: number; b: number; tx: number; ty: number }, p: XY): XY {
  return [t.a * p[0] - t.b * p[1] + t.tx, t.b * p[0] + t.a * p[1] + t.ty];
}

/**
 * Lưới tam giác Delaunay (Bowyer–Watson). Trả về bộ ba chỉ số, mỗi tam giác xếp ngược chiều kim đồng hồ theo trục
 * y hướng xuống. Với khoảng 90 điểm mốc thì tốn chưa tới 1 ms.
 */
export function delaunay(input: XY[]): [number, number, number][] {
  const pts = dedupe(input);
  const n = pts.length;
  if (n < 3) return [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  // Tính trên toạ độ đã chuẩn hoá (cỡ ~1) với tam giác bao rất lớn: tam giác bao nhỏ hay làm sót vài tam giác mỏng ở
  // mép bao lồi (đúng chỗ viền mặt), còn toạ độ gốc lớn mà tam giác bao lớn thì mất độ chính xác.
  const d = Math.max(maxX - minX, maxY - minY, 1e-9);
  const mx = (minX + maxX) / 2;
  const my = (minY + maxY) / 2;
  const S = 1e4;
  const all: XY[] = pts
    .map(([x, y]): XY => [(x - mx) / d, (y - my) / d])
    .concat([
      [-S, -S],
      [0, S],
      [S, -S],
    ]);
  type Tri = { i: number; j: number; k: number; cx: number; cy: number; r2: number };
  const make = (i: number, j: number, k: number): Tri => {
    const [ax, ay] = all[i];
    const [bx, by] = all[j];
    const [cx, cy] = all[k];
    const dd = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
    if (Math.abs(dd) < 1e-12) return { i, j, k, cx: 0, cy: 0, r2: Infinity };
    const a2 = ax * ax + ay * ay;
    const b2 = bx * bx + by * by;
    const c2 = cx * cx + cy * cy;
    const ux = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / dd;
    const uy = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / dd;
    return { i, j, k, cx: ux, cy: uy, r2: (ax - ux) ** 2 + (ay - uy) ** 2 };
  };
  let tris: Tri[] = [make(n, n + 1, n + 2)];
  for (let p = 0; p < n; p++) {
    const [px, py] = all[p];
    const bad: Tri[] = [];
    const keep: Tri[] = [];
    for (const t of tris) {
      if ((px - t.cx) ** 2 + (py - t.cy) ** 2 < t.r2 - 1e-9) bad.push(t);
      else keep.push(t);
    }
    const edges = new Map<string, [number, number, number]>();
    for (const t of bad) {
      for (const [u, v] of [
        [t.i, t.j],
        [t.j, t.k],
        [t.k, t.i],
      ]) {
        const key = u < v ? `${u},${v}` : `${v},${u}`;
        const e = edges.get(key);
        if (e) e[2]++;
        else edges.set(key, [u, v, 1]);
      }
    }
    tris = keep;
    for (const [u, v, count] of edges.values()) if (count === 1) tris.push(make(u, v, p));
  }
  const out: [number, number, number][] = [];
  for (const t of tris) {
    if (t.i >= n || t.j >= n || t.k >= n) continue;
    const area = cross(pts[t.i], pts[t.j], pts[t.k]);
    if (Math.abs(area) < 1e-9) continue;
    out.push(area > 0 ? [t.i, t.j, t.k] : [t.i, t.k, t.j]);
  }
  return out;
}

/** Hai lần diện tích có dấu của tam giác abc. Mọi tam giác của delaunay() cho giá trị dương. */
export function cross(a: XY, b: XY, c: XY): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

/** Điểm trùng nhau làm hỏng Delaunay: xê dịch nhẹ điểm sau (giữ nguyên số điểm và thứ tự). */
function dedupe(pts: XY[]): XY[] {
  const out: XY[] = [];
  const seen = new Set<string>();
  for (const [x0, y0] of pts) {
    let x = x0;
    let y = y0;
    let key = `${Math.round(x * 2)},${Math.round(y * 2)}`;
    let guard = 0;
    while (seen.has(key) && guard++ < 20) {
      x += 0.7;
      y += 0.3;
      key = `${Math.round(x * 2)},${Math.round(y * 2)}`;
    }
    seen.add(key);
    out.push([x, y]);
  }
  return out;
}

export interface SwapMesh {
  /** Điểm trên ảnh mặt nguồn, mảng phẳng x,y. */
  src: number[];
  /** Điểm tương ứng trên ảnh đích. */
  dst: number[];
  /** Bộ ba chỉ số tam giác, mảng phẳng. */
  triangles: number[];
  /** Số điểm viền mặt ở đầu mảng (để dựng mặt nạ trên ảnh đích). */
  oval: number;
  srcSize: [number, number];
  dstSize: [number, number];
}

/**
 * Lưới thay mặt: dựng Delaunay trên trung bình của điểm đích và điểm nguồn đã đưa về khung đích (đỡ lật tam giác khi
 * hai mặt khác góc), dùng chung chỉ số cho hai ảnh. Bỏ tam giác suy biến ở bất kỳ bên nào.
 */
export function buildSwapMesh(
  source: { det: FaceDetection; face: DetectedFace },
  target: { det: FaceDetection; face: DetectedFace },
): SwapMesh | null {
  const m = matchLandmarks(source.face, target.face);
  if (!m) return null;
  const t = similarity(m.a, m.b);
  const avg: XY[] = m.b.map((p, i) => {
    const q = applySimilarity(t, m.a[i]);
    return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  });
  const tris = delaunay(avg).filter(
    ([i, j, k]) => Math.abs(cross(m.a[i], m.a[j], m.a[k])) > 0.5 && Math.abs(cross(m.b[i], m.b[j], m.b[k])) > 0.5,
  );
  if (tris.length < 10) return null;
  return {
    src: m.a.flat(),
    dst: m.b.flat(),
    triangles: tris.flat(),
    oval: m.oval,
    srcSize: [source.det.width, source.det.height],
    dstSize: [target.det.width, target.det.height],
  };
}

/**
 * Ma trận affine [a, b, c, d, e, f] (x' = a·x + b·y + c, y' = d·x + e·y + f) đặt ảnh mặt đã cắt vào ô mặt:
 * tâm viền mặt về tâm ô, co giãn cho diện tích viền mặt bằng ô, xoay cho mặt thẳng rồi theo góc của ô.
 */
export function faceSlotMatrix(cut: Pick<CutFaceResult, 'oval' | 'roll'>, slot: FaceSlot): number[] {
  const ow = Math.max(1, cut.oval.w);
  const oh = Math.max(1, cut.oval.h);
  const s = Math.sqrt((slot.w / ow) * (slot.h / oh));
  // ML Kit: roll dương = mặt nghiêng ngược chiều kim đồng hồ; xoay thuận lại để thẳng (giới hạn để mặt nghiêng mạnh
  // không bị lật).
  const deg = Math.max(-25, Math.min(25, cut.roll)) + slot.rotation;
  const r = (deg * Math.PI) / 180;
  const cos = Math.cos(r) * s;
  const sin = Math.sin(r) * s;
  const cx = cut.oval.x + ow / 2;
  const cy = cut.oval.y + oh / 2;
  return [cos, -sin, slot.cx - (cos * cx - sin * cy), sin, cos, slot.cy - (sin * cx + cos * cy)];
}

export function applyMatrix(m: number[], p: XY): XY {
  return [m[0] * p[0] + m[1] * p[1] + m[2], m[3] * p[0] + m[4] * p[1] + m[5]];
}
