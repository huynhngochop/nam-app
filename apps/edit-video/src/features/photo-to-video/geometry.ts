// Phép tính khung hình thuần (không phụ thuộc React Native), chạy được cả khi dựng video nền theo lịch.
import type { NormRect } from '../../engine/timeline';
import type { AspectRatio } from '../../engine/types';

/** Khung hình phần D hỗ trợ (các tỉ lệ hay dùng trên mạng xã hội). */
export type PhotoAspect = '9:16' | '1:1' | '16:9' | '4:5';

export const OUTPUT_SIZE: Record<PhotoAspect, { width: number; height: number }> = {
  '9:16': { width: 1080, height: 1920 },
  '1:1': { width: 1080, height: 1080 },
  '16:9': { width: 1920, height: 1080 },
  '4:5': { width: 1080, height: 1350 },
};

export function aspectValue(a: PhotoAspect): number {
  const s = OUTPUT_SIZE[a];
  return s.width / s.height;
}

/** Điểm cần giữ trong khung (0..1), ví dụ khuôn mặt. Không có thì dùng mặc định theo dáng ảnh. */
export interface FocusPoint {
  x: number;
  y: number;
}

export type FitMode = 'smart' | 'fill' | 'fit';

export interface CropResult {
  rect: NormRect;
  /** true khi rect vượt ra ngoài ảnh và cần nền mờ. */
  letterboxed: boolean;
  /** Tỉ lệ diện tích ảnh còn thấy trong khung (1 = thấy hết). */
  keptArea: number;
}

export type { AspectRatio, NormRect };

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/**
 * Cắt ảnh khớp khung đích.
 * - fill: phủ kín khung, cắt bớt, giữ điểm nhấn gần trung tâm (ảnh dọc ưu tiên phần trên, nơi thường có mặt người).
 * - fit: thấy toàn bộ ảnh, phần thừa để nền mờ.
 * - smart: phủ kín nếu còn giữ được ít nhất `minKeep` diện tích ảnh, không thì vừa khung (ảnh toàn cảnh vào khung dọc).
 */
export function smartCrop(
  imgW: number,
  imgH: number,
  target: PhotoAspect,
  mode: FitMode = 'smart',
  focus?: FocusPoint,
  minKeep = 0.42,
): CropResult {
  const imgAspect = imgW / imgH;
  const tAspect = aspectValue(target);
  // Phủ kín: phần ảnh giữ lại theo chiều rộng hoặc chiều cao.
  const fillW = imgAspect > tAspect ? tAspect / imgAspect : 1;
  const fillH = imgAspect > tAspect ? 1 : imgAspect / tAspect;
  const keep = fillW * fillH;
  const useFit = mode === 'fit' || (mode === 'smart' && keep < minKeep);
  if (useFit) {
    // Rect lớn hơn ảnh ở một chiều, căn giữa.
    const w = imgAspect > tAspect ? 1 : tAspect / imgAspect;
    const h = imgAspect > tAspect ? imgAspect / tAspect : 1;
    return { rect: { x: (1 - w) / 2, y: (1 - h) / 2, w, h }, letterboxed: w > 1.0001 || h > 1.0001, keptArea: 1 };
  }
  const f = focus ?? { x: 0.5, y: imgAspect < 1 ? 0.4 : 0.5 };
  const x = clamp(f.x - fillW / 2, 0, 1 - fillW);
  const y = clamp(f.y - fillH / 2, 0, 1 - fillH);
  return { rect: { x, y, w: fillW, h: fillH }, letterboxed: false, keptArea: keep };
}

/** Thu nhỏ rect quanh một điểm (zoom vào), giữ tỉ lệ và nằm trong rect cha. */
export function zoomRect(parent: NormRect, factor: number, cx: number, cy: number): NormRect {
  const w = parent.w / factor;
  const h = parent.h / factor;
  const x = clamp(cx - w / 2, parent.x, parent.x + parent.w - w);
  const y = clamp(cy - h / 2, parent.y, parent.y + parent.h - h);
  return { x, y, w, h };
}

/**
 * Cạnh dài cần giải mã cho một ảnh: đủ nét cho khung xuất khi đã zoom tối đa, không hơn.
 * Ảnh 12 MP (4000 px) vào video 1080p chỉ cần ~2300 px, giảm bộ nhớ khoảng 3 lần.
 */
export function decodeMaxPx(imgW: number, imgH: number, crop: NormRect, outW: number, outH: number, maxZoom: number) {
  const long = Math.max(imgW, imgH);
  // Số px ảnh gốc ứng với một px khung xuất, theo chiều đang hẹp nhất.
  const needW = (outW * maxZoom) / Math.min(crop.w, 1);
  const needH = (outH * maxZoom) / Math.min(crop.h, 1);
  const scale = Math.max(needW / imgW, needH / imgH);
  const px = Math.ceil(long * Math.min(1, scale));
  // Không giải mã quá 2560 px cạnh dài cho bản xuất 1080p, không nhỏ hơn 720.
  return clamp(px, Math.min(720, long), Math.min(2560, long));
}
