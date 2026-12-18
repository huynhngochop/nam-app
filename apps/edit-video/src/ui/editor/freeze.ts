/**
 * Lấy một khung hình của đoạn để dừng hình. Video: hỏi bộ máy ảnh ở đúng thời điểm (gần độ phân giải gốc, tối đa
 * 1920 px) rồi chép vào thư mục media của app, vì bộ nhớ đệm của bộ máy có thể bị xoá. Ảnh: dùng luôn file ảnh.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { uid } from '@nam/core';
import { VideoEngineError, engineAvailable, probe, sourceTimeMs, thumbnails } from '../../engine';
import type { MainClip } from '../../engine/types';

function keepCopy(uri: string): string {
  try {
    const dir = new Directory(Paths.document, 'media');
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    const dst = new File(dir, `${uid()}.jpg`);
    new File(uri).copy(dst);
    return dst.uri;
  } catch {
    return uri;
  }
}

/** URI ảnh của khung hình tại `offsetMs` (tính trên timeline của đoạn). Ném VideoEngineError khi không lấy được. */
export async function grabFrame(clip: MainClip, offsetMs: number): Promise<string> {
  if (clip.type === 'image') return clip.uri;
  if (!engineAvailable) throw new VideoEngineError('UNAVAILABLE', 'Bộ máy video chưa có');
  const info = await probe(clip.uri).catch(() => null);
  const height = Math.min(1920, Math.max(480, info?.height ?? 1080));
  const [frame] = await thumbnails({ uri: clip.uri, timesMs: [sourceTimeMs(clip, offsetMs)], height });
  if (!frame?.uri) throw new VideoEngineError('UNKNOWN', 'Không có khung hình');
  return keepCopy(frame.uri);
}
