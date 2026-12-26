/**
 * Viền mặt và hai mắt của đầu mẫu (khung chung của mọi ảnh tóc mặt trước), đo bằng chính máy dò mặt trên máy.
 *
 * Tóc được uốn sao cho viền mặt mẫu trùng viền mặt người dùng, nên hai viền phải theo cùng một quy ước: máy dò mặt
 * đặt đỉnh viền ở giữa trán chứ không ở chân tóc. FRONT_META đo sẵn bằng MediaPipe trên máy dev; trên máy, app đo lại
 * ảnh đầu mẫu bằng ML Kit (cùng máy dò với ảnh người dùng) một lần rồi nhớ, và chỉ dùng số đo đó khi nó hợp lý.
 */
import { FRONT_META } from './data/hair3d';
import { templateFromFace, type TemplateFace, type TemplateMeta } from './lib/template';

let cached: Promise<TemplateMeta> | null = null;

/** Số đo đầu mẫu để uốn tóc: đo bằng ML Kit trên máy (một lần), không được thì dùng FRONT_META. */
export function templateMeta(measure: () => Promise<TemplateFace | null>): Promise<TemplateMeta> {
  cached ??= measure()
    .then((f) => templateFromFace(f, FRONT_META) ?? FRONT_META)
    .catch(() => {
      cached = null;
      return FRONT_META;
    });
  return cached;
}
