/**
 * Lưu video đã xuất vào thư viện ảnh. Android 10+ không xin quyền gì (MediaStore); Android 9 trở xuống xin quyền ghi bộ
 * nhớ một lần. App không có quyền đọc thư viện ảnh: chọn ảnh/video dùng trình chọn ảnh của hệ thống.
 */
import { PermissionsAndroid, Platform } from 'react-native';
import { saveToGallery } from '../engine';

async function canWrite(): Promise<boolean> {
  if (Platform.OS !== 'android' || Number(Platform.Version) >= 29) return true;
  const perm = PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE;
  if (await PermissionsAndroid.check(perm)) return true;
  return (await PermissionsAndroid.request(perm)) === PermissionsAndroid.RESULTS.GRANTED;
}

/** true khi video đã nằm trong thư viện ảnh. Không ném lỗi. */
export async function saveVideoToGallery(uri: string, name: string): Promise<boolean> {
  try {
    if (!(await canWrite())) return false;
    await saveToGallery(uri, name);
    return true;
  } catch {
    return false;
  }
}
