import { uid } from '@nam/core';
import type { AspectRatio, TransitionType } from './model';
import { addClips, makeClip, setTransitionAll, type MediaInput } from './ops';
import { useProjects } from '../store/projects';

/** Tỉ lệ khung hợp với file đầu tiên: dọc → 9:16, ngang → 16:9, vuông → 1:1. */
export function guessAspect(m: MediaInput | undefined): AspectRatio {
  if (!m?.width || !m?.height) return '9:16';
  const r = m.width / m.height;
  if (r > 1.15) return '16:9';
  if (r < 0.87) return '9:16';
  return '1:1';
}

/**
 * Tạo dự án từ các file đã chọn và trả về mã dự án để mở màn chỉnh sửa.
 * `photoMs`: độ dài mỗi ảnh; `transition`: chuyển cảnh mặc định giữa các đoạn.
 */
export function createProjectFromMedia(
  media: MediaInput[],
  opts: {
    aspect?: AspectRatio;
    templateId?: string;
    name?: string;
    photoMs?: number;
    transition?: TransitionType;
  } = {},
): string {
  const store = useProjects.getState();
  const base = store.create({
    aspect: opts.aspect ?? guessAspect(media[0]),
    templateId: opts.templateId,
    name: opts.name,
  });
  const now = Date.now();
  let p = addClips(
    base,
    media.map((m) => makeClip(uid(), m, opts.photoMs)),
    now,
  );
  if (opts.transition) p = setTransitionAll(p, opts.transition, 500, now);
  store.put(p);
  return p.id;
}
