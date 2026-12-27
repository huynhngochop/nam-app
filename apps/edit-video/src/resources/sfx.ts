/**
 * File của hiệu ứng âm thanh đóng sẵn (E3). Giống nhạc nền (`music.ts`): expo-asset trả tên tài nguyên trong APK (bản
 * release) hoặc file (bản dev); bộ máy đọc được cả hai.
 */
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import type { SfxSound } from './sfxList';
import { SFX_FILES } from './sfxFiles.gen';

export * from './sfxList';

/** Mã nguồn (module Metro) của tiếng, dùng cho trình nghe thử. */
export const sfxSource = (s: SfxSound): number => SFX_FILES[s.id];

const ready = new Map<string, string>();

/** Đường dẫn file của tiếng (chép ra máy lần đầu). */
export async function sfxUri(s: SfxSound): Promise<string> {
  const hit = ready.get(s.id);
  if (hit && exists(hit)) return hit;
  const a = Asset.fromModule(SFX_FILES[s.id]);
  if (a.localUri && !exists(a.localUri)) a.downloaded = false;
  await a.downloadAsync();
  const uri = a.localUri ?? a.uri;
  ready.set(s.id, uri);
  return uri;
}

function exists(uri: string): boolean {
  if (!uri.startsWith('file:')) return true;
  try {
    return new File(uri).exists;
  } catch {
    return true;
  }
}
