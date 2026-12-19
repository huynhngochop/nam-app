/**
 * Ảnh mẫu cho ô xem trước của mẫu và cho bản xem trước dựng thật ở màn chi tiết mẫu. Ảnh tự vẽ bằng
 * `tools/demo-photos.py` (phong cảnh, bokeh, tiệc, Tết...), không phải ảnh của ai, ~130 KB cả bộ (WebP 540x960).
 * Mỗi chủ đề có một nhóm ảnh hợp không khí; ô thứ i của mẫu lấy ảnh theo mã mẫu để các mẫu cạnh nhau trông khác nhau.
 */
export const DEMO_PHOTOS = {
  'sunset-sea': require('../../assets/demo/sunset-sea.webp'),
  'mountain-dawn': require('../../assets/demo/mountain-dawn.webp'),
  'night-city': require('../../assets/demo/night-city.webp'),
  'beach-day': require('../../assets/demo/beach-day.webp'),
  'forest-mist': require('../../assets/demo/forest-mist.webp'),
  starry: require('../../assets/demo/starry.webp'),
  flowers: require('../../assets/demo/flowers.webp'),
  party: require('../../assets/demo/party.webp'),
  tet: require('../../assets/demo/tet.webp'),
  wedding: require('../../assets/demo/wedding.webp'),
  food: require('../../assets/demo/food.webp'),
  aurora: require('../../assets/demo/aurora.webp'),
  desert: require('../../assets/demo/desert.webp'),
  lake: require('../../assets/demo/lake.webp'),
  studio: require('../../assets/demo/studio.webp'),
  pets: require('../../assets/demo/pets.webp'),
} as const;

export type DemoPhoto = keyof typeof DEMO_PHOTOS;

const SCENIC: DemoPhoto[] = ['sunset-sea', 'mountain-dawn', 'beach-day', 'lake', 'forest-mist', 'desert', 'aurora'];

/** Nhóm ảnh hợp từng chủ đề (mã chủ đề trong templates/styles.ts). Chủ đề lạ dùng phong cảnh. */
const POOLS: Record<string, DemoPhoto[]> = {
  'du-lich': ['beach-day', 'sunset-sea', 'mountain-dawn', 'lake', 'desert', 'night-city'],
  'gia-dinh': ['lake', 'flowers', 'sunset-sea', 'party', 'forest-mist', 'pets'],
  'tinh-yeu': ['wedding', 'flowers', 'sunset-sea', 'starry', 'night-city', 'lake'],
  'sinh-nhat': ['party', 'flowers', 'night-city', 'wedding', 'beach-day'],
  tet: ['tet', 'flowers', 'party', 'night-city', 'tet'],
  'dam-cuoi': ['wedding', 'flowers', 'sunset-sea', 'starry', 'lake'],
  'am-thuc': ['food', 'studio', 'party', 'night-city', 'food'],
  'the-thao': ['mountain-dawn', 'beach-day', 'desert', 'night-city', 'forest-mist'],
  'thu-cung': ['pets', 'flowers', 'lake', 'beach-day', 'pets'],
  'ban-hang': ['studio', 'party', 'night-city', 'flowers', 'studio'],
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
