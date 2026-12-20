/**
 * Nhập ảnh, video, nhạc từ máy vào thư mục riêng của app.
 * Bộ chọn của hệ thống chép file vào bộ nhớ đệm (cache), nơi hệ điều hành có thể xoá bất cứ lúc nào; app chuyển file
 * sang thư mục tài liệu (đổi chỗ trong cùng ổ, không chép lại) để dự án mở lại được về sau, kể cả khi không có mạng.
 */
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { uid } from '@nam/core';
import type { Project } from '../editor/model';
import type { MediaInput } from '../editor/ops';
import { useProjects } from '../store/projects';

function mediaDir(): Directory {
  const d = new Directory(Paths.document, 'media');
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

/** Chuyển file từ cache vào thư mục của app. Lỗi thì giữ đường dẫn cũ (vẫn dùng được trong phiên này). */
function keep(uri: string, name?: string | null): string {
  try {
    const src = new File(uri);
    const ext = (name ?? uri).match(/\.[a-z0-9]{2,5}$/i)?.[0] ?? '';
    const dst = new File(mediaDir(), `${uid()}${ext.toLowerCase()}`);
    src.move(dst);
    return dst.uri;
  } catch {
    return uri;
  }
}

/** Đợt 3: chuyển một file do app tạo trong cache (giọng đọc) vào thư mục của app. */
export function keepFile(uri: string, name?: string | null): string {
  return uri.startsWith(Paths.cache.uri) ? keep(uri, name) : uri;
}

/**
 * Đợt 3: chép (không chuyển) một file trong cache vào thư mục của app, dùng cho rãnh mặt nạ `.evmask` và mốc mặt
 * `.evface` mà module AI còn giữ để dùng lại. Lỗi thì giữ đường dẫn cũ.
 */
export function copyToMedia(uri: string): string {
  if (!uri.startsWith(Paths.cache.uri)) return uri;
  try {
    const src = new File(uri);
    const ext = uri.match(/\.[a-z0-9]{2,6}$/i)?.[0] ?? '';
    const dst = new File(mediaDir(), `${uid()}${ext.toLowerCase()}`);
    src.copy(dst);
    return dst.uri;
  } catch {
    return uri;
  }
}

/** Mọi file mà một dự án dùng: đoạn chính, âm thanh, nhãn dán, lớp video, nền và mặt nạ tách nền, mốc mặt. */
export function projectMediaUris(p: Project): string[] {
  const out: string[] = [];
  const look = (x: { cutout?: { mask: { uri: string }; imageUri?: string }; beauty?: { track?: { uri: string } } }) => {
    if (x.cutout) {
      out.push(x.cutout.mask.uri);
      if (x.cutout.imageUri) out.push(x.cutout.imageUri);
    }
    if (x.beauty?.track) out.push(x.beauty.track.uri);
  };
  for (const c of p.main) {
    out.push(c.uri);
    look(c);
  }
  for (const a of p.audio ?? []) out.push(a.uri);
  for (const o of p.overlays ?? []) {
    if (o.type === 'sticker') out.push(o.uri);
    if (o.type === 'video') {
      out.push(o.uri);
      look(o);
    }
  }
  return out;
}

/** Chọn ảnh và/hoặc video. Trả về [] khi người dùng huỷ. */
export async function pickMedia(
  opts: { images?: boolean; videos?: boolean; max?: number } = {},
): Promise<MediaInput[]> {
  const types: ImagePicker.MediaType[] = [];
  if (opts.videos !== false) types.push('videos');
  if (opts.images !== false) types.push('images');
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: types,
    allowsMultipleSelection: true,
    selectionLimit: opts.max ?? 0,
    orderedSelection: true,
    quality: 1,
    // Giữ nguyên video gốc, không nén lại (nén chậm và giảm chất lượng; xuất file mới nén một lần).
    videoExportPreset: ImagePicker.VideoExportPreset.Passthrough,
  });
  if (res.canceled) return [];
  return res.assets.map((a) => ({
    uri: keep(a.uri, a.fileName),
    kind: a.type === 'video' ? 'video' : 'image',
    durationMs: a.duration ?? null,
    width: a.width,
    height: a.height,
  }));
}

/** Chọn một file nhạc trong máy. */
export async function pickAudio(): Promise<{ uri: string; title: string } | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  return { uri: keep(a.uri, a.name), title: a.name.replace(/\.[^.]+$/, '') };
}

/**
 * Xoá file media không còn dự án nào dùng (gọi sau khi xoá dự án). Luôn cộng thêm mọi file của các dự án đang có
 * (`projectMediaUris`), để không xoá nhầm file của lớp video, giọng đọc hay mặt nạ mà nơi gọi chưa biết tới.
 */
export function deleteUnused(usedUris: Set<string>) {
  try {
    const used = new Set(usedUris);
    for (const p of Object.values(useProjects.getState().byId)) for (const u of projectMediaUris(p)) used.add(u);
    usedUris = used;
    for (const it of mediaDir().list()) {
      if (it instanceof File && !usedUris.has(it.uri)) it.delete();
    }
  } catch {
    // dọn dẹp là việc phụ, lỗi thì bỏ qua
  }
}

/**
 * Chuyển các file của một dự án dựng sẵn (video từ ảnh, mẫu) từ bộ nhớ đệm vào thư mục của app.
 * File đã nằm ngoài bộ nhớ đệm thì giữ nguyên đường dẫn.
 */
export function persistProjectMedia(p: Project): Project {
  const cache = Paths.cache.uri;
  const moved = new Map<string, string>();
  const fix = (uri: string) => {
    if (!uri.startsWith(cache)) return uri;
    const done = moved.get(uri);
    if (done) return done;
    // File expo-asset chép ra (nhạc, ảnh có sẵn) còn được dùng lại ở chỗ khác, nên chép chứ không chuyển.
    const next = /\/ExponentAsset-[^/]*$/.test(uri) ? copyToMedia(uri) : keep(uri);
    moved.set(uri, next);
    return next;
  };
  return {
    ...p,
    main: p.main.map((c) => ({ ...c, uri: fix(c.uri) })),
    audio: p.audio?.map((a) => ({ ...a, uri: fix(a.uri) })),
  };
}
