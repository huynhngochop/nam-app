import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { bigKvStorage, dateKey } from '@nam/core';
import type { ThemePref } from '@nam/ui';
import type { Lang } from './i18n';
import type { Level } from './content';
import type { Goal } from './plan';
import { newCard, review, type Card, type Grade } from './srs';

type State = {
  hydrated: boolean;
  onboarded: boolean;
  lang: Lang;
  level: Level;
  goal: Goal;
  theme: ThemePref;
  /** Thẻ ôn của mỗi câu (id câu → thẻ). */
  cards: Record<string, Card>;
  /** Các ngày đã học (dateKey), để tính chuỗi ngày. */
  studyDays: string[];
  /** Câu người dùng báo lỗi (gửi lên máy chủ khi có, qua outbox ở bản sau). */
  reports: string[];

  set: (p: Partial<State>) => void;
  grade: (id: string, g: Grade, score?: number) => void;
  report: (id: string) => void;
};

export const useBun = create<State>()(
  persist(
    (set, get) => ({
      hydrated: false,
      onboarded: false,
      lang: 'vi',
      level: 'N0',
      goal: 10,
      theme: 'system',
      cards: {},
      studyDays: [],
      reports: [],

      set: (p) => set(p),
      grade: (id, g, score) => {
        const now = Date.now();
        const s = get();
        const card = review(s.cards[id] ?? newCard(now), g, now);
        if (score !== undefined) card.lastScore = score;
        const today = dateKey(new Date(now));
        set({
          cards: { ...s.cards, [id]: card },
          studyDays: s.studyDays.includes(today) ? s.studyDays : [...s.studyDays.slice(-400), today],
        });
      },
      report: (id) => set((s) => ({ reports: s.reports.includes(id) ? s.reports : [...s.reports, id] })),
    }),
    {
      name: 'bundoori',
      storage: bigKvStorage<State>(),
      partialize: ({ hydrated, ...rest }) => rest as never,
      onRehydrateStorage: () => () => useBun.setState({ hydrated: true }),
    },
  ),
);

/** Ngôn ngữ giao diện hiện tại (selector nhỏ để màn hình không render lại khi thẻ ôn đổi). */
export const useLang = () => useBun((s) => s.lang);
