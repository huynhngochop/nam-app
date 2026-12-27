import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { kvStorage, quotaUse, uid, type DailyQuota } from '@nam/core';
import { remove } from './files';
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
  /** Ảnh Ảnh như thật: ảnh gốc đã cắt (cùng khung) để giữ xem trước/sau. */
  before?: string;
  /** Rộng / cao của ảnh (ảnh Ảnh như thật vuông hoặc 3:4). Thiếu thì 0,8. */
  ratio?: number;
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
  /** Đồng ý gửi ảnh cho chế độ Ảnh như thật (thời điểm). Rút lại được trong Cài đặt. */
  aiConsent: number | null;
  aiQuota?: DailyQuota;
  /** Mã ngẫu nhiên của lần cài app, chỉ để máy chủ AI đếm lượt (không phải mã máy). Xoá dữ liệu là đổi mã. */
  aiId: string | null;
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
  ensureAiId: () => string;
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
  aiId: null as string | null,
  pro: false,
};

function dropFiles(l: Look) {
  remove(l.uri);
  remove(l.before);
}

export const useHair = create<State>()(
  persist(
    (set, get) => ({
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
      // Đổi kiểu thì bỏ phần chỉnh tay của kiểu cũ (dời, phóng, xoay), trừ khi truyền adjust mới.
      setTry: (t) =>
        set((s) => {
          const changed = t.styleId !== undefined && t.styleId !== s.tryState.styleId && !t.adjust;
          return { tryState: { ...s.tryState, ...t, ...(changed ? { adjust: NO_ADJUST } : {}) } };
        }),
      addLook: (l) =>
        set((s) => {
          const all = [l, ...s.looks];
          // Giữ 300 ảnh mới nhất; ảnh cũ hơn xoá cả tệp khỏi máy.
          all.slice(300).forEach(dropFiles);
          return { looks: all.slice(0, 300) };
        }),
      removeLooks: (ids) =>
        set((s) => {
          s.looks.filter((l) => ids.includes(l.id)).forEach(dropFiles);
          return { looks: s.looks.filter((l) => !ids.includes(l.id)) };
        }),
      setAiConsent: (on) => set({ aiConsent: on ? Date.now() : null }),
      consumeAi: () => set((s) => ({ aiQuota: quotaUse(s.aiQuota) })),
      ensureAiId: () => {
        const have = get().aiId;
        if (have) return have;
        const id = `hs-${uid()}`;
        set({ aiId: id });
        return id;
      },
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
