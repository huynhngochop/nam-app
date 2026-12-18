/**
 * Gợi ý kiểu và màu. Thuần TS để kiểm thử được, không gọi native.
 * Trọng số kiểu (theo thiết kế): dáng mặt 45%, độ dài muốn 20%, chất tóc 15%, độ khó chăm 10%, dịp 10%.
 */
import type { FaceShape } from './face';
import type { SkinDepth, Undertone } from './skin';
import { STYLES, type Gender, type HairStyle, type Length, type Occasion, type Texture } from '../data/styles';
import { COLORS, type HairColor } from '../data/colors';

export type Profile = {
  /** 'all' = xem cả kiểu nam và nữ. */
  gender: Gender | 'all';
  length?: Length | null;
  texture?: Texture | null;
  /** 1 = chỉ muốn dễ chăm, 3 = chịu khó tạo kiểu. */
  care?: 1 | 2 | 3 | null;
  occasion?: Occasion | null;
};

export type StyleScore = { style: HairStyle; score: number; reasons: string[] };

const LENGTH_ORDER: Length[] = ['n', 'v', 'd'];

export function scoreStyle(style: HairStyle, shape: FaceShape | null, p: Profile): StyleScore {
  const reasons: string[] = [];
  const face = shape ? style.fit[shape] : 0.6;
  if (shape && style.fit[shape] >= 7 / 9) reasons.push(style.why);

  let length = 0.6;
  if (p.length) {
    const d = Math.abs(LENGTH_ORDER.indexOf(style.length) - LENGTH_ORDER.indexOf(p.length));
    length = d === 0 ? 1 : d === 1 ? 0.45 : 0;
  }
  let texture = 0.6;
  if (p.texture) {
    texture = style.textures.includes(p.texture) ? 1 : 0.25;
    if (texture === 1 && p.texture !== 't') reasons.push('Hợp tóc tự nhiên của bạn');
  }
  let care = 0.6;
  if (p.care) {
    care = style.care <= p.care ? 1 : style.care - p.care === 1 ? 0.4 : 0;
    if (p.care === 1 && style.care === 1) reasons.push('Dễ chăm, sáng dậy vuốt là xong');
  }
  let occ = 0.6;
  if (p.occasion) {
    occ = style.occasions.includes(p.occasion) ? 1 : 0.3;
  }

  const score = 0.45 * face + 0.2 * length + 0.15 * texture + 0.1 * care + 0.1 * occ;
  return { style, score: Math.round(score * 1000) / 1000, reasons };
}

/** Kiểu hợp nhất cho người dùng, chỉ cùng giới (giới chọn ở phần giới thiệu, đổi được trong Cài đặt). */
export function recommendStyles(shape: FaceShape | null, p: Profile, limit = 12, list: HairStyle[] = STYLES) {
  return list
    .filter((s) => p.gender === 'all' || s.gender === p.gender)
    .map((s) => scoreStyle(s, shape, p))
    .sort((a, b) => b.score - a.score || a.style.id.localeCompare(b.style.id))
    .slice(0, limit);
}

/** Kiểu nên tránh: điểm hợp dáng mặt thấp (≤ 3/9). */
export function stylesToAvoid(shape: FaceShape | null, gender: Gender | 'all', limit = 3, list: HairStyle[] = STYLES) {
  if (!shape) return [];
  return list
    .filter((s) => (gender === 'all' || s.gender === gender) && s.fit[shape] <= 3 / 9 + 1e-9)
    .sort((a, b) => a.fit[shape] - b.fit[shape])
    .slice(0, limit);
}

export type ColorAdvice = {
  color: HairColor;
  score: number;
  /** Cần tẩy khi sáng hơn tóc hiện tại từ 2 level trở lên. */
  needsBleach: boolean;
  /** Trong 3 level so với tóc hiện tại: nhuộm một lần là lên. */
  safe: boolean;
  reason: string;
};

export type ColorInput = {
  depth: SkinDepth | null;
  undertone: Undertone | null;
  /** Level tóc hiện tại 1–10, đo từ ảnh. */
  hairLevel: number | null;
  officeOnly?: boolean;
};

export function adviseColor(c: HairColor, input: ColorInput): ColorAdvice {
  const { depth, undertone, hairLevel } = input;
  const depthOk = depth ? c.depths.includes(depth) : true;
  let tone = 0.6;
  if (undertone) {
    if (c.tone === 'trung-tinh' || undertone === 'trung-tinh') tone = 0.8;
    else tone = c.tone === undertone ? 1 : 0.35;
  }
  const lift = hairLevel == null ? 0 : c.level - hairLevel;
  const needsBleach = lift >= 2;
  const safe = Math.abs(lift) <= 3 && !needsBleach;
  const effort = hairLevel == null ? 0.7 : lift <= 1 ? 1 : lift <= 3 ? 0.6 : 0.3;
  const score = 0.45 * (depthOk ? 1 : 0.2) + 0.35 * tone + 0.2 * effort;

  let reason: string;
  if (!depthOk) reason = 'Màu này dễ làm da trông xỉn hơn';
  else if (undertone && c.tone === undertone) reason = undertone === 'am' ? 'Hợp da ánh ấm' : 'Hợp da ánh lạnh';
  else if (c.office) reason = 'Nhẹ nhàng, đi làm được';
  else reason = 'Nổi bật, hợp đi chơi';
  return { color: c, score: Math.round(score * 1000) / 1000, needsBleach, safe, reason };
}

export function recommendColors(input: ColorInput, limit = 12, list: HairColor[] = COLORS): ColorAdvice[] {
  return list
    .filter((c) => !input.officeOnly || c.office)
    .map((c) => adviseColor(c, input))
    .sort((a, b) => b.score - a.score || a.color.level - b.color.level)
    .slice(0, limit);
}
