/**
 * Tông da từ các điểm ảnh lấy ở hai má và trán (module native trả về, đã bỏ điểm thuộc vùng tóc).
 * Độ sáng theo góc ITA (da liễu), ánh da theo góc sắc giữa đỏ (a*) và vàng (b*) trong CIELAB.
 * Ngưỡng là giá trị ban đầu, sẽ hiệu chỉnh bằng ảnh người Việt có thợ gắn nhãn trước khi phát hành.
 */
import { rgbToLab, luminance, type RGB } from './color';

export type SkinDepth = 'sang' | 'trung-binh' | 'ngam' | 'toi';
export type Undertone = 'am' | 'lanh' | 'trung-tinh';

export const DEPTH_NAMES: Record<SkinDepth, string> = {
  sang: 'Sáng',
  'trung-binh': 'Trung bình',
  ngam: 'Ngăm',
  toi: 'Tối',
};
export const UNDERTONE_NAMES: Record<Undertone, string> = { am: 'Ấm', lanh: 'Lạnh', 'trung-tinh': 'Trung tính' };

export type SkinTone = {
  depth: SkinDepth;
  undertone: Undertone;
  /** 0..1. Dưới 0,6 thì app hỏi thêm câu "gân cổ tay". */
  confidence: number;
  ita: number;
  hue: number;
  rgb: RGB;
};

export const ASK_VEIN_BELOW = 0.6;

/** Trung bình sau khi bỏ 10% điểm sáng nhất và tối nhất (loại bóng và đốm sáng). */
export function trimmedMean(samples: number[]): { rgb: RGB; n: number; spread: number } | null {
  const px: { l: number; c: RGB }[] = [];
  for (let i = 0; i + 2 < samples.length; i += 3) {
    const c: RGB = [samples[i], samples[i + 1], samples[i + 2]];
    px.push({ l: luminance(c[0], c[1], c[2]), c });
  }
  if (px.length < 10) return null;
  px.sort((a, b) => a.l - b.l);
  const cut = Math.floor(px.length * 0.1);
  const kept = px.slice(cut, px.length - cut);
  const sum: RGB = [0, 0, 0];
  for (const p of kept) for (let k = 0; k < 3; k++) sum[k] += p.c[k];
  const rgb: RGB = [sum[0] / kept.length, sum[1] / kept.length, sum[2] / kept.length];
  const spread = kept[kept.length - 1].l - kept[0].l;
  return { rgb, n: kept.length, spread };
}

/**
 * Cân bằng trắng thô theo "thế giới xám": kéo mỗi kênh về trung bình của cả ảnh, một nửa mức (không sửa hết,
 * vì ảnh chân dung thường nhiều da và tóc nên trung bình không thật sự xám).
 */
export function grayWorld(rgb: RGB, imageMean: RGB | null): RGB {
  if (!imageMean) return rgb;
  const g = (imageMean[0] + imageMean[1] + imageMean[2]) / 3;
  return rgb.map((v, i) => {
    const gain = imageMean[i] > 1 ? g / imageMean[i] : 1;
    return Math.min(255, v * (1 + (gain - 1) * 0.5));
  }) as RGB;
}

export function classifySkin(samples: number[], imageMean: RGB | null = null): SkinTone | null {
  const m = trimmedMean(samples);
  if (!m) return null;
  const rgb = grayWorld(m.rgb, imageMean);
  const lab = rgbToLab(rgb);
  const ita = (Math.atan2(lab.L - 50, Math.max(0.5, lab.b)) * 180) / Math.PI;
  const hue = (Math.atan2(lab.b, lab.a) * 180) / Math.PI;
  const depth: SkinDepth = ita > 41 ? 'sang' : ita > 28 ? 'trung-binh' : ita > 10 ? 'ngam' : 'toi';
  const undertone: Undertone = hue > 62 ? 'am' : hue < 50 ? 'lanh' : 'trung-tinh';
  // Độ chắc chắn: đủ điểm, ít loang, ánh sáng không ám màu nặng, và không nằm sát ngưỡng ánh da.
  let conf = Math.min(1, m.n / 150);
  if (m.spread > 0.35) conf *= 0.8;
  if (imageMean) {
    const cast = imageMean[0] / Math.max(1, imageMean[2]);
    if (cast > 1.45 || cast < 0.8) conf *= 0.7;
  }
  const edge = Math.min(Math.abs(hue - 62), Math.abs(hue - 50));
  if (edge < 3) conf *= 0.75;
  return { depth, undertone, confidence: Math.round(conf * 100) / 100, ita, hue, rgb };
}

/** Câu hỏi thêm khi không chắc ánh da (cách hỏi của các hãng nhuộm): gân cổ tay màu gì. */
export const VEIN_QUESTION = {
  q: 'Gân cổ tay bạn nhìn màu gì dưới ánh sáng tự nhiên?',
  options: [
    { label: 'Xanh dương hoặc tím', undertone: 'lanh' as Undertone },
    { label: 'Xanh lá', undertone: 'am' as Undertone },
    { label: 'Khó nói, cả hai', undertone: 'trung-tinh' as Undertone },
  ],
};
