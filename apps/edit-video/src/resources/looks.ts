/**
 * 40 bộ lọc màu kiểu phim (đợt 3): mỗi bộ là một LUT 3D tự sinh (`assets/luts/<mã>.png`, ảnh 1024×32, cả bộ khoảng
 * 384 KB) bằng `assets/luts/gen_luts.py`. File thuần, chạy được trong test Node; nạp file LUT ở `lookAssets.ts`.
 *
 * Trong dự án, bộ lọc phim lưu ở `Filter.lut` (URI file LUT đã copy ra máy) + `Filter.intensity`, không đặt `preset`.
 * Giao diện nhận lại bộ lọc đang dùng từ URI (`lookIdFromUri`).
 */
import { LOOK_ROWS } from './looks.gen';

export type LookGroup = 'film' | 'vintage' | 'cinema' | 'warm' | 'cool' | 'bw';

export const LOOK_GROUPS: readonly { id: LookGroup; name: string }[] = [
  { id: 'film', name: 'Phim' },
  { id: 'vintage', name: 'Cổ điển' },
  { id: 'cinema', name: 'Điện ảnh' },
  { id: 'warm', name: 'Ấm' },
  { id: 'cool', name: 'Lạnh' },
  { id: 'bw', name: 'Đen trắng' },
];

export interface Look {
  id: string;
  name: string;
  group: LookGroup;
  /** Ba màu mẫu sau khi qua bộ lọc (da, trời, lá) để vẽ ô chọn, không cần ảnh mẫu. */
  swatch: readonly [string, string, string];
}

export const LOOKS: readonly Look[] = LOOK_ROWS.map(([id, name, group, swatch]) => ({ id, name, group, swatch }));

/** Độ mạnh mặc định khi chọn bộ lọc phim. */
export const LOOK_DEFAULT_INTENSITY = 0.85;

export function findLook(id: string | undefined): Look | undefined {
  return id ? LOOKS.find((l) => l.id === id) : undefined;
}

export function looksIn(group: LookGroup): readonly Look[] {
  return LOOKS.filter((l) => l.group === group);
}

/**
 * Mã bộ lọc phim của một URI LUT: theo tên file (`.../<mã>.png`, khi chạy thử) hoặc mã hash của expo-asset có trong tên
 * file (bản phát hành copy tài sản thành `ExponentAsset-<hash>.png`). `hashes`: mã → hash.
 */
export function lookIdFromUri(uri: string | undefined, hashes: Record<string, string> = {}): string | undefined {
  if (!uri) return undefined;
  const name = uri
    .split(/[/?#]/)
    .filter(Boolean)
    .find((s) => /\.png$/i.test(s));
  const base = name?.replace(/\.png$/i, '');
  if (base && findLook(base)) return base;
  for (const [id, h] of Object.entries(hashes)) if (h && uri.includes(h)) return id;
  return undefined;
}
