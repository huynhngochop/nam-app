/**
 * File của nhạc nền đóng sẵn. Bộ máy video cần đường dẫn đọc được: expo-asset trả tên tài nguyên trong APK (bản
 * release) hoặc file (bản dev); bộ máy đọc được cả hai (UriIO.parse).
 */
import { Asset } from 'expo-asset';
import type { BuiltInTrack } from './musicList';

export * from './musicList';

const FILES: Record<string, number> = {
  'vui-tuoi': require('../../assets/music/vui-tuoi.m4a'),
  'lang-man': require('../../assets/music/lang-man.m4a'),
  'nang-dong': require('../../assets/music/nang-dong.m4a'),
  'binh-yen': require('../../assets/music/binh-yen.m4a'),
  'dien-anh': require('../../assets/music/dien-anh.m4a'),
  'hoai-niem': require('../../assets/music/hoai-niem.m4a'),
  'hai-huoc': require('../../assets/music/hai-huoc.m4a'),
  'sang-trong': require('../../assets/music/sang-trong.m4a'),
};

const ready = new Map<string, string>();

/** Đường dẫn file của bài (chép ra máy lần đầu). */
export async function musicUri(track: BuiltInTrack): Promise<string> {
  const hit = ready.get(track.id);
  if (hit) return hit;
  const a = Asset.fromModule(FILES[track.id]);
  await a.downloadAsync();
  const uri = a.localUri ?? a.uri;
  ready.set(track.id, uri);
  return uri;
}
