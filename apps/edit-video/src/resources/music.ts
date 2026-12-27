/**
 * File của nhạc nền đóng sẵn. Bộ máy video cần đường dẫn đọc được: expo-asset trả tên tài nguyên trong APK (bản
 * release) hoặc file (bản dev); bộ máy đọc được cả hai (UriIO.parse).
 */
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import type { BuiltInTrack } from './musicList';
import { LIBRARY_FILES } from './musicFiles.gen';

export * from './musicList';

const ORIGINAL_FILES: Record<string, number> = {
  'vui-tuoi': require('../../assets/music/vui-tuoi.m4a'),
  'lang-man': require('../../assets/music/lang-man.m4a'),
  'nang-dong': require('../../assets/music/nang-dong.m4a'),
  'binh-yen': require('../../assets/music/binh-yen.m4a'),
  'dien-anh': require('../../assets/music/dien-anh.m4a'),
  'hoai-niem': require('../../assets/music/hoai-niem.m4a'),
  'hai-huoc': require('../../assets/music/hai-huoc.m4a'),
  'sang-trong': require('../../assets/music/sang-trong.m4a'),
};

const FILES: Record<string, number> = { ...ORIGINAL_FILES, ...LIBRARY_FILES };

/** Mã nguồn (module Metro) của bài, dùng cho trình nghe thử. */
export const musicSource = (track: BuiltInTrack): number => FILES[track.id];

const ready = new Map<string, string>();

/** Đường dẫn file của bài (chép ra máy lần đầu). */
export async function musicUri(track: BuiltInTrack): Promise<string> {
  const hit = ready.get(track.id);
  if (hit && exists(hit)) return hit;
  const a = Asset.fromModule(FILES[track.id]);
  if (a.localUri && !exists(a.localUri)) a.downloaded = false;
  await a.downloadAsync();
  const uri = a.localUri ?? a.uri;
  ready.set(track.id, uri);
  return uri;
}

/** File chép ra bộ nhớ đệm có thể bị hệ điều hành xoá; tên tài nguyên trong APK thì luôn còn. */
function exists(uri: string): boolean {
  if (!uri.startsWith('file:')) return true;
  try {
    return new File(uri).exists;
  } catch {
    return true;
  }
}
