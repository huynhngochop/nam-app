/**
 * Mô hình dự án của giao diện = đúng kiểu `Project` của bộ máy video (`src/engine/types.ts`, phần B).
 * Giao diện, mẫu (C) và video từ ảnh (D) cùng lưu một dạng JSON, nên không cần đổi qua lại khi xem trước hay xuất.
 *
 * Phần riêng của giao diện nằm trong `project.meta` (engine không đọc): xem `ProjectMeta`.
 */
import type { AspectRatio, Project } from '../engine/types';

export type {
  AspectRatio,
  AudioClip,
  CanvasBackground,
  ImageClip,
  MainClip,
  Overlay,
  Project,
  TextAnimationType,
  TextOverlay,
  TextStyle,
  TransitionType,
  VideoClip,
} from '../engine/types';

/** Tỉ lệ khung giao diện cho chọn (engine nhận thêm 3:4, 4:3 nhưng màn hình chọn giữ gọn). */
export const ASPECTS: AspectRatio[] = ['9:16', '16:9', '1:1', '4:5'];

export type MediaKind = 'video' | 'image';

/** Thông tin giao diện gắn vào dự án. */
export type ProjectMeta = {
  /** Mẫu đã dùng để tạo dự án. */
  templateId?: string;
  /** Độ dài file gốc của từng video (ms) để giới hạn khi kéo cắt. Khoá là URI. */
  sources?: Record<string, number>;
  /** Tên bài nhạc để hiện trên timeline. Khoá là id của AudioClip. */
  audioTitles?: Record<string, string>;
  /** Đợt 3. Tỉ lệ rộng/cao của file gốc (lớp video chồng), để vẽ khung chọn đúng hình. Khoá là URI. */
  aspects?: Record<string, number>;
};

export function metaOf(p: Project): ProjectMeta {
  return (p.meta ?? {}) as ProjectMeta;
}

/** Cạnh ngắn của video xuất (720p hoặc 1080p theo kế hoạch MVP). */
export type ExportHeight = 720 | 1080;
