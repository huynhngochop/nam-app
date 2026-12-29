import { useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { kvStorage, uid } from '@nam/core';
import type { ThemePref } from '@nam/ui';
import type { Camera, CloudAccount, EventKind, Site } from './types';

export type GridSize = 1 | 4 | 9 | 16;
export type SecurityMode = 'home' | 'away' | 'sleep';
export type DataSaver = 'auto' | 'on' | 'off';

/** Giới hạn bản miễn phí (docs: tài liệu kiến trúc, mục Kiếm tiền). */
export const FREE = { cameras: 9, sites: 1, members: 1 } as const;
export const PRO = { cameras: 32 } as const;

export type QuietHours = { on: boolean; from: string; to: string };

type State = {
  hydrated: boolean;
  onboarded: boolean;
  theme: ThemePref;
  appLock: boolean;
  dataSaver: DataSaver;
  grid: GridSize;
  siteId: string;
  group: string | null;
  sites: Site[];
  cameras: Camera[];
  accounts: CloudAccount[];
  pro: boolean;
  mode: SecurityMode;
  /** Loại sự kiện được báo bằng thông báo, theo chế độ. */
  alertKinds: Record<SecurityMode, EventKind[]>;
  quiet: QuietHours;
  /** Máy này đang là Hub. */
  hubOn: boolean;
  /** Gửi ảnh sự kiện lên máy chủ để AI gắn nhãn (mặc định tắt). */
  aiLabels: boolean;
  /** Tóm tắt buổi sáng. */
  digestOn: boolean;
  /** Nhận diện người quen: tắt mặc định, chưa làm (dữ liệu sinh trắc học nhạy cảm). */
  pipOnLeave: boolean;
  /** Ngày (dateKey) đã gửi tóm tắt buổi sáng, để không gửi hai lần. */
  digestDay: string | null;
  setDigestDay: (d: string) => void;
  finishOnboarding: () => void;
  setTheme: (t: ThemePref) => void;
  setAppLock: (v: boolean) => void;
  setDataSaver: (v: DataSaver) => void;
  setGrid: (g: GridSize) => void;
  setSite: (id: string) => void;
  setGroup: (g: string | null) => void;
  addSite: (name: string) => string;
  renameSite: (id: string, name: string) => void;
  removeSite: (id: string) => void;
  addCameras: (cams: Omit<Camera, 'order' | 'createdAt'>[]) => void;
  updateCamera: (id: string, patch: Partial<Camera>) => void;
  removeCamera: (id: string) => void;
  moveCamera: (id: string, dir: -1 | 1) => void;
  addAccount: (a: Omit<CloudAccount, 'id' | 'createdAt'>) => string;
  removeAccount: (id: string) => void;
  setPro: (v: boolean) => void;
  setMode: (m: SecurityMode) => void;
  toggleAlertKind: (m: SecurityMode, k: EventKind) => void;
  setQuiet: (q: Partial<QuietHours>) => void;
  setHubOn: (v: boolean) => void;
  setAiLabels: (v: boolean) => void;
  setDigestOn: (v: boolean) => void;
  setPipOnLeave: (v: boolean) => void;
  wipe: () => void;
};

const firstSite = (): Site => ({ id: 'home', name: 'Nhà của tôi', createdAt: Date.now() });

const DEFAULTS = {
  onboarded: false,
  theme: 'dark' as ThemePref,
  appLock: false,
  dataSaver: 'auto' as DataSaver,
  grid: 4 as GridSize,
  siteId: 'home',
  group: null as string | null,
  sites: [] as Site[],
  cameras: [] as Camera[],
  accounts: [] as CloudAccount[],
  pro: false,
  mode: 'home' as SecurityMode,
  alertKinds: {
    home: ['person', 'package', 'tamper', 'offline'],
    away: ['person', 'vehicle', 'package', 'animal', 'motion', 'sound', 'tamper', 'line', 'offline'],
    sleep: ['person', 'vehicle', 'tamper', 'line', 'sound', 'offline'],
  } as Record<SecurityMode, EventKind[]>,
  quiet: { on: false, from: '23:00', to: '06:00' } as QuietHours,
  hubOn: false,
  aiLabels: false,
  digestOn: true,
  pipOnLeave: true,
  digestDay: null as string | null,
};

export const useMN = create<State>()(
  persist(
    (set, get) => ({
      hydrated: false,
      ...DEFAULTS,
      sites: [firstSite()],
      finishOnboarding: () => set({ onboarded: true }),
      setTheme: (theme) => set({ theme }),
      setAppLock: (appLock) => set({ appLock }),
      setDataSaver: (dataSaver) => set({ dataSaver }),
      setGrid: (grid) => set({ grid }),
      setSite: (siteId) => set({ siteId, group: null }),
      setGroup: (group) => set({ group }),
      addSite: (name) => {
        const id = uid();
        set((s) => ({ sites: [...s.sites, { id, name: name.trim() || 'Địa điểm mới', createdAt: Date.now() }] }));
        return id;
      },
      renameSite: (id, name) =>
        set((s) => ({ sites: s.sites.map((x) => (x.id === id ? { ...x, name: name.trim() || x.name } : x)) })),
      removeSite: (id) =>
        set((s) => {
          if (s.sites.length <= 1) return s;
          const sites = s.sites.filter((x) => x.id !== id);
          return {
            sites,
            cameras: s.cameras.filter((c) => c.siteId !== id),
            siteId: s.siteId === id ? sites[0].id : s.siteId,
          };
        }),
      addCameras: (cams) =>
        set((s) => {
          let order = s.cameras.reduce((m, c) => Math.max(m, c.order), -1);
          const now = Date.now();
          const added = cams.map((c) => ({ ...c, order: ++order, createdAt: now }) as Camera);
          return { cameras: [...s.cameras, ...added] };
        }),
      updateCamera: (id, patch) =>
        set((s) => ({ cameras: s.cameras.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
      removeCamera: (id) => set((s) => ({ cameras: s.cameras.filter((c) => c.id !== id) })),
      moveCamera: (id, dir) =>
        set((s) => {
          const list = sortCams(s.cameras.filter((c) => c.siteId === get().siteId));
          const i = list.findIndex((c) => c.id === id);
          const j = i + dir;
          if (i < 0 || j < 0 || j >= list.length) return s;
          const a = list[i];
          const b = list[j];
          return {
            cameras: s.cameras.map((c) =>
              c.id === a.id ? { ...c, order: b.order } : c.id === b.id ? { ...c, order: a.order } : c,
            ),
          };
        }),
      addAccount: (a) => {
        const id = uid();
        set((s) => ({ accounts: [...s.accounts, { ...a, id, createdAt: Date.now() }] }));
        return id;
      },
      removeAccount: (id) =>
        set((s) => ({
          accounts: s.accounts.filter((a) => a.id !== id),
          cameras: s.cameras.filter((c) => c.cloud?.account !== id),
        })),
      setPro: (pro) => set({ pro }),
      setMode: (mode) => set({ mode }),
      toggleAlertKind: (m, k) =>
        set((s) => {
          const cur = s.alertKinds[m];
          return {
            alertKinds: { ...s.alertKinds, [m]: cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k] },
          };
        }),
      setQuiet: (q) => set((s) => ({ quiet: { ...s.quiet, ...q } })),
      setHubOn: (hubOn) => set({ hubOn }),
      setAiLabels: (aiLabels) => set({ aiLabels }),
      setDigestOn: (digestOn) => set({ digestOn }),
      setPipOnLeave: (pipOnLeave) => set({ pipOnLeave }),
      setDigestDay: (digestDay) => set({ digestDay }),
      // Giữ gói Pro đã mua; phần còn lại về mặc định. Mật khẩu, sự kiện, tệp: xem src/wipe.ts.
      wipe: () => set((s) => ({ ...DEFAULTS, sites: [firstSite()], onboarded: true, pro: s.pro })),
    }),
    {
      name: 'mat-nha',
      storage: kvStorage,
      version: 1,
      partialize: ({ hydrated, ...rest }) =>
        Object.fromEntries(Object.entries(rest).filter(([, v]) => typeof v !== 'function')) as never,
      onRehydrateStorage: () => () => {
        const s = useMN.getState();
        const patch: Partial<State> = { hydrated: true };
        if (!s.sites.length) patch.sites = [firstSite()];
        const sites = patch.sites ?? s.sites;
        if (!sites.some((x) => x.id === s.siteId)) patch.siteId = sites[0].id;
        useMN.setState(patch);
      },
    },
  ),
);

export function sortCams(list: Camera[]): Camera[] {
  return [...list].sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
}

export const cameraLimit = (pro: boolean) => (pro ? PRO.cameras : FREE.cameras);
export const siteLimit = (pro: boolean) => (pro ? 50 : FREE.sites);

/** Còn thêm được bao nhiêu camera. */
export function camerasLeft(s: Pick<State, 'pro' | 'cameras'>) {
  return Math.max(0, cameraLimit(s.pro) - s.cameras.length);
}

export function useSiteCameras(): Camera[] {
  const cams = useMN((s) => s.cameras);
  const siteId = useMN((s) => s.siteId);
  return useMemo(() => sortCams(cams.filter((c) => c.siteId === siteId)), [cams, siteId]);
}

export const cameraById = (id: string) => useMN.getState().cameras.find((c) => c.id === id);

/** Nhóm (Trong nhà, Sân & cổng…) của địa điểm đang chọn, kèm số camera. */
export function groupsOf(cams: Camera[]): { name: string; count: number }[] {
  const map = new Map<string, number>();
  for (const c of cams) if (c.group) map.set(c.group, (map.get(c.group) ?? 0) + 1);
  return [...map.entries()].map(([name, count]) => ({ name, count }));
}
