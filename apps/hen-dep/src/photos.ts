/**
 * Ảnh trong app: chọn, nén nhỏ (giữ APK và dung lượng máy chủ thấp), lưu trên máy hoặc tải lên máy chủ.
 * - Sổ làm đẹp của khách: chỉ lưu trên máy, khoảng 150 KB mỗi ảnh, tự xóa sau 12 tháng.
 * - Ảnh tiệm và ảnh thợ: tối đa 12 ảnh tiệm, mỗi ảnh dưới 300 KB, lưu ở thư mục của tiệm trên máy chủ.
 */
import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { Directory, File, Paths } from 'expo-file-system';
import { FileSystemUploadType, uploadAsync } from 'expo-file-system/legacy';
import { getConfig, session, uid } from '@nam/core';

/** Chọn ảnh từ máy ảnh hoặc thư viện rồi nén. null = người dùng bỏ qua hoặc không cho quyền. */
export async function pickPhoto(from: 'camera' | 'library', width = 900, quality = 0.6): Promise<string | null> {
  if (from === 'camera') {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) return null;
  }
  const r =
    from === 'camera'
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
  if (r.canceled || !r.assets[0]) return null;
  const a = r.assets[0];
  const out = await manipulateAsync(a.uri, a.width && a.width > width ? [{ resize: { width } }] : [], {
    compress: quality,
    format: SaveFormat.JPEG,
  });
  return out.uri;
}

/** Chép ảnh vào thư mục riêng của app (không mất khi máy dọn bộ nhớ tạm). */
export function keepLocal(uri: string, folder = 'so-lam-dep'): string {
  if (Platform.OS === 'web') return uri;
  try {
    const dir = new Directory(Paths.document, folder);
    if (!dir.exists) dir.create();
    const dst = new File(dir, `${Date.now()}-${uid().slice(0, 6)}.jpg`);
    new File(uri).copy(dst);
    return dst.uri;
  } catch {
    return uri;
  }
}

export function dropLocal(uri?: string) {
  if (!uri || Platform.OS === 'web') return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // tệp đã mất: không sao
  }
}

/** Tải ảnh tiệm lên máy chủ (chỉ chủ tiệm / quản lý). Trả đường dẫn công khai để trang đặt lịch hiện ảnh. */
export async function uploadShopPhoto(groupId: string, localUri: string, name = `${uid()}.jpg`): Promise<string> {
  const { cloudUrl, cloudKey } = getConfig();
  if (!cloudUrl || !cloudKey) throw new Error('cloud_off');
  const base = cloudUrl.replace(/\/+$/, '');
  const path = `${groupId}/${name}`;
  const res = await uploadAsync(`${base}/storage/v1/object/hendep/${path}`, localUri, {
    httpMethod: 'POST',
    uploadType: FileSystemUploadType.BINARY_CONTENT,
    headers: {
      apikey: cloudKey,
      Authorization: `Bearer ${(await session()).access_token}`,
      'Content-Type': 'image/jpeg',
      'x-upsert': 'true',
    },
  });
  if (res.status >= 300) throw new Error(`upload_${res.status}`);
  return `${base}/storage/v1/object/public/hendep/${path}`;
}

/** Xóa ảnh trên máy chủ (bỏ qua lỗi: ảnh mồ côi không hại gì). */
export async function deleteShopPhoto(url: string) {
  const { cloudUrl, cloudKey } = getConfig();
  if (!cloudUrl || !cloudKey) return;
  const base = cloudUrl.replace(/\/+$/, '');
  const path = url.split('/storage/v1/object/public/hendep/')[1];
  if (!path) return;
  try {
    await fetch(`${base}/storage/v1/object/hendep/${path}`, {
      method: 'DELETE',
      headers: { apikey: cloudKey, Authorization: `Bearer ${(await session()).access_token}` },
    });
  } catch {
    // không sao
  }
}
