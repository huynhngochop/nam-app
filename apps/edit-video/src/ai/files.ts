/**
 * File của công cụ AI. Native ghi kết quả vào bộ nhớ đệm (hệ điều hành có thể xoá bất cứ lúc nào); khi người dùng mở
 * kết quả trong trình sửa, file được chuyển sang thư mục riêng `document/ai` để dự án mở lại được về sau.
 * Thư mục riêng (không phải `document/media`) để việc dọn file khi xoá dự án ở tab Dự án không xoá nhầm nhãn dán AI;
 * file AI không còn dự án nào dùng được dọn ở `cleanUnusedAiFiles` (tab AI gọi sau khi màn đã hiện).
 */
import { PermissionsAndroid, Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { uid } from '@nam/core';
import type { Project } from '../engine/types';
import { useProjects } from '../store/projects';
import { saveImage } from './index';
import { projectUris } from './projects';

function aiDir(): Directory {
  const d = new Directory(Paths.document, 'ai');
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

function keep(uri: string): string {
  try {
    const src = new File(uri);
    const ext = uri.match(/\.[a-z0-9]{2,5}$/i)?.[0] ?? '';
    const dst = new File(aiDir(), `${uid()}${ext.toLowerCase()}`);
    src.move(dst);
    return dst.uri;
  } catch {
    return uri;
  }
}

/** Chuyển ảnh AI đang nằm trong bộ nhớ đệm (clip chính, nhãn dán) sang thư mục riêng của app. */
export function persistAiMedia(p: Project): Project {
  const cache = Paths.cache.uri;
  const moved = new Map<string, string>();
  const fix = (uri: string) => {
    if (!uri.startsWith(cache)) return uri;
    const done = moved.get(uri);
    if (done) return done;
    const next = keep(uri);
    moved.set(uri, next);
    return next;
  };
  return {
    ...p,
    main: p.main.map((c) => ({ ...c, uri: fix(c.uri) })),
    overlays: p.overlays?.map((o) => (o.type === 'sticker' ? { ...o, uri: fix(o.uri) } : o)),
  };
}

/** Lưu dự án AI vào danh sách dự án và trả về mã để mở trình sửa. */
export function saveAiProject(p: Project): string {
  const saved = persistAiMedia(p);
  useProjects.getState().put(saved);
  return saved.id;
}

/** Xoá file trong `document/ai` không còn dự án nào dùng. Không ném lỗi. */
export function cleanUnusedAiFiles(): void {
  try {
    const d = new Directory(Paths.document, 'ai');
    if (!d.exists) return;
    const used = new Set<string>();
    for (const p of Object.values(useProjects.getState().byId)) for (const u of projectUris(p)) used.add(u);
    for (const it of d.list()) if (it instanceof File && !used.has(it.uri)) it.delete();
  } catch {
    // dọn dẹp là việc phụ
  }
}

async function canWrite(): Promise<boolean> {
  if (Platform.OS !== 'android' || Number(Platform.Version) >= 29) return true;
  const perm = PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE;
  if (await PermissionsAndroid.check(perm)) return true;
  return (await PermissionsAndroid.request(perm)) === PermissionsAndroid.RESULTS.GRANTED;
}

/** Lưu ảnh kết quả vào thư viện ảnh. true khi đã lưu. Không ném lỗi. */
export async function saveAiImage(uri: string, name: string): Promise<boolean> {
  try {
    if (!(await canWrite())) return false;
    await saveImage(uri, name);
    return true;
  } catch {
    return false;
  }
}
