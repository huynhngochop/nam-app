/** Tên ảnh mẫu (file assets/demo/<tên>.webp, vẽ bằng tools/demo-photos.py) và nhóm ảnh theo chủ đề. Hàm thuần, có test. */
export const DEMO_NAMES = [
  'sunset-sea',
  'mountain-dawn',
  'night-city',
  'beach-day',
  'forest-mist',
  'starry',
  'flowers',
  'party',
  'tet',
  'wedding',
  'food',
  'aurora',
  'desert',
  'lake',
  'studio',
  'pets',
] as const;

export type DemoPhoto = (typeof DEMO_NAMES)[number];

const SCENIC: DemoPhoto[] = ['sunset-sea', 'mountain-dawn', 'beach-day', 'lake', 'forest-mist', 'desert', 'aurora'];

/** Nhóm ảnh hợp từng chủ đề (mã chủ đề trong templates/styles.ts). Chủ đề lạ dùng phong cảnh. */
const POOLS: Record<string, DemoPhoto[]> = {
  'du-lich': ['beach-day', 'sunset-sea', 'mountain-dawn', 'lake', 'desert', 'night-city'],
  'gia-dinh': ['lake', 'flowers', 'sunset-sea', 'party', 'forest-mist', 'pets'],
  'tinh-yeu': ['wedding', 'flowers', 'sunset-sea', 'starry', 'night-city', 'lake'],
  'sinh-nhat': ['party', 'flowers', 'night-city', 'wedding', 'beach-day'],
  tet: ['tet', 'flowers', 'party', 'night-city'],
  'dam-cuoi': ['wedding', 'flowers', 'sunset-sea', 'starry', 'lake'],
  'am-thuc': ['food', 'studio', 'party', 'night-city'],
  'the-thao': ['mountain-dawn', 'beach-day', 'desert', 'night-city', 'forest-mist'],
  'thu-cung': ['pets', 'flowers', 'lake', 'beach-day'],
  'ban-hang': ['studio', 'party', 'night-city', 'flowers'],
  'meo-hay': ['studio', 'food', 'lake', 'flowers'],
  'ky-niem': ['starry', 'lake', 'sunset-sea', 'aurora', 'mountain-dawn'],
  'hoc-tap': ['lake', 'forest-mist', 'starry', 'mountain-dawn'],
  'thoi-trang': ['studio', 'night-city', 'flowers', 'wedding', 'desert'],
  'thien-nhien': ['forest-mist', 'mountain-dawn', 'aurora', 'lake', 'starry', 'desert'],
};

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Ảnh mẫu thứ `index` của mẫu `id` thuộc chủ đề `theme`. Hàm thuần. */
export function demoPhotoFor(id: string, theme: string | undefined, index: number): DemoPhoto {
  const pool = (theme && POOLS[theme]) || SCENIC;
  return pool[(hash(id) + index) % pool.length];
}

/** Đủ `n` ảnh mẫu khác nhau (lặp lại khi nhóm ít ảnh hơn số ô). */
export function demoPhotosFor(id: string, theme: string | undefined, n: number): DemoPhoto[] {
  return Array.from({ length: n }, (_, i) => demoPhotoFor(id, theme, i));
}
