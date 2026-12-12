/**
 * Kho dữ liệu phía khách. Tách hẳn khỏi kho của tiệm (khóa lưu khác) để một máy dùng vai trò nào thì chỉ có
 * dữ liệu của vai trò đó. Khách không cần tài khoản: mỗi tiệm nhận diện khách bằng link riêng tiệm gửi.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { bigKvStorage, uid } from '@nam/core';
import type { Mode } from '../access';
import { useHen } from '../store';
import type { KJournal, KRequest, KShop } from './types';

const YEAR = 365 * 86400000;

type State = {
  hydrated: boolean;
  /** Vai trò máy này chọn ở màn chào. null = chưa chọn. */
  mode: Mode | null;
  profile: { name: string; phone: string; birthday?: string };
  shops: KShop[];
  requests: KRequest[];
  journal: KJournal[];
  setMode: (m: Mode | null) => void;
  setProfile: (p: Partial<State['profile']>) => void;
  addShop: (slug: string, p?: Partial<KShop>) => void;
  patchShop: (slug: string, p: Partial<KShop>) => void;
  removeShop: (slug: string) => void;
  addRequest: (r: KRequest) => void;
  addJournal: (j: Omit<KJournal, 'id' | 'at'> & { at?: number }) => string;
  patchJournal: (id: string, p: Partial<KJournal>) => void;
  removeJournal: (id: string) => void;
};

export const useKhach = create<State>()(
  persist(
    (set) => ({
      hydrated: false,
      mode: null,
      profile: { name: '', phone: '' },
      shops: [],
      requests: [],
      journal: [],
      setMode: (mode) => set({ mode }),
      setProfile: (p) => set((s) => ({ profile: { ...s.profile, ...p } })),
      addShop: (slug, p = {}) =>
        set((s) => {
          const has = s.shops.find((x) => x.slug === slug);
          if (has) return { shops: s.shops.map((x) => (x.slug === slug ? { ...x, ...p } : x)) };
          return { shops: [{ slug, name: p.name ?? slug, favStaff: [], ...p }, ...s.shops] };
        }),
      patchShop: (slug, p) => set((s) => ({ shops: s.shops.map((x) => (x.slug === slug ? { ...x, ...p } : x)) })),
      removeShop: (slug) => set((s) => ({ shops: s.shops.filter((x) => x.slug !== slug) })),
      addRequest: (r) => set((s) => ({ requests: [r, ...s.requests].slice(0, 100) })),
      addJournal: (j) => {
        const id = uid();
        set((s) => ({ journal: [{ ...j, id, at: j.at ?? Date.now() }, ...s.journal] }));
        return id;
      },
      patchJournal: (id, p) => set((s) => ({ journal: s.journal.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
      removeJournal: (id) => set((s) => ({ journal: s.journal.filter((x) => x.id !== id) })),
    }),
    {
      name: 'hen-dep-khach',
      version: 1,
      storage: bigKvStorage<unknown>(),
      partialize: ({ hydrated, ...rest }) => rest as never,
      onRehydrateStorage: () => () => {
        // Yêu cầu đặt cũ hơn 1 năm không cần giữ.
        const cut = Date.now() - YEAR;
        useKhach.setState((s) => ({ hydrated: true, requests: s.requests.filter((r) => r.startAt > cut) }));
      },
    },
  ),
);

/** Vai trò đang dùng: khách chọn trên máy này; máy đã đăng nhập tiệm mà chưa chọn thì là tiệm (bản cũ). */
export function useMode(): { mode: Mode | null; ready: boolean } {
  const chosen = useKhach((s) => s.mode);
  const kReady = useKhach((s) => s.hydrated);
  const signedIn = useHen((s) => !!s.auth);
  const hReady = useHen((s) => s.hydrated);
  return { mode: chosen ?? (signedIn ? 'tiem' : null), ready: kReady && hReady };
}

export const shopOf = (slug?: string | null) => useKhach.getState().shops.find((x) => x.slug === slug);
