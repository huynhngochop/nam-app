/**
 * Ảnh mẫu cho ô xem trước của mẫu và cho bản xem trước dựng thật ở màn chi tiết mẫu. Ảnh tự vẽ bằng
 * `tools/demo-photos.py` (phong cảnh, bokeh, tiệc, Tết...), không phải ảnh của ai, ~130 KB cả bộ (WebP 540x960).
 * Mỗi chủ đề có một nhóm ảnh hợp không khí; ô thứ i của mẫu lấy ảnh theo mã mẫu để các mẫu cạnh nhau trông khác nhau.
 */
import type { DemoPhoto } from './demoPools';

export { demoPhotoFor, demoPhotosFor, DEMO_NAMES, type DemoPhoto } from './demoPools';

export const DEMO_PHOTOS: Record<DemoPhoto, number> = {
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
};
