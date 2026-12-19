/**
 * Khớp ảnh tóc thật lên khuôn mặt bằng lưới uốn (thin-plate spline), thay cho phép phóng to và xoay đều.
 *
 * Ảnh tóc là ảnh mặt trước dựng từ mẫu 3D trên đầu mẫu; viền mặt và hai mắt của đầu mẫu được đo bằng chính máy dò
 * mặt (FRONT_META, hoặc ML Kit trên máy qua src/template.ts), cùng quy ước với ảnh người dùng: đỉnh viền mặt ở giữa
 * trán, không phải chân tóc. Ta lấy 16 điểm trên viền mặt theo góc, cộng hai vòng điểm ngoài và hai mắt, ở cả mặt mẫu
 * lẫn mặt người dùng, rồi uốn ảnh tóc sao cho các điểm đó trùng nhau. Nhờ vậy tóc ôm đúng trán, thái dương, góc hàm
 * của từng người, kể cả mặt dài, mặt tròn hay đầu nghiêng.
 */
import type { Pt } from './face';
import type { Adjust } from './transform';

export const N_OVAL = 16;
export const RINGS = [1.7, 2.6] as const;
/** Số ô lưới mỗi chiều khi vẽ (Canvas.drawBitmapMesh). 24×24 đủ mượt, tính nhanh. */
export const MESH = 24;

export type HairMeta = {
  /** Cỡ ảnh hair.webp. */
  w: number;
  h: number;
  /** Viền mặt của người trong ảnh mẫu, tọa độ trên hair.webp. */
  oval: [number, number][];
  /** Tâm hai mắt (thứ tự bất kỳ). */
  eyes: [number, number][];
  /** Màu da trung bình của người mẫu, để cân ánh sáng. */
  skin: [number, number, number];
  /** Độ sáng trung bình phần tóc 0..1, để đổi màu. */
  hairLum: number;
};

export type Mesh = { cols: number; rows: number; verts: number[] };

type Frame = { c: Pt; ang: number };

function frameOf(oval: Pt[], eyes: [Pt, Pt]): Frame {
  let cx = 0;
  let cy = 0;
  for (const p of oval) {
    cx += p.x;
    cy += p.y;
  }
  const c = { x: cx / oval.length, y: cy / oval.length };
  const [l, r] = eyesLeftRight(eyes);
  return { c, ang: -Math.atan2(r.y - l.y, r.x - l.x) };
}

function rot(p: Pt, c: Pt, ang: number): Pt {
  const s = Math.sin(ang);
  const k = Math.cos(ang);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * k - dy * s, y: c.y + dx * s + dy * k };
}

/** Điểm xa nhất mà tia từ c theo góc theta cắt đa giác. */
function rayHit(poly: Pt[], c: Pt, theta: number): Pt | null {
  const dx = Math.cos(theta);
  const dy = Math.sin(theta);
  let best = -1;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((a.x - c.x) * ey - (a.y - c.y) * ex) / den;
    const u = ((a.x - c.x) * dy - (a.y - c.y) * dx) / den;
    if (t > 0 && u >= -1e-9 && u <= 1 + 1e-9 && t > best) best = t;
  }
  return best > 0 ? { x: c.x + dx * best, y: c.y + dy * best } : null;
}

/** Hai mắt theo thứ tự trái rồi phải trên ảnh. ML Kit trả mắt trái *của người trong ảnh* (nằm bên phải ảnh) trước. */
export function eyesLeftRight(eyes: [Pt, Pt]): [Pt, Pt] {
  return eyes[0].x <= eyes[1].x ? [eyes[0], eyes[1]] : [eyes[1], eyes[0]];
}

/**
 * 16 điểm viền mặt lấy đều theo góc (bắt đầu từ đỉnh trán), 2 vòng ngoài (×1.7, ×2.6), rồi 2 mắt (trái rồi phải
 * trên ảnh): 50 điểm. Mắt luôn sắp theo vị trí trên ảnh, để mắt mẫu khớp đúng mắt người dùng dù máy dò trả theo thứ
 * tự nào (đảo thứ tự làm lưới gập lại, tóc tràn xuống mặt).
 */
export function controlPoints(oval: Pt[], eyes: [Pt, Pt]): Pt[] | null {
  if (oval.length < 8) return null;
  const { c, ang } = frameOf(oval, eyes);
  const up = oval.map((p) => rot(p, c, ang));
  const ring: Pt[] = [];
  for (let i = 0; i < N_OVAL; i++) {
    const p = rayHit(up, c, -Math.PI / 2 + (2 * Math.PI * i) / N_OVAL);
    if (!p) return null;
    ring.push(p);
  }
  const pts = [...ring];
  for (const f of RINGS) for (const p of ring) pts.push({ x: c.x + (p.x - c.x) * f, y: c.y + (p.y - c.y) * f });
  const [l, r] = eyesLeftRight(eyes);
  return [...pts.map((p) => rot(p, c, -ang)), l, r];
}

export type Tps = { ctrl: Pt[]; scale: number; w: Pt[]; a: [Pt, Pt, Pt] };

const kernel = (d2: number) => (d2 > 0 ? d2 * Math.log(d2 + 1e-12) : 0);

/** Giải Ax = b (A vuông, b nhiều cột) bằng khử Gauss có chọn trụ. Trả null nếu suy biến. */
function solve(A: number[][], b: number[][]): number[][] | null {
  const n = A.length;
  const m = b[0].length;
  const M = A.map((row, i) => [...row, ...b[i]]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    if (Math.abs(M[piv][col]) < 1e-12) return null;
    [M[col], M[piv]] = [M[piv], M[col]];
    const inv = 1 / M[col][col];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col] * inv;
      if (f === 0) continue;
      const Rr = M[r];
      const Rc = M[col];
      for (let k = col; k < n + m; k++) Rr[k] -= f * Rc[k];
    }
  }
  return M.map((row, i) => row.slice(n).map((v) => v / M[i][i]));
}

