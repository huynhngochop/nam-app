import { Linking } from 'react-native';

/** Mở kết quả tìm kiếm trên YouTube (ứng dụng hoặc trình duyệt). Không nhúng, không tải: 0 KB thêm vào app. */
export function openYouTube(name: string) {
  const q = encodeURIComponent(`bài tập ${name} vật lý trị liệu`);
  Linking.openURL(`https://www.youtube.com/results?search_query=${q}`).catch(() => {});
}

/** Email liên hệ của chủ app (đã công bố trong chính sách riêng tư của các app Năm App). */
export const CONTACT_EMAIL = 'huynhngochop@gmail.com';
