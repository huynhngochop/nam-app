/**
 * Dải ô của mẫu khi "Dùng mẫu": mỗi ô của mẫu cần đúng một ảnh hoặc video. Hàm thuần (không React Native), có test.
 * Mảng có đúng N phần tử, ô trống là null. Mọi hàm trả mảng mới, không sửa mảng cũ.
 */
import type { MediaInput } from '../../editor/ops';

export type SlotFill = (MediaInput | null)[];

export function emptySlots(n: number): SlotFill {
  return Array.from({ length: Math.max(0, Math.floor(n)) }, () => null);
}

export function filledCount(s: SlotFill): number {
  let n = 0;
  for (const x of s) if (x) n++;
  return n;
}

export function isComplete(s: SlotFill): boolean {
  return s.length > 0 && s.every(Boolean);
}

/** Ô trống đầu tiên tính từ `from` (vòng lại đầu dải); -1 nếu đã đầy. */
export function firstEmpty(s: SlotFill, from = 0): number {
  const n = s.length;
  for (let k = 0; k < n; k++) {
    const i = (Math.max(0, from) + k) % n;
    if (!s[i]) return i;
  }
  return -1;
}

/** Đặt các file vừa chọn vào các ô trống, bắt đầu từ ô `from`. File thừa bị bỏ (trả về `used` để báo). */
export function fillSlots(s: SlotFill, picked: readonly MediaInput[], from = 0): { slots: SlotFill; used: number } {
  const out = s.slice();
  let used = 0;
  let at = from;
  for (const m of picked) {
    const i = firstEmpty(out, at);
    if (i < 0) break;
    out[i] = m;
    used++;
    at = i + 1;
  }
  return { slots: out, used };
}

/** Thay file ở một ô (ô đã có hay trống đều được). */
export function replaceSlot(s: SlotFill, i: number, m: MediaInput): SlotFill {
  if (i < 0 || i >= s.length) return s;
  const out = s.slice();
  out[i] = m;
  return out;
}

export function clearSlot(s: SlotFill, i: number): SlotFill {
  if (i < 0 || i >= s.length || !s[i]) return s;
  const out = s.slice();
  out[i] = null;
  return out;
}

/** Đổi chỗ hai ô (chạm ô này rồi chạm ô kia). */
export function swapSlots(s: SlotFill, i: number, j: number): SlotFill {
  if (i === j || i < 0 || j < 0 || i >= s.length || j >= s.length) return s;
  const out = s.slice();
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/** Dời một ô sang vị trí mới, các ô giữa lùi theo (nút ‹ › trên ô). */
export function moveSlot(s: SlotFill, from: number, to: number): SlotFill {
  if (from === to || from < 0 || to < 0 || from >= s.length || to >= s.length) return s;
  const out = s.slice();
  const [x] = out.splice(from, 1);
  out.splice(to, 0, x);
  return out;
}

/** Danh sách file theo thứ tự ô, chỉ khi đã đủ (để truyền cho applyTemplate). */
export function slotMedia(s: SlotFill): MediaInput[] | null {
  return isComplete(s) ? (s as MediaInput[]) : null;
}
