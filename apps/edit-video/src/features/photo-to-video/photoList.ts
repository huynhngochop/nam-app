// Phép tính danh sách ảnh thuần cho màn chọn ảnh: đọc kết quả trình chọn ảnh, sắp xếp, đổi chỗ.
import type { PhotoInput } from './buildPhotoVideo';

export interface PickedPhoto extends PhotoInput {
  /** Khoá ổn định cho danh sách (uri có thể trùng nếu chọn một ảnh hai lần). */
  key: string;
}

/** Ảnh trả về từ expo-image-picker (chỉ các trường dùng tới). */
export interface PickerAsset {
  uri: string;
  width: number;
  height: number;
  assetId?: string | null;
  exif?: Record<string, unknown> | null;
  type?: string | null;
}

/** "2026:07:14 18:30:05" trong EXIF → mili giây theo giờ máy. */
export function parseExifDate(v: unknown): number | undefined {
  if (typeof v !== 'string') return undefined;
  const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(v);
  if (!m) return undefined;
  const t = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
  return Number.isFinite(t) ? t : undefined;
}

/** EXIF Orientation 5..8 là ảnh xoay 90°: đổi chiều rộng và cao nếu trình chọn chưa đổi. */
function oriented(a: PickerAsset): { width: number; height: number } {
  const o = Number(a.exif?.Orientation ?? a.exif?.orientation ?? 1);
  const rotated = o >= 5 && o <= 8;
  return rotated && a.width > a.height ? { width: a.height, height: a.width } : { width: a.width, height: a.height };
}

let counter = 0;
export function toPickedPhotos(assets: PickerAsset[] | null | undefined): PickedPhoto[] {
  const out: PickedPhoto[] = [];
  for (const a of assets ?? []) {
    if (!a?.uri || !(a.width > 0) || !(a.height > 0)) continue;
    if (a.type && a.type !== 'image') continue;
    const { width, height } = oriented(a);
    out.push({
      key: `${a.assetId ?? a.uri}#${counter++}`,
      uri: a.uri,
      width,
      height,
      takenAt: parseExifDate(a.exif?.DateTimeOriginal ?? a.exif?.DateTime),
    });
  }
  return out;
}

/** Chuyển ảnh ở vị trí `from` sang vị trí `to`, các ảnh khác dồn lại. */
export function movePhoto<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list.slice();
  const out = list.slice();
  const [item] = out.splice(from, 1);
  out.splice(to, 0, item);
  return out;
}

export function sortByTaken<T extends PhotoInput>(list: readonly T[]): T[] {
  return list
    .map((p, i) => ({ p, i }))
    .sort((a, b) => (a.p.takenAt ?? Infinity) - (b.p.takenAt ?? Infinity) || a.i - b.i)
    .map((x) => x.p);
}
