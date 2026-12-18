/**
 * Bút vẽ cho khung hoá thân: sinh đường vẽ SVG chỉ gồm lệnh tuyệt đối M, L, C, Q, Z để bộ đọc native (Costume.kt)
 * đọc được mà không cần thư viện. Hàm thuần, chạy lúc mở màn khung hoá thân, không nhúng ảnh vào APK.
 */

const K = 0.5522847498; // hệ số cung tròn bằng đường cong bậc ba

/** Làm tròn 1 chữ số thập phân, bỏ "-0". */
export function n(v: number): string {
  const r = Math.round(v * 10) / 10;
  return (Object.is(r, -0) ? 0 : r).toString();
}

export type Pt = readonly [number, number];

export function rect(x: number, y: number, w: number, h: number): string {
  return `M${n(x)} ${n(y)} L${n(x + w)} ${n(y)} L${n(x + w)} ${n(y + h)} L${n(x)} ${n(y + h)} Z`;
}

export function roundRect(x: number, y: number, w: number, h: number, r: number): string {
  const q = Math.min(r, w / 2, h / 2);
  return (
    `M${n(x + q)} ${n(y)} L${n(x + w - q)} ${n(y)} Q${n(x + w)} ${n(y)} ${n(x + w)} ${n(y + q)} ` +
    `L${n(x + w)} ${n(y + h - q)} Q${n(x + w)} ${n(y + h)} ${n(x + w - q)} ${n(y + h)} ` +
    `L${n(x + q)} ${n(y + h)} Q${n(x)} ${n(y + h)} ${n(x)} ${n(y + h - q)} ` +
    `L${n(x)} ${n(y + q)} Q${n(x)} ${n(y)} ${n(x + q)} ${n(y)} Z`
  );
}

export function ellipse(cx: number, cy: number, rx: number, ry: number): string {
  const kx = K * rx;
  const ky = K * ry;
  return (
    `M${n(cx + rx)} ${n(cy)} C${n(cx + rx)} ${n(cy + ky)} ${n(cx + kx)} ${n(cy + ry)} ${n(cx)} ${n(cy + ry)} ` +
    `C${n(cx - kx)} ${n(cy + ry)} ${n(cx - rx)} ${n(cy + ky)} ${n(cx - rx)} ${n(cy)} ` +
    `C${n(cx - rx)} ${n(cy - ky)} ${n(cx - kx)} ${n(cy - ry)} ${n(cx)} ${n(cy - ry)} ` +
    `C${n(cx + kx)} ${n(cy - ry)} ${n(cx + rx)} ${n(cy - ky)} ${n(cx + rx)} ${n(cy)} Z`
  );
}

export const circle = (cx: number, cy: number, r: number) => ellipse(cx, cy, r, r);

/** Đa giác thẳng cạnh. */
export function poly(pts: readonly Pt[], closed = true): string {
  return pts.map((p, i) => `${i ? 'L' : 'M'}${n(p[0])} ${n(p[1])}`).join(' ') + (closed ? ' Z' : '');
}

/** Đường cong mềm đi qua các điểm (Catmull-Rom đổi sang bậc ba). */
export function smooth(pts: readonly Pt[], closed = true): string {
  const m = pts.length;
  if (m < 3) return poly(pts, closed);
  const at = (i: number): Pt => (closed ? pts[(i + m) % m] : pts[Math.max(0, Math.min(m - 1, i))]);
  let d = `M${n(pts[0][0])} ${n(pts[0][1])}`;
  const segs = closed ? m : m - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${n(c1x)} ${n(c1y)} ${n(c2x)} ${n(c2y)} ${n(p2[0])} ${n(p2[1])}`;
  }
  return closed ? `${d} Z` : d;
}

/** Ngôi sao n cánh. */
export function star(cx: number, cy: number, ro: number, ri: number, points = 5, rotDeg = -90): string {
  const pts: Pt[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = ((rotDeg + (i * 180) / points) * Math.PI) / 180;
    const r = i % 2 === 0 ? ro : ri;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return poly(pts);
}

/** Lấp lánh 4 cánh. */
export const sparkle = (cx: number, cy: number, r: number) => star(cx, cy, r, r * 0.28, 4, 0);

/** Hoa 5 cánh (hoa mai) ghép từ các hình tròn. */
export function flower(cx: number, cy: number, r: number, petals = 5): string {
  const out: string[] = [];
  for (let i = 0; i < petals; i++) {
    const a = ((-90 + (i * 360) / petals) * Math.PI) / 180;
    out.push(circle(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, r * 0.48));
  }
  return out.join(' ');
}

/** Ghép nhiều đường thành một (cùng màu tô). */
export const merge = (...ds: string[]) => ds.filter(Boolean).join(' ');

/** Số ngẫu nhiên lặp lại được (mulberry32) để khung vẽ giống nhau mỗi lần mở. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rải chấm tròn trong vùng, trừ vùng giữa (nơi có người). */
export function dots(
  seed: number,
  count: number,
  area: { x: number; y: number; w: number; h: number },
  rMin: number,
  rMax: number,
  avoid?: { x: number; y: number; w: number; h: number },
): string {
  const r = rng(seed);
  const out: string[] = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 20) {
    const x = area.x + r() * area.w;
    const y = area.y + r() * area.h;
    if (avoid && x > avoid.x && x < avoid.x + avoid.w && y > avoid.y && y < avoid.y + avoid.h) continue;
    out.push(circle(x, y, rMin + r() * (rMax - rMin)));
  }
  return out.join(' ');
}

/** Hoa giấy: các mẩu chữ nhật nhỏ nghiêng, chia theo màu (mỗi màu một đường vẽ). */
export function confetti(seed: number, count: number, colors: string[], area = { x: 0, y: 0, w: 1080, h: 1920 }) {
  const r = rng(seed);
  const by: string[][] = colors.map(() => []);
  for (let i = 0; i < count; i++) {
    const x = area.x + r() * area.w;
    const y = area.y + r() * area.h;
    const w = 10 + r() * 14;
    const h = 5 + r() * 7;
    const a = r() * Math.PI;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const p = (dx: number, dy: number): Pt => [x + dx * ca - dy * sa, y + dx * sa + dy * ca];
    by[i % colors.length].push(poly([p(-w / 2, -h / 2), p(w / 2, -h / 2), p(w / 2, h / 2), p(-w / 2, h / 2)]));
  }
  return colors.map((c, i) => ({ d: by[i].join(' '), fill: c }));
}
