import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { bigKvStorage, kvStorage, uid } from '@nam/core';
import type { ThemePref } from '@nam/ui';
import type { AspectRatio, ExportHeight, Project } from '../editor/model';
import { defaultName, newProject } from '../editor/ops';

/**
 * Dự án lưu trên máy (SQLite key-value, gom nhiều lần ghi). Mỗi dự án là JSON nhỏ vài KB: chỉ có đường dẫn file
 * và tham số, không chứa ảnh hay video.
 */
type ProjectsState = {
  hydrated: boolean;
  byId: Record<string, Project>;
  /** Thứ tự mới sửa gần nhất trước. */
  order: string[];
  create: (opts?: { name?: string; aspect?: AspectRatio; templateId?: string }) => Project;
  put: (p: Project) => void;
  remove: (id: string) => void;
  duplicate: (id: string) => Project | null;
};

const front = (order: string[], id: string) => [id, ...order.filter((x) => x !== id)];

export const useProjects = create<ProjectsState>()(
  persist(
    (set, get) => ({
      hydrated: false,
      byId: {},
      order: [],
      create: (opts) => {
        const now = Date.now();
        const base = newProject(uid(), opts?.name ?? defaultName(new Date(now)), now, opts?.aspect);
        const p: Project = opts?.templateId ? { ...base, meta: { templateId: opts.templateId } } : base;
        set((s) => ({ byId: { ...s.byId, [p.id]: p }, order: front(s.order, p.id) }));
        return p;
      },
      put: (p) => set((s) => ({ byId: { ...s.byId, [p.id]: p }, order: front(s.order, p.id) })),
      remove: (id) =>
        set((s) => {
          const byId = { ...s.byId };
          delete byId[id];
          return { byId, order: s.order.filter((x) => x !== id) };
        }),
      duplicate: (id) => {
        const src = get().byId[id];
        if (!src) return null;
        const now = Date.now();
        const p: Project = {
          ...src,
          id: uid(),
          name: `${src.name ?? 'Dự án'} (bản sao)`,
          createdAt: now,
          updatedAt: now,
        };
        set((s) => ({ byId: { ...s.byId, [p.id]: p }, order: front(s.order, p.id) }));
        return p;
      },
    }),
    {
      name: 'ev-projects',
      version: 1,
      storage: bigKvStorage<Pick<ProjectsState, 'byId' | 'order'>>(),
      partialize: (s) => ({ byId: s.byId, order: s.order }),
      onRehydrateStorage: () => () => useProjects.setState({ hydrated: true }),
    },
  ),
);

/** Danh sách dự án theo thứ tự (cache theo tham chiếu để FlashList không dựng lại khi không đổi). */
let lastOrder: string[] | null = null;
let lastById: Record<string, Project> | null = null;
let lastList: Project[] = [];
export function selectProjectList(s: ProjectsState): Project[] {
  if (s.order === lastOrder && s.byId === lastById) return lastList;
  lastOrder = s.order;
  lastById = s.byId;
  lastList = s.order.map((id) => s.byId[id]).filter(Boolean);
  return lastList;
}

/* ------------------------------------------------------------------ Cài đặt */

type SettingsState = {
  hydrated: boolean;
  theme: ThemePref;
  exportHeight: ExportHeight;
  setTheme: (t: ThemePref) => void;
  setExportHeight: (h: ExportHeight) => void;
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      hydrated: false,
      // App dựng video: mặc định nền tối để màu video hiện đúng.
      theme: 'dark',
      exportHeight: 1080,
      setTheme: (theme) => set({ theme }),
      setExportHeight: (exportHeight) => set({ exportHeight }),
    }),
    {
      name: 'ev-settings',
      version: 1,
      storage: kvStorage,
      partialize: (s) => ({ theme: s.theme, exportHeight: s.exportHeight }),
      onRehydrateStorage: () => () => useSettings.setState({ hydrated: true }),
    },
  ),
);
