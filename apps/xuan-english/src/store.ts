import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { bigKvStorage, dateKey } from '@nam/core';
import type { ThemePref } from '@nam/ui';
import { buildPlan, overallOf, type Bands, type Criterion, type Goal, type Plan } from './plan';
import { bindSession, type AuthSession, type LearnerError } from './api';
import type { Topic } from './topics';
import { overallIelts, type SectionScore, type Skill } from './assessment';
import type { WritingScores } from './api';

export type BandSource = 'placement' | 'self' | 'session' | 'mock' | 'real_exam';
export type BandPoint = { at: number; source: BandSource; bands: Bands; overall: number };
/** Band 4 kỹ năng IELTS (Nghe, Đọc, Viết, Nói) — từ bài kiểm tra đầu vào hoặc điểm thi thật. */
export type SkillResult = {
  at: number;
  source: 'test' | 'real_exam';
  bands: Partial<Record<Skill, number>>;
  overall: number | null;
};
/** Bài kiểm tra đầu vào đang làm dở: mỗi phần xong thì lưu, thoát app vẫn làm tiếp được. */
export type TestRun = {
  startedAt: number;
  L?: SectionScore;
  R?: SectionScore;
  W?: { band: number; prompt: string; words: number; scores: WritingScores };
  S?: { band: number; bands: Bands };
  /** Nhận xét tổng của AI; `key` là bộ band lúc viết nhận xét, đổi band thì viết lại. */
  summary?: { key: string; text: string; priorities: string[] };
};
export type SessionLog = { id: string; kind: string; topic: string; at: number; overall?: number };
export type Settings = {
  accent: 'uk' | 'us' | 'au';
  speed: 'slow' | 'exam';
  correction: 'light' | 'medium' | 'strict';
  reminderHour: number; // 0–23, -1 = tắt
};

type State = {
  hydrated: boolean;
  onboarded: boolean;
  name: string;
  theme: ThemePref;
  isPro: boolean;
  auth: AuthSession | null;
  goal: Goal | null;
  plan: Plan | null;
  /** Tuần (index) người học đã bấm "Giữ như cũ" cho đề xuất điều chỉnh — không hỏi lại trong tuần đó. */
  adjustDismissedWeek: number | null;
  bands: Bands;
  history: BandPoint[];
  errors: LearnerError[];
  errorsSyncedAt: number;
  practiced: string[];
  remoteTopics: Topic[];
  topicsSyncedAt: number;
  sessions: SessionLog[];
  done: Record<string, string[]>; // ngày → id bài đã xong
  settings: Settings;
  skills: SkillResult | null;
  test: TestRun | null;

  set: (p: Partial<State>) => void;
  setGoal: (g: Goal) => void;
  recordBands: (source: BandSource, b: Bands) => void;
  applyAllocation: (alloc: Record<Criterion, number>) => void;
  markDone: (itemId: string) => void;
  cacheErrors: (list: LearnerError[]) => void;
  patchError: (id: string, p: Partial<LearnerError>) => void;
  logSession: (s: SessionLog) => void;
  setSettings: (p: Partial<Settings>) => void;
  /** Bắt đầu (hoặc làm lại) bài kiểm tra đầu vào. */
  startTest: () => void;
  patchTest: (p: Partial<TestRun>) => void;
  setSkills: (source: SkillResult['source'], bands: Partial<Record<Skill, number>>) => void;
};

const DEFAULT_BANDS: Bands = { FC: 5.5, LR: 5.5, GRA: 5.5, P: 5.5 };

export const useXuan = create<State>()(
  persist(
    (set, get) => ({
      hydrated: false,
      onboarded: false,
      name: '',
      theme: 'system',
      isPro: false,
      auth: null,
      goal: null,
      plan: null,
      adjustDismissedWeek: null,
      bands: DEFAULT_BANDS,
      history: [],
      errors: [],
      errorsSyncedAt: 0,
      practiced: [],
      remoteTopics: [],
      topicsSyncedAt: 0,
      sessions: [],
      done: {},
      settings: { accent: 'uk', speed: 'exam', correction: 'medium', reminderHour: 20 },
      skills: null,
      test: null,

      set: (p) => set(p),
      setGoal: (g) => set({ goal: g, plan: buildPlan(g, dateKey(new Date())), adjustDismissedWeek: null }),
      recordBands: (source, b) => {
        const point: BandPoint = { at: Date.now(), source, bands: b, overall: overallOf(b) };
        const history = [...get().history, point].slice(-80);
        set({ bands: b, history });
      },
      applyAllocation: (alloc) => {
        const plan = get().plan;
        if (!plan) return;
        set({ plan: { ...plan, allocation: alloc } });
      },
      markDone: (itemId) => {
        const key = dateKey(new Date());
        const done = { ...get().done };
        done[key] = Array.from(new Set([...(done[key] ?? []), itemId]));
        // chỉ giữ 60 ngày gần nhất
        const keys = Object.keys(done).sort();
        while (keys.length > 60) delete done[keys.shift()!];
        set({ done });
      },
      cacheErrors: (list) => set({ errors: list, errorsSyncedAt: Date.now() }),
      patchError: (id, p) => set({ errors: get().errors.map((e) => (e.id === id ? { ...e, ...p } : e)) }),
      logSession: (s) =>
        set({
          sessions: [s, ...get().sessions.filter((x) => x.id !== s.id)].slice(0, 60),
          practiced: [s.topic, ...get().practiced.filter((t) => t !== s.topic)].slice(0, 40),
        }),
      setSettings: (p) => set({ settings: { ...get().settings, ...p } }),
      startTest: () => set({ test: { startedAt: Date.now() } }),
      patchTest: (p) => set({ test: { ...(get().test ?? { startedAt: Date.now() }), ...p } }),
      setSkills: (source, bands) => set({ skills: { at: Date.now(), source, bands, overall: overallIelts(bands) } }),
    }),
    {
      name: 'xuan-english',
      storage: bigKvStorage<State>(),
      partialize: ({ hydrated, ...rest }) => rest as never,
      onRehydrateStorage: () => () => useXuan.setState({ hydrated: true }),
    },
  ),
);

bindSession(
  () => useXuan.getState().auth,
  (s) => useXuan.setState({ auth: s }),
);

/* ───────────── Số liệu tính sẵn (selector) ───────────── */

export type ErrorStats = { closed: number; recalling: number; repairing: number; total: number; due: number };
const statsCache = new WeakMap<LearnerError[], ErrorStats>();
export function errorStats(list: LearnerError[], now = Date.now()): ErrorStats {
  const hit = statsCache.get(list);
  if (hit) return hit;
  const s: ErrorStats = { closed: 0, recalling: 0, repairing: 0, total: list.length, due: 0 };
  for (const e of list) {
    s[e.status] += 1;
    if (e.next_due_at && new Date(e.next_due_at).getTime() <= now) s.due += 1;
  }
  statsCache.set(list, s);
  return s;
}

/** Số ngày học liên tiếp tính tới hôm nay (hoặc hôm qua nếu hôm nay chưa học). */
export function streakDays(done: Record<string, string[]>, today = new Date()): number {
  let n = 0;
  const d = new Date(today);
  if (!done[dateKey(d)]?.length) d.setDate(d.getDate() - 1);
  while (done[dateKey(d)]?.length) {
    n += 1;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
