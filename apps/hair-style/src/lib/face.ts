/**
 * Dáng mặt từ đường viền mặt (contour) mà module native trả về, theo cách thợ tóc đo bằng thước dây:
 * rộng trán, rộng gò má, rộng hàm, dài mặt (chân tóc đến cằm) và độ nhọn của hàm, cằm.
 * Không dùng chỉ số điểm cố định: đo bằng giao của đường ngang với đa giác viền mặt, nên chạy được với
 * viền mặt của ML Kit (36 điểm) hay của mô hình khác.
 * Ngưỡng là luật ban đầu trong thiết kế, sẽ hiệu chỉnh bằng khoảng 200 ảnh người Việt có thợ gắn nhãn.
 */

export type Pt = { x: number; y: number };
export type FaceShape = 'oval' | 'tron' | 'vuong' | 'dai' | 'tim' | 'kim-cuong' | 'tam-giac';

export const SHAPES: FaceShape[] = ['oval', 'tron', 'vuong', 'dai', 'tim', 'kim-cuong', 'tam-giac'];
export const SHAPE_NAMES: Record<FaceShape, string> = {
  oval: 'Trái xoan',
  tron: 'Tròn',
  vuong: 'Vuông',
  dai: 'Dài',
  tim: 'Trái tim',
  'kim-cuong': 'Kim cương',
  'tam-giac': 'Tam giác',
};
export const SHAPE_TIPS: Record<FaceShape, string> = {
  oval: 'Cân đối, hợp hầu hết các kiểu. Tránh mái quá dày che mất nét mặt.',
  tron: 'Ưu tiên độ phồng trên đỉnh và đường thẳng hai bên để mặt trông dài hơn.',
  vuong: 'Lọn mềm, layer quanh hàm giúp làm dịu góc hàm.',
  dai: 'Mái và độ phồng hai bên giúp mặt trông ngắn và đầy hơn.',
  tim: 'Tóc có độ dày ở ngang cằm cân lại phần trán rộng.',
  'kim-cuong': 'Mái hoặc tóc ôm trán, cằm cân với gò má cao.',
  'tam-giac': 'Độ phồng ở đỉnh và thái dương cân lại phần hàm rộng.',
};

export type FaceMetrics = {
  foreheadW: number;
  cheekW: number;
  jawW: number;
  length: number;
  /** Dài / rộng gò má. */
  ratio: number;
  /** 0 = hàm tròn, 1 = hàm vuông sắc. */
  jawSharp: number;
  /** 0 = cằm tròn rộng, 1 = cằm nhọn. */
  chinPoint: number;
  /** Chân tóc lấy từ mặt nạ tóc (true) hay ước lượng (false, mái che trán). */
  hairlineMeasured: boolean;
};

export type FaceShapeResult = {
  shape: FaceShape;
  second: FaceShape;
  /** Xác suất mỗi dáng (tổng = 1). */
  probs: Record<FaceShape, number>;
  /** Độ chắc chắn hiển thị (0..1). */
  confidence: number;
  metrics: FaceMetrics;
};

export function toPoints(flat: number[]): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) out.push({ x: flat[i], y: flat[i + 1] });
  return out;
}

function rotate(p: Pt, c: Pt, ang: number): Pt {
  const s = Math.sin(ang);
  const k = Math.cos(ang);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * k - dy * s, y: c.y + dx * s + dy * k };
}

/** Các điểm giao của đường ngang y với đa giác (khép kín). */
export function crossings(poly: Pt[], y: number): number[] {
  const xs: number[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
  }
  return xs.sort((p, q) => p - q);
}

export function widthAt(poly: Pt[], y: number): number {
  const xs = crossings(poly, y);
  return xs.length >= 2 ? xs[xs.length - 1] - xs[0] : 0;
}

/** Xoay viền mặt cho thẳng theo đường nối hai mắt. */
export function uprightFace(contour: Pt[], leftEye?: Pt | null, rightEye?: Pt | null) {
  const c = centroid(contour);
  let ang = 0;
  if (leftEye && rightEye) {
    const [l, r] = leftEye.x <= rightEye.x ? [leftEye, rightEye] : [rightEye, leftEye];
    ang = -Math.atan2(r.y - l.y, r.x - l.x);
  }
  return { poly: contour.map((p) => rotate(p, c, ang)), center: c, angle: ang };
}

export function centroid(pts: Pt[]): Pt {
  let x = 0;
  let y = 0;
  for (const p of pts) {
    x += p.x;
    y += p.y;
  }
  return { x: x / pts.length, y: y / pts.length };
}

