/**
 * Đặt lớp tóc lên mặt: 6 điểm neo (đỉnh trán, hai thái dương, hai góc hàm, cằm) của kiểu tóc được khớp với
 * 6 điểm tương ứng trên mặt thật bằng phép đồng dạng (dời, xoay, co giãn đều) theo bình phương nhỏ nhất.
 * Kết quả là ma trận 6 số [a, b, c, d, e, f]: x' = a·x + c·y + e, y' = b·x + d·y + f (quy ước Canvas),
 * module native vẽ lớp tóc bằng đúng ma trận này. Giai đoạn sau thay bằng lưới uốn (mesh warp) theo 6 điểm.
 */
import { crossings, uprightFace, type Pt } from './face';

export type Matrix6 = [number, number, number, number, number, number];
export type Adjust = { dx: number; dy: number; scale: number; rotate: number };
export const NO_ADJUST: Adjust = { dx: 0, dy: 0, scale: 1, rotate: 0 };

/** Thứ tự điểm neo dùng ở mọi nơi (dữ liệu kiểu tóc, anchors.json của ảnh kiểu tóc, module native). */
export const ANCHOR_NAMES = ['top', 'templeL', 'templeR', 'jawL', 'jawR', 'chin'] as const;

/** Mặt mẫu trong hệ 1000×1000 mà hình kiểu tóc tạm (placeholder) được vẽ theo. */
export const TEMPLATE_ANCHORS: Pt[] = [
  { x: 500, y: 300 },
  { x: 340, y: 380 },
  { x: 660, y: 380 },
  { x: 355, y: 690 },
  { x: 645, y: 690 },
  { x: 500, y: 800 },
];

/** Phép đồng dạng khớp src → dst (Umeyama 2D, không phản chiếu). */
export function fitSimilarity(src: Pt[], dst: Pt[]): Matrix6 {
  const n = Math.min(src.length, dst.length);
  let sx = 0;
  let sy = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    sx += src[i].x;
    sy += src[i].y;
    dx += dst[i].x;
    dy += dst[i].y;
  }
  sx /= n;
  sy /= n;
  dx /= n;
  dy /= n;
  let num1 = 0;
  let num2 = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const px = src[i].x - sx;
    const py = src[i].y - sy;
    const qx = dst[i].x - dx;
    const qy = dst[i].y - dy;
    num1 += px * qx + py * qy;
    num2 += px * qy - py * qx;
    den += px * px + py * py;
  }
  const a = den ? num1 / den : 1;
  const b = den ? num2 / den : 0;
  // x' = a x - b y + tx ; y' = b x + a y + ty
  return [a, b, -b, a, dx - (a * sx - b * sy), dy - (b * sx + a * sy)];
}

export function applyMatrix(m: Matrix6, p: Pt): Pt {
  return { x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] };
}

/** m2 ∘ m1 (áp m1 trước). */
export function compose(m2: Matrix6, m1: Matrix6): Matrix6 {
  return [
    m2[0] * m1[0] + m2[2] * m1[1],
    m2[1] * m1[0] + m2[3] * m1[1],
    m2[0] * m1[2] + m2[2] * m1[3],
    m2[1] * m1[2] + m2[3] * m1[3],
    m2[0] * m1[4] + m2[2] * m1[5] + m2[4],
    m2[1] * m1[4] + m2[3] * m1[5] + m2[5],
  ];
}

/** Chỉnh tay của người dùng (dời theo bề rộng mặt, co giãn và xoay quanh tâm mặt). */
export function adjustMatrix(m: Matrix6, adj: Adjust, center: Pt, faceWidth: number): Matrix6 {
  const s = adj.scale;
  const r = (adj.rotate * Math.PI) / 180;
  const cos = Math.cos(r) * s;
  const sin = Math.sin(r) * s;
  const tx = center.x + adj.dx * faceWidth;
  const ty = center.y + adj.dy * faceWidth;
  const around: Matrix6 = [
    cos,
    sin,
    -sin,
    cos,
    tx - (cos * center.x - sin * center.y),
    ty - (sin * center.x + cos * center.y),
  ];
  return compose(around, m);
}

/**
 * 6 điểm neo trên mặt thật, tính từ viền mặt: đỉnh trán = chân tóc (hoặc đỉnh viền mặt), thái dương ở 25%
 * chiều cao viền, góc hàm ở 80%, cằm là điểm thấp nhất. Tính trong hệ đã xoay thẳng rồi xoay trả lại.
 */
export function faceAnchors(
  contour: Pt[],
  opts: { leftEye?: Pt | null; rightEye?: Pt | null; hairlineY?: number | null } = {},
): Pt[] | null {
  if (contour.length < 8) return null;
  const { poly, center, angle } = uprightFace(contour, opts.leftEye, opts.rightEye);
  let top = Infinity;
  let chin = -Infinity;
  let chinX = center.x;
  for (const p of poly) {
    if (p.y < top) top = p.y;
    if (p.y > chin) {
      chin = p.y;
      chinX = p.x;
    }
  }
  const h = chin - top;
  const side = (f: number): [Pt, Pt] | null => {
    const y = top + h * f;
    const xs = crossings(poly, y);
    if (xs.length < 2) return null;
    return [
      { x: xs[0], y },
      { x: xs[xs.length - 1], y },
    ];
  };
  const temples = side(0.25);
  const jaw = side(0.8);
  if (!temples || !jaw) return null;
  let topY = top;
  if (opts.hairlineY != null) {
    const hl = rotate({ x: center.x, y: opts.hairlineY }, center, angle).y;
    if (hl < top + h * 0.15 && hl > top - h * 0.45) topY = Math.min(hl, top);
  }
  const midX = (temples[0].x + temples[1].x) / 2;
  const pts = [{ x: midX, y: topY }, temples[0], temples[1], jaw[0], jaw[1], { x: chinX, y: chin }];
  return pts.map((p) => rotate(p, center, -angle));
}

function rotate(p: Pt, c: Pt, ang: number): Pt {
  const s = Math.sin(ang);
  const k = Math.cos(ang);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * k - dy * s, y: c.y + dx * s + dy * k };
}

/** Ma trận đặt lớp tóc (từ điểm neo của kiểu tóc tới điểm neo trên mặt), cộng chỉnh tay. */
export function placeStyle(styleAnchors: Pt[], face: Pt[], adj: Adjust = NO_ADJUST): Matrix6 {
  const base = fitSimilarity(styleAnchors, face);
  if (adj === NO_ADJUST) return base;
  const c = { x: (face[1].x + face[2].x) / 2, y: (face[0].y + face[5].y) / 2 };
  const w = Math.hypot(face[2].x - face[1].x, face[2].y - face[1].y);
  return adjustMatrix(base, adj, c, w);
}
