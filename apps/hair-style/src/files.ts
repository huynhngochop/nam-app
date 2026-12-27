/**
 * Ảnh của app nằm trong thư mục riêng (documents/tochop): chân dung đã phân tích và ảnh đã lưu.
 * Không ghi vào thư viện ảnh của máy, không cần quyền bộ nhớ. Xoá app là xoá hết.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { uid } from '@nam/core';

function dir(name: 'portrait' | 'looks'): Directory {
  const d = new Directory(Paths.document, 'tochop', name);
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

/** Chép một ảnh tạm vào thư mục của app, trả về đường dẫn mới. */
export function keep(uri: string, kind: 'portrait' | 'looks', ext = 'jpg'): string {
  const target = new File(dir(kind), `${uid()}.${ext}`);
  new File(uri).copy(target);
  return target.uri;
}

export function remove(uri: string | null | undefined) {
  if (!uri) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // Tệp đã mất: bỏ qua.
  }
}

/** Chỉ giữ chân dung đang dùng; xoá chân dung cũ khi người dùng chụp ảnh mới. */
export function pruneDir(kind: 'portrait' | 'looks', keepUris: string[]) {
  try {
    for (const item of dir(kind).list()) {
      if (item instanceof File && !keepUris.includes(item.uri)) item.delete();
    }
  } catch {
    // Không đọc được thư mục: bỏ qua, lần sau dọn.
  }
}

export function wipeAll() {
  try {
    const d = new Directory(Paths.document, 'tochop');
    if (d.exists) d.delete();
  } catch {
    // bỏ qua
  }
}

export async function toBase64(uri: string): Promise<string> {
  return new File(uri).base64();
}

/** Ghi ảnh nhận về dạng base64 (chế độ Ảnh như thật) vào thư mục của app. */
export function saveBase64(data: string, kind: 'portrait' | 'looks', ext = 'jpg'): string {
  const target = new File(dir(kind), `${uid()}.${ext}`);
  target.write(data, { encoding: 'base64' });
  return target.uri;
}
