/**
 * Tải mẫu tóc 3D theo từng kiểu, khi người dùng mở kiểu đó lần đầu. Mỗi kiểu có 3 tệp nhỏ:
 *   mesh  hình khối tóc (H3D nén gzip, 15–220 KB)
 *   tex   texture sợi tóc (WebP có kênh trong, 15–100 KB)
 *   front ảnh mặt trước dựng sẵn để thử tóc lên ảnh chân dung (WebP, 5–40 KB)
 * Ảnh nhỏ của mọi kiểu nằm sẵn trong app (assets/hair3d), nên danh sách hiện ra không cần mạng.
 *
 * Tệp tải về nằm ở documents/tochop/hair3d/<phiên bản>: giữ lại để lần sau mở không cần mạng. Tệp được kiểm đúng cỡ
 * byte so với danh sách (data/hair3d.ts) trước khi dùng; sai cỡ thì xoá và tải lại.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { HAIR3D, HAIR3D_BASE, HAIR3D_VERSION, type Hair3DFile } from './data/hair3d';

const NAME: Record<Hair3DFile, string> = { mesh: 'h3d', tex: 'tex.webp', front: 'front.webp' };

export class Hair3DOffline extends Error {
  code = 'HAIR3D_OFFLINE';
  constructor() {
    super('Cần mạng để tải mẫu tóc này lần đầu. Mẫu đã tải sẽ dùng được khi không có mạng.');
  }
}

let dirChecked = false;
function dir(): Directory {
  const root = new Directory(Paths.document, 'tochop', 'hair3d');
  const d = new Directory(root, HAIR3D_VERSION);
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  if (!dirChecked) {
    dirChecked = true;
    // Xoá bản mẫu cũ khi app đổi phiên bản mẫu.
    try {
      for (const item of root.list()) if (item instanceof Directory && item.name !== HAIR3D_VERSION) item.delete();
    } catch {
      // bỏ qua, lần sau dọn
    }
  }
  return d;
}

const fileName = (id: string, kind: Hair3DFile) => `${id}.${NAME[kind]}`;

export const hairFileUrl = (id: string, kind: Hair3DFile) => HAIR3D_BASE + fileName(id, kind);

function ready(id: string, kind: Hair3DFile): File | null {
  const e = HAIR3D[id];
  if (!e) return null;
  const f = new File(dir(), fileName(id, kind));
  return f.exists && f.size === e.bytes[kind] ? f : null;
}

export function isDownloaded(id: string, kinds: Hair3DFile[] = ['mesh', 'tex', 'front']): boolean {
  try {
    return kinds.every((k) => ready(id, k) != null);
  } catch {
    return false;
  }
}

/** Số byte còn phải tải cho một kiểu (0 nếu đã có đủ). */
export function bytesToFetch(id: string, kinds: Hair3DFile[]): number {
  const e = HAIR3D[id];
  if (!e) return 0;
  return kinds.reduce((n, k) => n + (isDownloaded(id, [k]) ? 0 : e.bytes[k]), 0);
}

const inflight = new Map<string, Promise<string>>();

/** Đường dẫn file:// của một tệp mẫu; tải về nếu chưa có. Ném Hair3DOffline khi không tải được. */
export function ensureHairFile(id: string, kind: Hair3DFile): Promise<string> {
  const have = ready(id, kind);
  if (have) return Promise.resolve(have.uri);
  const key = `${id}/${kind}`;
  const running = inflight.get(key);
  if (running) return running;
  const p = (async () => {
    const e = HAIR3D[id];
    if (!e) throw new Error(`no 3d hair ${id}`);
    const target = new File(dir(), fileName(id, kind));
    const part = new File(dir(), `${fileName(id, kind)}.part`);
    try {
      if (part.exists) part.delete();
      await File.downloadFileAsync(hairFileUrl(id, kind), part, { idempotent: true });
    } catch {
      if (part.exists) part.delete();
      throw new Hair3DOffline();
    }
    if (part.size !== e.bytes[kind]) {
      part.delete();
      throw new Hair3DOffline();
    }
    if (target.exists) target.delete();
    part.move(target);
    return new File(dir(), fileName(id, kind)).uri;
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

/** Tải các tệp cần để xem 3D (hình khối và texture). */
export async function ensureViewer(id: string): Promise<{ mesh: string; texture: string }> {
  const [mesh, texture] = await Promise.all([ensureHairFile(id, 'mesh'), ensureHairFile(id, 'tex')]);
  return { mesh, texture };
}

/** Xoá mọi mẫu đã tải (mục Dữ liệu trong tab Tôi). */
export function clearHair3D() {
  try {
    const root = new Directory(Paths.document, 'tochop', 'hair3d');
    if (root.exists) root.delete();
  } catch {
    // bỏ qua
  }
  dirChecked = false;
}

/** Dung lượng mẫu đã tải, byte. */
export function downloadedBytes(): number {
  try {
    const root = new Directory(Paths.document, 'tochop', 'hair3d', HAIR3D_VERSION);
    if (!root.exists) return 0;
    return root.list().reduce((n, f) => n + (f instanceof File ? f.size : 0), 0);
  } catch {
    return 0;
  }
}
