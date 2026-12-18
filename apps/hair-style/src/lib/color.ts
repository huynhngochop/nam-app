/**
 * Toán màu dùng chung: sRGB ↔ CIELAB, độ sáng, và công thức đổi màu tóc.
 * `recolorPixel` là bản tham chiếu của hàm Kotlin `Recolor.apply` (modules/hair-vision): sửa một bên thì sửa bên kia,
 * kiểm thử ở tests/hair-style.test.ts giữ hai bên cùng hành vi.
 */

export type RGB = [number, number, number];

/** Độ sáng cảm nhận 0..1 (Rec. 601, giống Kotlin). */
export function luminance(r: number, g: number, b: number): number {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, '$1$1') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: RGB): string {
  const p = (x: number) =>
    Math.max(0, Math.min(255, Math.round(x)))
      .toString(16)
      .padStart(2, '0');
  return `#${p(r)}${p(g)}${p(b)}`;
}

const lin = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
};

/** sRGB (0..255) → CIELAB (D65). */
export function rgbToLab([r, g, b]: RGB): { L: number; a: number; b: number } {
  const R = lin(r);
  const G = lin(g);
  const B = lin(b);
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

/**
 * Đổi màu một điểm ảnh tóc, giữ vân tóc: độ sáng tương đối của sợi tóc so với độ sáng trung bình của cả mái
 * (k = L / hairLum) được áp lên độ sáng màu đích, theo đường cong bão hòa mềm để vùng sáng không cháy trắng.
 * - mask: độ chắc chắn là tóc (0..1), strength: độ đậm người dùng chọn (0..1).
 * - hairLum: độ sáng trung bình vùng tóc gốc (0..1), đo lúc phân tích ảnh.
 */
export function recolorPixel(px: RGB, target: RGB, mask: number, strength: number, hairLum: number): RGB {
  const m = Math.max(0, Math.min(1, mask)) * Math.max(0, Math.min(1, strength));
  if (m <= 0.002) return px;
  const lt = Math.max(0.02, luminance(target[0], target[1], target[2]));
  const base = Math.max(0.04, hairLum);
  const l = luminance(px[0], px[1], px[2]);
  const k = Math.min(l / base, 4);
  const ln = (k * lt) / (1 + (k - 1) * lt);
  const scale = ln / lt;
  const out: RGB = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const o = Math.min(255, target[i] * scale);
    out[i] = Math.round(px[i] + (o - px[i]) * m);
  }
  return out;
}

/** Ước lượng "level" tóc 1 (đen) .. 10 (bạch kim) từ độ sáng trung bình vùng tóc. */
export function hairLevelFromLum(lum: number): number {
  const t = Math.max(0, Math.min(1, (lum - 0.04) / 0.62));
  return Math.round((1 + 9 * Math.pow(t, 0.8)) * 10) / 10;
}
