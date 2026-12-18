import { create } from 'zustand';
import type { Project } from './model';
import { useProjects } from '../store/projects';

const LIMIT = 50;

/**
 * Dự án đang mở trong màn chỉnh sửa, kèm hoàn tác / làm lại (tối đa 50 bước, chỉ giữ tham chiếu nên rất nhẹ).
 * Mỗi thay đổi ghi ngược vào store dự án; store đó gom các lần ghi xuống máy.
 */
type EditorState = {
  project: Project | null;
  past: Project[];
  future: Project[];
  /** Đoạn, chữ hoặc nhạc đang chọn trên timeline. */
  selected: { kind: 'clip' | 'text' | 'audio'; id: string } | null;
  open: (id: string) => boolean;
  close: () => void;
  /** Áp một thao tác thuần (ops.ts). Thao tác không đổi gì thì không ghi lịch sử. */
  apply: (f: (p: Project, now: number) => Project) => void;
  undo: () => void;
  redo: () => void;
  select: (s: EditorState['selected']) => void;
};

export const useEditor = create<EditorState>((set, get) => ({
  project: null,
  past: [],
  future: [],
  selected: null,
  open: (id) => {
    const p = useProjects.getState().byId[id];
    set({ project: p ?? null, past: [], future: [], selected: null });
    return !!p;
  },
  close: () => set({ project: null, past: [], future: [], selected: null }),
  apply: (f) => {
    const cur = get().project;
    if (!cur) return;
    const next = f(cur, Date.now());
    if (next === cur) return;
    set((s) => ({ project: next, past: [...s.past.slice(-(LIMIT - 1)), cur], future: [] }));
    useProjects.getState().put(next);
  },
  undo: () => {
    const { past, project } = get();
    if (!past.length || !project) return;
    const prev = past[past.length - 1];
    set((s) => ({ project: prev, past: s.past.slice(0, -1), future: [project, ...s.future], selected: null }));
    useProjects.getState().put(prev);
  },
  redo: () => {
    const { future, project } = get();
    if (!future.length || !project) return;
    const next = future[0];
    set((s) => ({ project: next, past: [...s.past, project], future: s.future.slice(1), selected: null }));
    useProjects.getState().put(next);
  },
  select: (selected) => set({ selected }),
}));
