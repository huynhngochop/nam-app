import { create } from 'zustand';
import type { ClipboardItem } from '../editor/ops-round5';

/**
 * Bộ nhớ tạm của trình sửa (B12): một mục, giữ trong lúc app mở, dùng chung cho mọi dự án. Không lưu xuống máy (mục
 * chỉ là JSON vài KB trỏ tới file đã có trong `document/media`).
 */
type State = { item: ClipboardItem | null; set: (item: ClipboardItem | null) => void };

export const useClipboard = create<State>((set) => ({ item: null, set: (item) => set({ item }) }));