/** Thin-plate spline đưa src → dst. reg nhỏ để lưới mềm, không gãy khi điểm đo hơi nhiễu. */
export function tpsFit(src: Pt[], dst: Pt[], reg = 1e-3): Tps | null {
  const n = Math.min(src.length, dst.length);
  if (n < 3) return null;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    x0 = Math.min(x0, src[i].x);
    y0 = Math.min(y0, src[i].y);
    x1 = Math.max(x1, src[i].x);
    y1 = Math.max(y1, src[i].y);
  }
  const scale = Math.hypot(x1 - x0, y1 - y0) || 1;
  const s = src.slice(0, n).map((p) => ({ x: p.x / scale, y: p.y / scale }));
  const N = n + 3;
  const A: number[][] = Array.from({ length: N }, () => new Array<number>(N).fill(0));
  const b: number[][] = Array.from({ length: N }, () => [0, 0]);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const d2 = (s[i].x - s[j].x) ** 2 + (s[i].y - s[j].y) ** 2;
      A[i][j] = kernel(d2) + (i === j ? reg : 0);
    }
    A[i][n] = 1;
    A[i][n + 1] = s[i].x;
    A[i][n + 2] = s[i].y;
    A[n][i] = 1;
    A[n + 1][i] = s[i].x;
    A[n + 2][i] = s[i].y;
    b[i] = [dst[i].x, dst[i].y];
  }
  const x = solve(A, b);
  if (!x) return null;
  const w = x.slice(0, n).map(([px, py]) => ({ x: px, y: py }));
  const a: [Pt, Pt, Pt] = [
    { x: x[n][0], y: x[n][1] },
    { x: x[n + 1][0], y: x[n + 1][1] },
    { x: x[n + 2][0], y: x[n + 2][1] },
  ];
  return { ctrl: s, scale, w, a };
}

export function tpsEval(t: Tps, p: Pt): Pt {
  const px = p.x / t.scale;
  const py = p.y / t.scale;
  let x = t.a[0].x + px * t.a[1].x + py * t.a[2].x;
  let y = t.a[0].y + px * t.a[1].y + py * t.a[2].y;
  for (let i = 0; i < t.ctrl.length; i++) {
    const u = kernel((px - t.ctrl[i].x) ** 2 + (py - t.ctrl[i].y) ** 2);
    x += u * t.w[i].x;
    y += u * t.w[i].y;
  }
  return { x, y };
}

const toPt = ([x, y]: [number, number]): Pt => ({ x, y });

/**
 * Lưới (MESH+1)² đỉnh: mỗi đỉnh là vị trí trên ảnh người dùng của một điểm lưới đều trên hair.webp.
 * Chỉnh tay (dời, phóng, xoay) áp sau, quanh tâm mặt, theo bề ngang mặt.
 */
export function hairMesh(meta: HairMeta, oval: Pt[], eyes: [Pt, Pt], adj?: Adjust, grid = MESH): Mesh | null {
  if (meta.eyes.length < 2) return null;
  const src = controlPoints(meta.oval.map(toPt), [toPt(meta.eyes[0]), toPt(meta.eyes[1])]);
  const dst = controlPoints(oval, eyes);
  if (!src || !dst) return null;
  const t = tpsFit(src, dst);
  if (!t) return null;
  // Tâm và bề ngang mặt để chỉnh tay.
  const ring = dst.slice(0, N_OVAL);
  const c = ring.reduce((a, p) => ({ x: a.x + p.x / N_OVAL, y: a.y + p.y / N_OVAL }), { x: 0, y: 0 });
  const fw = Math.hypot(ring[N_OVAL / 4].x - ring[(3 * N_OVAL) / 4].x, ring[N_OVAL / 4].y - ring[(3 * N_OVAL) / 4].y);
  const s = adj?.scale ?? 1;
  const r = ((adj?.rotate ?? 0) * Math.PI) / 180;
  const cos = Math.cos(r) * s;
  const sin = Math.sin(r) * s;
  const tx = c.x + (adj?.dx ?? 0) * fw;
  const ty = c.y + (adj?.dy ?? 0) * fw;
  const verts: number[] = [];
  for (let j = 0; j <= grid; j++) {
    for (let i = 0; i <= grid; i++) {
      const p = tpsEval(t, { x: (meta.w * i) / grid, y: (meta.h * j) / grid });
      const dx = p.x - c.x;
      const dy = p.y - c.y;
      verts.push(tx + dx * cos - dy * sin, ty + dx * sin + dy * cos);
    }
  }
  return { cols: grid, rows: grid, verts };
}

/**
 * Hệ số nhân R, G, B cho ảnh tóc để hợp ánh sáng ảnh người dùng: theo tỉ lệ màu da hai ảnh, chặn trong 0.55..1.6,
 * giữ độ sáng chung và chỉ lấy nửa phần lệch màu (để tóc không bị nhuộm theo màu da).
 */
export function lightGains(userSkin: [number, number, number] | null, modelSkin: [number, number, number]) {
  if (!userSkin) return [1, 1, 1] as [number, number, number];
  const g = [0, 1, 2].map((k) => Math.min(1.6, Math.max(0.55, userSkin[k] / Math.max(1, modelSkin[k]))));
  const lum = 0.299 * g[0] + 0.587 * g[1] + 0.114 * g[2];
  return g.map((v) => lum + (v - lum) * 0.5) as [number, number, number];
}
