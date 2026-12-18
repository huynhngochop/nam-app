/**
 * Dựng tham số ảnh ướm từ lựa chọn hiện tại (kiểu, màu, độ đậm, chỉnh tay) và chân dung đã phân tích.
 *
 * Chỉ kiểu có ảnh tóc thật (src/data/assets.ts) mới được đặt lên ảnh: tóc thật uốn theo viền mặt (src/lib/warp.ts),
 * tóc gốc được xoá trước, ánh sáng cân theo màu da. Hình vẽ tạm (silhouettes) chỉ còn làm ảnh nhỏ trong danh sách,
 * vì đặt lên ảnh thật thì trông giả.
 */
import { Asset } from 'expo-asset';
import { colorById } from './data/colors';
import { HAIR_ASSETS } from './data/assets';
import { hairMesh, lightGains } from './lib/warp';
import { toPoints } from './lib/face';
import { rgbToHex } from './lib/color';
import type { Portrait, TryState } from './store';
import type { LookLayer, RenderOptions } from './vision';

async function fileOf(mod: number): Promise<string> {
  const a = Asset.fromModule(mod);
  if (!a.localUri) await a.downloadAsync();
  return a.localUri ?? a.uri;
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
  const asset = t.styleId ? HAIR_ASSETS[t.styleId] : undefined;
  if (asset && p.eyes && canFitRealHair(p)) {
    const mesh = hairMesh(asset.meta, toPoints(p.contour), p.eyes, t.adjust);
    if (mesh)
      layers.push({
        kind: 'mesh',
        src: await fileOf(asset.hair),
        ...mesh,
        gains: lightGains(p.skinRgb ?? null, asset.meta.skin),
        hairLum: asset.meta.hairLum,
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
    faceClip: null,
    hideHair: layers.length > 0,
    watermark: o.watermark,
    out: o.out,
  };
}
