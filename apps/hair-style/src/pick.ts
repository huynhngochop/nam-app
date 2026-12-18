import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';

/** Chọn ảnh từ máy qua bộ chọn ảnh hệ thống (Android 13 trở lên không cần quyền đọc bộ nhớ). */
export async function pickFromLibrary(): Promise<boolean> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, exif: false });
  const uri: string | undefined = res?.canceled ? undefined : res?.assets?.[0]?.uri;
  if (!uri) return false;
  router.push({ pathname: '/analyze', params: { uri } });
  return true;
}

/** Chụp ảnh chân dung: màn camera riêng có khung oval canh mặt. */
export function openCapture() {
  router.push({ pathname: '/live', params: { mode: 'photo' } });
}

export function openLive() {
  router.push('/live');
}
