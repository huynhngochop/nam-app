import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { kvStorage, quotaUse, type DailyQuota } from '@nam/core';
import type { ThemePref } from '@nam/ui';
import type { FaceShape, Pt } from './lib/face';
import type { SkinDepth, Undertone } from './lib/skin';
import type { Gender, Length, Occasion, Texture } from './data/styles';
import { NO_ADJUST, type Adjust } from './lib/transform';

/** Ảnh chân dung đã phân tích. Ảnh và mặt nạ được chép vào thư mục riêng của app (không phải bộ nhớ đệm). */
export type Portrait = {
  photo: string;
  mask: string;
  w: number;
  h: number;
  /** Viền mặt phẳng x,y,... dùng để vẽ lại mặt đè lên lớp tóc sau. */
  contour: number[];
  /** 6 điểm neo trên mặt (đỉnh trán, 2 thái dương, 2 góc hàm, cằm). */
  anchors: Pt[] | null;
  /** Tâm hai mắt, để khớp ảnh tóc thật (lưới uốn). Ảnh phân tích bằng bản cũ không có. */
  eyes?: [Pt, Pt] | null;
  /** Màu da trung bình, để cân ánh sáng ảnh tóc thật. */
  skinRgb?: [number, number, number] | null;
  box: [number, number, number, number] | null;
  hairLum: number;
  /** Màu tóc trung bình (để tô hình tóc tạm khi chưa chọn màu). */
  hairRgb: [number, number, number] | null;
  hairLevel: number | null;
  hairArea: number;
  /** Mặt nghiêng quá (độ), để nhắc chụp lại. */
  yaw: number;
  at: number;
};

export type FaceInfo = { shape: FaceShape; second: FaceShape; confidence: number; manual: boolean };
export type SkinInfo = { depth: SkinDepth; undertone: Undertone; confidence: number; manual: boolean };

export type Look = {
  id: string;
  uri: string;
  styleId: string | null;
  colorId: string | null;
  strength: number;
  at: number;
  ai?: boolean;
};

export type TryState = { styleId: string | null; colorId: string | null; strength: number; adjust: Adjust };

type State = {
  hydrated: boolean;
  theme: ThemePref;
  onboarded: boolean;
  gender: Gender | 'all';
  length: Length | null;
  texture: Texture | null;
  care: 1 | 2 | 3 | null;
  occasion: Occasion | null;
  portrait: Portrait | null;
  face: FaceInfo | null;
  skin: SkinInfo | null;
  tryState: TryState;
  looks: Look[];
  /** Đồng ý gửi ảnh cho chế độ Ảnh AI (thời điểm). Rút lại được trong Cài đặt. */
  aiConsent: number | null;
  aiQuota?: DailyQuota;
  /** Gói Pro (chưa bán: giá PRICE_* để trống). */
  pro: boolean;
  setTheme: (t: ThemePref) => void;
  finishOnboarding: (p: { gender: Gender | 'all'; length: Length | null; texture: Texture | null }) => void;
  setPrefs: (p: Partial<Pick<State, 'gender' | 'length' | 'texture' | 'care' | 'occasion'>>) => void;
  setAnalysis: (p: Portrait, face: FaceInfo | null, skin: SkinInfo | null) => void;
  setFace: (f: FaceInfo) => void;
  setSkin: (s: SkinInfo) => void;
  setTry: (t: Partial<TryState>) => void;
  addLook: (l: Look) => void;
  removeLooks: (ids: string[]) => void;
  setAiConsent: (on: boolean) => void;
  consumeAi: () => void;
  wipe: () => void;
};

const DEFAULTS = {
  theme: 'system' as ThemePref,
  onboarded: false,
  gender: 'f' as Gender | 'all',
  length: null,
  texture: null,
  care: null,
  occasion: null,
  portrait: null,
  face: null,
  skin: null,
  tryState: { styleId: null, colorId: null, strength: 0.8, adjust: NO_ADJUST },
  looks: [] as Look[],
  aiConsent: null,
  aiQuota: undefined,
  pro: false,
};

export const useHair = create<State>()(
  persist(
    (set) => ({
      hydrated: false,
      ...DEFAULTS,
      setTheme: (theme) => set({ theme }),
      finishOnboarding: (p) => set({ ...p, onboarded: true }),
      setPrefs: (p) => set(p),
      setAnalysis: (portrait, face, skin) =>
        set((s) => ({
          portrait,
          face: s.face?.manual && !face ? s.face : face,
          skin: skin ?? s.skin,
          tryState: { ...s.tryState, adjust: NO_ADJUST },
        })),
      setFace: (face) => set({ face }),
      setSkin: (skin) => set({ skin }),
      setTry: (t) => set((s) => ({ tryState: { ...s.tryState, ...t } })),
      addLook: (l) => set((s) => ({ looks: [l, ...s.looks].slice(0, 300) })),
      removeLooks: (ids) => set((s) => ({ looks: s.looks.filter((l) => !ids.includes(l.id)) })),
      setAiConsent: (on) => set({ aiConsent: on ? Date.now() : null }),
      consumeAi: () => set((s) => ({ aiQuota: quotaUse(s.aiQuota) })),
      wipe: () => set((s) => ({ ...DEFAULTS, onboarded: s.onboarded, theme: s.theme, gender: s.gender })),
    }),
    {
      name: 'hair-style',
      storage: kvStorage,
      version: 1,
      partialize: ({ hydrated, ...rest }) =>
        Object.fromEntries(Object.entries(rest).filter(([, v]) => typeof v !== 'function')) as never,
      onRehydrateStorage: () => () => useHair.setState({ hydrated: true }),
    },
  ),
);
