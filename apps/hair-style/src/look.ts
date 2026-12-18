/**
 * Dựng tham số ảnh ướm từ lựa chọn hiện tại (kiểu, màu, độ đậm, chỉnh tay) và chân dung đã phân tích.
 *
 * Tóc đặt lên ảnh là ảnh mặt trước dựng từ mẫu 3D (src/data/hair3d.ts, tải lần đầu dùng), uốn theo viền mặt và hai
 * mắt (src/lib/warp.ts). Tóc gốc được xoá trước; ánh sáng cân theo màu da và hướng sáng trên mặt; chưa chọn màu thì
 * tóc mới mang màu tóc thật của người trong ảnh.
 */
import { colorById } from './data/colors';
import { FRONT_META, HAIR3D } from './data/hair3d';
import { ensureHairFile } from './hair3d';
import { hairMesh, lightGains, type HairMeta } from './lib/warp';
import { faceBox, toPoints } from './lib/face';
import { rgbToHex } from './lib/color';
import type { Portrait, TryState } from './store';
import type { LookLayer, RenderOptions } from './vision';

function realHair(id: string): { meta: HairMeta; file: () => Promise<string> } | null {
  const e = HAIR3D[id];
  if (e) return { meta: { ...FRONT_META, hairLum: e.hairLum }, file: () => ensureHairFile(id, 'front') };
  return null;
}

/** Ảnh phân tích bằng bản cũ thiếu mắt: cần phân tích lại mới khớp được tóc thật. */
export const canFitRealHair = (p: Portrait) => !!p.eyes && p.contour.length >= 16;

export async function lookOptions(
  p: Portrait,
  t: TryState,
  o: { maxSide: number; watermark: boolean; out?: string },
): Promise<RenderOptions> {
  const color = colorById(t.colorId);
  const layers: LookLayer[] = [];
  const real = t.styleId ? realHair(t.styleId) : null;
  if (real && p.eyes && canFitRealHair(p)) {
    const mesh = hairMesh(real.meta, toPoints(p.contour), p.eyes, t.adjust);
    if (mesh)
      layers.push({
        kind: 'mesh',
        src: await real.file(),
        ...mesh,
        gains: lightGains(p.skinRgb ?? null, real.meta.skin),
        hairLum: real.meta.hairLum,
        order: 'front',
      });
  }
  return {
    photo: p.photo,
    mask: p.mask,
    maxSide: o.maxSide,
    space: { w: p.w, h: p.h },
    color: color ? { hex: color.hex, strength: t.strength, hairLum: p.hairLum } : null,
    fallbackHex: p.hairRgb ? rgbToHex(p.hairRgb) : '#2a211b',
    layers,
    faceBox: faceBox(p.contour),
    hideHair: layers.length > 0,
    watermark: o.watermark,
    out: o.out,
  };
}
