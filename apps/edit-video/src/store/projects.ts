import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { bigKvStorage, kvStorage, uid } from '@nam/core';
import type { ThemePref } from '@nam/ui';
import type { AspectRatio, ExportHeight, Project } from '../editor/model';
import { defaultName, newProject, rename as renameProject } from '../editor/ops';
import { pushRecent, toggleId } from '../features/template-use/prefs';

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
  /** Đổi tên (đợt 2). Tên rỗng hoặc trùng thì không đổi. */
  rename: (id: string, name: string) => void;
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
      rename: (id, name) => {
        const src = get().byId[id];
        if (!src) return;
        const p = renameProject(src, name, Date.now());
        // Đổi tên không đẩy dự án lên đầu danh sách.
        if (p !== src) set((s) => ({ byId: { ...s.byId, [id]: p } }));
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
  /** Hết hạn quyền lợi mở bằng quảng cáo có thưởng (ms, giờ máy). 0 = chưa mở. */
  perksUntil: number;
  /** Số video đã xuất xong (để bỏ qua quảng cáo xen kẽ ở những lần đầu). */
  exportsDone: number;
  /** Lần cuối hiện quảng cáo xen kẽ (ms). */
  lastInterstitialAt: number;
  setPerksUntil: (ms: number) => void;
  countExport: () => void;
  markInterstitial: (ms: number) => void;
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
      perksUntil: 0,
      exportsDone: 0,
      lastInterstitialAt: 0,
      setPerksUntil: (perksUntil) => set({ perksUntil }),
      countExport: () => set((s) => ({ exportsDone: s.exportsDone + 1 })),
      markInterstitial: (lastInterstitialAt) => set({ lastInterstitialAt }),
    }),
    {
      name: 'ev-settings',
      version: 1,
      storage: kvStorage,
      partialize: (s) => ({
        theme: s.theme,
        exportHeight: s.exportHeight,
        perksUntil: s.perksUntil,
        exportsDone: s.exportsDone,
        lastInterstitialAt: s.lastInterstitialAt,
      }),
      onRehydrateStorage: () => () => useSettings.setState({ hydrated: true }),
    },
  ),
);

/* ------------------------------------------------------------------ Mẫu yêu thích, mẫu mới dùng (đợt 2) */

type TemplatePrefsState = {
  hydrated: boolean;
  /** Mã mẫu yêu thích, mới thêm trước. */
  favourites: string[];
  /** Mã mẫu đã áp gần đây, mới nhất trước. */
  recent: string[];
  toggleFavourite: (id: string) => void;
  markUsed: (id: string) => void;
};

export const useTemplatePrefs = create<TemplatePrefsState>()(
  persist(
    (set) => ({
      hydrated: false,
      favourites: [],
      recent: [],
      toggleFavourite: (id) => set((s) => ({ favourites: toggleId(s.favourites, id) })),
      markUsed: (id) => set((s) => ({ recent: pushRecent(s.recent, id) })),
    }),
    {
      name: 'ev-template-prefs',
      version: 1,
      storage: kvStorage,
      partialize: (s) => ({ favourites: s.favourites, recent: s.recent }),
      onRehydrateStorage: () => () => useTemplatePrefs.setState({ hydrated: true }),
    },
  ),
);
