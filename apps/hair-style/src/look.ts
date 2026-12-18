/**
 * Dựng tham số ảnh ướm từ lựa chọn hiện tại (kiểu, màu, độ đậm, chỉnh tay) và chân dung đã phân tích.
 */
import { Asset } from 'expo-asset';
import { styleById } from './data/styles';
import { colorById } from './data/colors';
import { SILHOUETTES } from './data/silhouettes';
import { HAIR_ASSETS } from './data/assets';
import { placeStyle, TEMPLATE_ANCHORS } from './lib/transform';
import { rgbToHex } from './lib/color';
import type { Portrait, TryState } from './store';
import type { LookLayer, RenderOptions } from './vision';

async function fileOf(mod: number): Promise<string> {
  const a = Asset.fromModule(mod);
  if (!a.localUri) await a.downloadAsync();
  return a.localUri ?? a.uri;
}

export async function lookOptions(
  p: Portrait,
  t: TryState,
  o: { maxSide: number; watermark: boolean; out?: string },
): Promise<RenderOptions> {
  const style = styleById(t.styleId);
  const color = colorById(t.colorId);
  const layers: LookLayer[] = [];
  if (style && p.anchors) {
    const asset = style.asset ? HAIR_ASSETS[style.id] : undefined;
    if (asset) {
      const m = placeStyle(asset.anchors, p.anchors, t.adjust);
      if (asset.back) layers.push({ kind: 'image', src: await fileOf(asset.back), matrix: m, order: 'back' });
      layers.push({ kind: 'image', src: await fileOf(asset.front), matrix: m, order: 'front' });
    } else {
      const sil = SILHOUETTES[style.silhouette];
      const m = placeStyle(TEMPLATE_ANCHORS, p.anchors, t.adjust);
      if (sil.back) layers.push({ kind: 'path', src: sil.back, matrix: m, order: 'back' });
      layers.push({ kind: 'path', src: sil.front, matrix: m, order: 'front' });
    }
  }
  return {
    photo: p.photo,
    mask: p.mask,
    maxSide: o.maxSide,
    space: { w: p.w, h: p.h },
    color: color ? { hex: color.hex, strength: t.strength, hairLum: p.hairLum } : null,
    fallbackHex: p.hairRgb ? rgbToHex(p.hairRgb) : '#2a211b',
    layers,
    faceClip: p.contour.length >= 6 ? p.contour : null,
    watermark: o.watermark,
    out: o.out,
  };
}
