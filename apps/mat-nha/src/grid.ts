/**
 * Lưới nhiều ô: quyết định ô nào được mở luồng video thật, ô nào chỉ hiện ảnh chụp làm mới định kỳ,
 * để 9–16 ô không làm máy nóng và hao pin (tài liệu kiến trúc, mục Trình phát).
 */
import type { DeviceInfo } from './native/camkit';
import type { GridSize } from './store';

/** Số bộ giải mã chạy cùng lúc theo cấu hình máy. Máy không báo gì: 4 (an toàn). */
export function decoderBudget(info: DeviceInfo | null | undefined, cellular: boolean): number {
  if (!info) return cellular ? 4 : 6;
  let n = 4;
  if (info.lowRam || info.totalMemMb < 2500) n = 4;
  else if (info.totalMemMb < 4500) n = 6;
  else if (info.totalMemMb < 7000) n = 9;
  else n = 16;
  if (info.maxAvc > 0) n = Math.min(n, Math.max(2, info.maxAvc - 1));
  if (cellular) n = Math.min(n, 4);
  return Math.max(1, n);
}

export function columnsOf(grid: GridSize): number {
  return grid === 1 ? 1 : grid === 4 ? 2 : grid === 9 ? 3 : 4;
}

export function pagesOf(count: number, grid: GridSize): number {
  return Math.max(1, Math.ceil(count / grid));
}

/**
 * Ô nào phát thật: các ô của trang đang xem, tối đa `budget` ô, ưu tiên ô đang có sự kiện rồi theo thứ tự.
 * Trả chỉ số (trong toàn danh sách) của ô được phát.
 */
export function liveTiles(opts: {
  count: number;
  grid: GridSize;
  page: number;
  budget: number;
  /** Chỉ số ô đang có sự kiện (ưu tiên phát). */
  hot?: number[];
  /** App ở nền / màn khoá: không phát gì. */
  paused?: boolean;
}): Set<number> {
  const out = new Set<number>();
  if (opts.paused || opts.count === 0) return out;
  const start = Math.max(0, Math.min(opts.page, pagesOf(opts.count, opts.grid) - 1)) * opts.grid;
  const end = Math.min(opts.count, start + opts.grid);
  const onPage = Array.from({ length: end - start }, (_, i) => start + i);
  const hot = (opts.hot ?? []).filter((i) => i >= start && i < end);
  for (const i of [...hot, ...onPage]) {
    if (out.size >= opts.budget) break;
    out.add(i);
  }
  return out;
}

/** Chọn luồng: lưới dùng luồng phụ, một ô to dùng luồng chính (trừ khi tiết kiệm dữ liệu trên 4G). */
export function qualityFor(grid: GridSize, cellular: boolean, saver: 'auto' | 'on' | 'off'): 'main' | 'sub' {
  if (saver === 'on') return 'sub';
  if (grid === 1) return cellular && saver === 'auto' ? 'sub' : 'main';
  return 'sub';
}

/** Thời gian chờ trước khi thử kết nối lại: 1, 2, 4, 8, 16, 30, 30… giây. */
export function backoffMs(attempt: number): number {
  return Math.min(30_000, 1000 * 2 ** Math.max(0, attempt));
}