export function measureFace(
  contour: Pt[],
  opts: { leftEye?: Pt | null; rightEye?: Pt | null; hairlineY?: number | null } = {},
): FaceMetrics | null {
  if (contour.length < 8) return null;
  const { poly, center, angle } = uprightFace(contour, opts.leftEye, opts.rightEye);
  let top = Infinity;
  let chin = -Infinity;
  for (const p of poly) {
    top = Math.min(top, p.y);
    chin = Math.max(chin, p.y);
  }
  const h = chin - top;
  if (h <= 0) return null;
  const at = (f: number) => widthAt(poly, top + h * f);
  const foreheadW = Math.max(at(0.12), at(0.18));
  let cheekW = 0;
  for (let f = 0.3; f <= 0.62; f += 0.04) cheekW = Math.max(cheekW, at(f));
  const jawW = at(0.8);
  if (!cheekW || !jawW || !foreheadW) return null;
  // Chân tóc: điểm giữa trán trên mặt nạ tóc, đưa về hệ đã xoay. Viền mặt thường dừng dưới chân tóc một chút.
  let topF = top - h * 0.06;
  let hairlineMeasured = false;
  if (opts.hairlineY != null) {
    const hl = rotate({ x: center.x, y: opts.hairlineY }, center, angle).y;
    if (hl < top + h * 0.15 && hl > top - h * 0.45) {
      topF = Math.min(hl, top);
      hairlineMeasured = true;
    }
  }
  const length = chin - topF;
  // Độ sắc của hàm: hàm vuông giữ bề rộng tới gần cằm; hàm tròn thu hẹp dần.
  const lowJaw = at(0.9);
  const jawSharp = clamp01((lowJaw / jawW - 0.55) / 0.35);
  // Cằm nhọn: bề rộng ở 96% chiều cao nhỏ so với hàm.
  const chinPoint = clamp01(1 - at(0.96) / jawW / 0.6);
  return {
    foreheadW,
    cheekW,
    jawW,
    length,
    ratio: length / cheekW,
    jawSharp,
    chinPoint,
    hairlineMeasured,
  };
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** Hàm thành viên mềm: 1 trong [lo, hi], giảm dần ra ngoài với độ rộng `soft`. */
function band(x: number, lo: number, hi: number, soft: number) {
  if (x < lo) return Math.exp(-(((lo - x) / soft) ** 2));
  if (x > hi) return Math.exp(-(((x - hi) / soft) ** 2));
  return 1;
}
const atLeast = (x: number, lo: number, soft: number) => band(x, lo, Infinity, soft);
const atMost = (x: number, hi: number, soft: number) => band(x, -Infinity, hi, soft);

export function scoreShapes(m: FaceMetrics): Record<FaceShape, number> {
  const fc = m.foreheadW / m.cheekW;
  const jc = m.jawW / m.cheekW;
  const jf = m.jawW / m.foreheadW;
  const similar = band(Math.max(fc, jc, 1) - Math.min(fc, jc, 1), 0, 0.1, 0.06);
  const raw: Record<FaceShape, number> = {
    oval: band(m.ratio, 1.3, 1.5, 0.08) * atMost(fc, 0.96, 0.04) * atMost(jc, 0.9, 0.06) * (1 - 0.5 * m.jawSharp),
    tron: atMost(m.ratio, 1.25, 0.07) * atMost(fc, 0.97, 0.05) * atMost(jc, 0.97, 0.06) * (1 - 0.7 * m.jawSharp),
    vuong: atMost(m.ratio, 1.28, 0.07) * similar * (0.3 + 0.7 * m.jawSharp),
    dai: atLeast(m.ratio, 1.5, 0.07) * (0.35 + 0.65 * similar),
    tim: atLeast(fc, 0.98, 0.05) * atMost(jf, 0.78, 0.06) * (0.4 + 0.6 * m.chinPoint),
    'kim-cuong': atMost(fc, 0.84, 0.05) * atMost(jc, 0.84, 0.05) * band(m.ratio, 1.15, 1.6, 0.1),
    'tam-giac': atLeast(jf, 1.06, 0.05),
  };
  let sum = 0;
  for (const s of SHAPES) sum += raw[s] + 0.01;
  const out = {} as Record<FaceShape, number>;
  for (const s of SHAPES) out[s] = (raw[s] + 0.01) / sum;
  return out;
}

export function classifyFace(
  contour: Pt[],
  opts: { leftEye?: Pt | null; rightEye?: Pt | null; hairlineY?: number | null } = {},
): FaceShapeResult | null {
  const m = measureFace(contour, opts);
  if (!m) return null;
  const probs = scoreShapes(m);
  const ranked = [...SHAPES].sort((a, b) => probs[b] - probs[a]);
  let confidence = probs[ranked[0]] / (probs[ranked[0]] + probs[ranked[1]]);
  if (!m.hairlineMeasured) confidence *= 0.85;
  return { shape: ranked[0], second: ranked[1], probs, confidence: Math.round(confidence * 100) / 100, metrics: m };
}

/** Kết quả do người dùng tự chọn lại (nút Sửa): chắc chắn tuyệt đối dáng đó. */
export function manualShape(shape: FaceShape, prev?: FaceShapeResult | null): FaceShapeResult {
  const probs = {} as Record<FaceShape, number>;
  for (const s of SHAPES) probs[s] = s === shape ? 1 : 0;
  const second = prev && prev.shape !== shape ? prev.shape : shape === 'oval' ? 'dai' : 'oval';
  return {
    shape,
    second,
    probs,
    confidence: 1,
    metrics: prev?.metrics ?? {
      foreheadW: 1,
      cheekW: 1,
      jawW: 1,
      length: 1.4,
      ratio: 1.4,
      jawSharp: 0,
      chinPoint: 0,
      hairlineMeasured: false,
    },
  };
}

/** Khung bao viền mặt [x0, y0, x1, y1]. */
export function faceBox(contour: number[]): number[] | null {
  if (contour.length < 6) return null;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i + 1 < contour.length; i += 2) {
    x0 = Math.min(x0, contour[i]);
    x1 = Math.max(x1, contour[i]);
    y0 = Math.min(y0, contour[i + 1]);
    y1 = Math.max(y1, contour[i + 1]);
  }
  return x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : null;
}
