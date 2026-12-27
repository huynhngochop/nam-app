import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { kvStorage } from '@nam/core';
import type { UserTemplate } from '../templates/user';

/** Mẫu do người dùng tạo, lưu trên máy (vài KB mỗi mẫu, không chứa ảnh/video). Mới nhất ở đầu. */
type State = {
  hydrated: boolean;
  list: UserTemplate[];
  add: (t: UserTemplate) => void;
  remove: (id: string) => void;
  rename: (id: string, name: string) => void;
};

export const MAX_USER_TEMPLATES = 100;

export const useUserTemplates = create<State>()(
  persist(
    (set) => ({
      hydrated: false,
      list: [],
      add: (t) => set((s) => ({ list: [t, ...s.list.filter((x) => x.id !== t.id)].slice(0, MAX_USER_TEMPLATES) })),
      remove: (id) => set((s) => ({ list: s.list.filter((x) => x.id !== id) })),
      rename: (id, name) => {
        const n = name.trim().slice(0, 60);
        if (!n) return;
        set((s) => ({ list: s.list.map((x) => (x.id === id ? { ...x, name: n } : x)) }));
      },
    }),
    {
      name: 'ev-user-templates',
      version: 1,
      storage: kvStorage,
      partialize: (s) => ({ list: s.list }),
      onRehydrateStorage: () => () => useUserTemplates.setState({ hydrated: true }),
    },
  ),
);
