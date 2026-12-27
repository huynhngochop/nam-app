/** Kiểm và đổi số đo ML Kit trên ảnh đầu mẫu thành viền mặt mẫu để uốn tóc (xem src/template.ts). */
import type { HairMeta } from './warp';

export type TemplateMeta = Omit<HairMeta, 'hairLum'>;

export type TemplateFace = {
  contour: number[];
  leftEye: [number, number] | null;
  rightEye: [number, number] | null;
  width?: number;
  height?: number;
};

/** Số đo ML Kit trên ảnh đầu mẫu, hoặc null nếu thiếu, lệch quá xa số đo sẵn (đo nhầm). */
export function templateFromFace(face: TemplateFace | null, base: TemplateMeta): TemplateMeta | null {
  if (!face || !face.leftEye || !face.rightEye || face.contour.length < 32) return null;
  if ((face.width && face.width !== base.w) || (face.height && face.height !== base.h)) return null;
  const oval: [number, number][] = [];
  for (let i = 0; i + 1 < face.contour.length; i += 2) oval.push([face.contour[i], face.contour[i + 1]]);
  const eyes = [face.leftEye, face.rightEye].sort((a, b) => a[0] - b[0]) as [number, number][];
  // Phải gần số đo sẵn (không thì là đo nhầm): mắt lệch dưới 15% khoảng hai mắt, đáy viền dưới 35%; đỉnh viền có thể
  // khác quy ước giữa hai máy dò nên cho lệch tới 90%.
  const ed = base.eyes[1][0] - base.eyes[0][0];
  const near = (a: [number, number], b: [number, number], k: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) < k * ed;
  if (!near(eyes[0], base.eyes[0], 0.15) || !near(eyes[1], base.eyes[1], 0.15)) return null;
  const top = (o: [number, number][]) => Math.min(...o.map((p) => p[1]));
  const bottom = (o: [number, number][]) => Math.max(...o.map((p) => p[1]));
  if (Math.abs(top(oval) - top(base.oval)) > 0.9 * ed || Math.abs(bottom(oval) - bottom(base.oval)) > 0.35 * ed)
    return null;
  return { ...base, oval, eyes };
}
