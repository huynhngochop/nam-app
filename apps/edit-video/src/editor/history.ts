import { create } from 'zustand';
import type { Project } from './model';
import { useProjects } from '../store/projects';
import { guardAiLabel } from '../ai/projects';

const LIMIT = 50;
/** Các lần sửa liên tiếp cùng `mergeKey` (kéo thanh trượt) trong khoảng này gộp thành một bước hoàn tác. */
const MERGE_MS = 1200;

/** Thứ đang chọn trên timeline hoặc khung xem trước. */
export type SelectionKind = 'clip' | 'text' | 'sticker' | 'effect' | 'audio';
export type Selection = { kind: SelectionKind; id: string } | null;

/**
 * Dự án đang mở trong màn chỉnh sửa, kèm hoàn tác / làm lại (tối đa 50 bước, chỉ giữ tham chiếu nên rất nhẹ).
 * Mỗi thay đổi ghi ngược vào store dự án; store đó gom các lần ghi xuống máy.
 */
type EditorState = {
  project: Project | null;
  past: Project[];
  future: Project[];
  /** Đoạn, chữ, nhãn dán, hiệu ứng hoặc nhạc đang chọn. */
  selected: Selection;
  /** Khoá gộp của lần sửa gần nhất và lúc sửa (gộp bước hoàn tác khi kéo thanh trượt). */
  lastMerge: { key: string; at: number } | null;
  open: (id: string) => boolean;
  close: () => void;
  /**
   * Áp một thao tác thuần (ops.ts). Thao tác không đổi gì thì không ghi lịch sử. `mergeKey`: các lần gọi liên tiếp
   * cùng khoá (ví dụ kéo thanh độ sáng) chỉ thành một bước hoàn tác.
   */
  apply: (f: (p: Project, now: number) => Project, mergeKey?: string) => void;
  undo: () => void;
  redo: () => void;
  select: (s: Selection) => void;
};

export const useEditor = create<EditorState>((set, get) => ({
  project: null,
  past: [],
  future: [],
  selected: null,
  lastMerge: null,
  open: (id) => {
    const p = useProjects.getState().byId[id];
    set({ project: p ?? null, past: [], future: [], selected: null, lastMerge: null });
    return !!p;
  },
  close: () => set({ project: null, past: [], future: [], selected: null, lastMerge: null }),
  apply: (f, mergeKey) => {
    const { project: cur, lastMerge } = get();
    if (!cur) return;
    const at = Date.now();
    // Nhãn “Tạo bằng AI”: không gỡ hay sửa được ở ảnh thay mặt, luôn phủ hết video.
    const next = guardAiLabel(cur, f(cur, at));
    if (next === cur) return;
    const merge = !!mergeKey && lastMerge?.key === mergeKey && at - lastMerge.at < MERGE_MS && get().past.length > 0;
    set((s) => ({
      project: next,
      past: merge ? s.past : [...s.past.slice(-(LIMIT - 1)), cur],
      future: [],
      lastMerge: mergeKey ? { key: mergeKey, at } : null,
    }));
    useProjects.getState().put(next);
  },
  undo: () => {
    const { past, project } = get();
    if (!past.length || !project) return;
    const prev = past[past.length - 1];
    set((s) => ({
      project: prev,
      past: s.past.slice(0, -1),
      future: [project, ...s.future],
      selected: null,
      lastMerge: null,
    }));
    useProjects.getState().put(prev);
  },
  redo: () => {
    const { future, project } = get();
    if (!future.length || !project) return;
    const next = future[0];
    set((s) => ({
      project: next,
      past: [...s.past, project],
      future: s.future.slice(1),
      selected: null,
      lastMerge: null,
    }));
    useProjects.getState().put(next);
  },
  select: (selected) => set({ selected, lastMerge: null }),
}));
