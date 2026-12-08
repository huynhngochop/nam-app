import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { bigKvStorage, dateKey } from '@nam/core';
import type { AgeBand, ValueId } from './content/types';

/** Mỗi app trẻ em cài riêng nên dùng chung tên kho "kids" mà không đụng nhau. */
export type Clip = { uri: string; at: number; prompt: string };

type State = {
  hydrated: boolean;
  onboarded: boolean;
  childName: string;
  avatar: string;
  band: AgeBand;
  isPro: boolean;
  /** Lần cuối Google Play xác nhận còn gói Pro (ms). 0 = chưa từng. */
  proCheckedAt: number;
  /** Số lượt Mic Dũng Cảm đã dùng (tổng cộng, không hồi lại). */
  micUsed: number;
  /** Số lần đã vào chơi trò chơi (bản miễn phí có 3 lượt tổng cộng). */
  gamesPlayed: number;
  clips: Clip[];
  stickers: ValueId[];
  wordsSeen: string[];
  storiesDone: string[];
  kanaDone: string[];
  stars: number;
  play: { day: string; ms: number };
  /** Bonus thời gian bố mẹ cho thêm hôm nay (phút). */
  bonus: { day: string; min: number };
  limitMin: number;
  showVi: boolean;
  romaji: boolean;
  /** Từ và câu bố mẹ đánh dấu để ôn lại (mới lưu đứng đầu). */
  saved: string[];

  set: (p: Partial<State>) => void;
  seeWord: (id: string) => void;
  finishStory: (id: string, value: ValueId) => void;
  recordMic: (clip: Clip) => void;
  playGame: () => void;
  doneKana: (k: string) => void;
  addPlay: (ms: number) => void;
  grantBonus: (min: number) => void;
  toggleSaved: (id: string) => void;
};

const MAX_CLIPS = 12;

export const useKid = create<State>()(
  persist(
    (set, get) => ({
      hydrated: false,
      onboarded: false,
      childName: '',
      avatar: 'bear',
      band: 'b',
      isPro: false,
      proCheckedAt: 0,
      micUsed: 0,
      gamesPlayed: 0,
      clips: [],
      stickers: [],
      wordsSeen: [],
      storiesDone: [],
      kanaDone: [],
      stars: 0,
      play: { day: '', ms: 0 },
      bonus: { day: '', min: 0 },
      limitMin: 30,
      showVi: true,
      romaji: true,
      saved: [],

      set: (p) => set(p),
      seeWord: (id) => {
        if (get().wordsSeen.includes(id)) return;
        set((s) => ({ wordsSeen: [...s.wordsSeen, id], stars: s.stars + 1 }));
      },
      finishStory: (id, value) =>
        set((s) => ({
          storiesDone: s.storiesDone.includes(id) ? s.storiesDone : [...s.storiesDone, id],
          stickers: s.stickers.includes(value) ? s.stickers : [...s.stickers, value],
          stars: s.stars + 3,
        })),
      playGame: () => set((s) => ({ gamesPlayed: s.gamesPlayed + 1 })),
      recordMic: (clip) =>
        set((s) => ({ micUsed: s.micUsed + 1, clips: [clip, ...s.clips].slice(0, MAX_CLIPS), stars: s.stars + 2 })),
      doneKana: (k) => {
        if (get().kanaDone.includes(k)) return;
        set((s) => ({ kanaDone: [...s.kanaDone, k], stars: s.stars + 1 }));
      },
      addPlay: (ms) =>
        set((s) => {
          const day = dateKey(new Date());
          return { play: { day, ms: (s.play.day === day ? s.play.ms : 0) + ms } };
        }),
      grantBonus: (min) =>
        set((s) => {
          const day = dateKey(new Date());
          return { bonus: { day, min: (s.bonus.day === day ? s.bonus.min : 0) + min } };
        }),
      toggleSaved: (id) =>
        set((s) => ({ saved: s.saved.includes(id) ? s.saved.filter((x) => x !== id) : [id, ...s.saved] })),
    }),
    {
      name: 'kids',
      storage: bigKvStorage<State>(),
      partialize: ({ hydrated: _h, ...rest }) => rest as never,
      onRehydrateStorage: () => () => useKid.setState({ hydrated: true }),
    },
  ),
);

/** Phút chơi còn lại hôm nay (Infinity nếu bố mẹ tắt giới hạn). */
export function minutesLeftToday(s: Pick<State, 'play' | 'bonus' | 'limitMin'>): number {
  if (!s.limitMin) return Infinity;
  const day = dateKey(new Date());
  const used = s.play.day === day ? s.play.ms : 0;
  const bonus = s.bonus.day === day ? s.bonus.min : 0;
  return Math.max(0, s.limitMin + bonus - used / 60_000);
}
