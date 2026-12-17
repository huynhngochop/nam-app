import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { dateKey, kvStorage } from '@nam/core';
import type { ThemePref } from '@nam/ui';
import { DEFAULT_CONDITION } from './data/conditions';

/** Phiên bản điều khoản. Tăng số này khi nội dung chính của điều khoản đổi: app hỏi đồng ý lại. */
export const TERMS_VERSION = 1;

export type PainLog = { day: string; level: number };
export type SessionLog = {
  day: string;
  conditionId: string;
  stage: number;
  done: number;
  total: number;
  /** Mức đau trước và sau buổi tập (0–10), nếu người dùng có ghi. */
  painBefore?: number;
  painAfter?: number;
};
export type Remind = { on: boolean; time: string };

type State = {
  hydrated: boolean;
  /** Đồng ý điều khoản: phiên bản và thời điểm (ms). */
  consent: { version: number; at: number } | null;
  theme: ThemePref;
  voice: boolean;
  /** Chữ lớn ở màn tập (người cao tuổi, đặt điện thoại xa khi tập). */
  bigText: boolean;
  /** Đã qua bước chọn vùng đau / bệnh / giờ nhắc sau khi đồng ý điều khoản. */
  onboarded: boolean;
  remind: Remind;
  /** Ngày người dùng bấm "Chưa" ở gợi ý lên giai đoạn (không nhắc lại trong 3 ngày). */
  stageHintDismissed: string | null;
  conditionId: string;
  stage: number;
  painLogs: PainLog[];
  sessions: SessionLog[];
  /** Bệnh đã qua bước kiểm tra an toàn (không có dấu hiệu nặng), theo ngày. */
  safetyOk: Record<string, string>;
  /** Bệnh cần bác sĩ đồng ý mà người dùng xác nhận bác sĩ đã đồng ý. */
  doctorOk: string[];
  /** Bài người dùng báo làm tê lan thêm: bỏ khỏi buổi tập. */
  skipped: string[];
  accept: () => void;
  setTheme: (t: ThemePref) => void;
  setVoice: (v: boolean) => void;
  setBigText: (v: boolean) => void;
  finishOnboarding: () => void;
  setRemind: (r: Partial<Remind>) => void;
  dismissStageHint: () => void;
  setPainAfter: (level: number) => void;
  choose: (conditionId: string) => void;
  setStage: (n: number) => void;
  logPain: (level: number) => void;
  logSession: (s: Omit<SessionLog, 'day'>) => void;
  markSafe: (conditionId: string) => void;
  confirmDoctor: (conditionId: string) => void;
  skip: (exerciseId: string) => void;
  unskip: (exerciseId: string) => void;
  wipe: () => void;
};

const DEFAULTS = {
  consent: null,
  theme: 'system' as ThemePref,
  voice: true,
  bigText: false,
  onboarded: false,
  remind: { on: false, time: '07:00' } as Remind,
  stageHintDismissed: null as string | null,
  conditionId: DEFAULT_CONDITION,
  stage: 0,
  painLogs: [] as PainLog[],
  sessions: [] as SessionLog[],
  safetyOk: {} as Record<string, string>,
  doctorOk: [] as string[],
  skipped: [] as string[],
};

export const useKL = create<State>()(
  persist(
    (set) => ({
      hydrated: false,
      ...DEFAULTS,
      accept: () => set({ consent: { version: TERMS_VERSION, at: Date.now() } }),
      setTheme: (theme) => set({ theme }),
      setVoice: (voice) => set({ voice }),
      setBigText: (bigText) => set({ bigText }),
      finishOnboarding: () => set({ onboarded: true }),
      setRemind: (r) => set((s) => ({ remind: { ...s.remind, ...r } })),
      dismissStageHint: () => set({ stageHintDismissed: dateKey(new Date()) }),
      setPainAfter: (level) =>
        set((s) => {
          const sessions = [...s.sessions];
          const last = sessions[sessions.length - 1];
          if (last) sessions[sessions.length - 1] = { ...last, painAfter: level };
          return { sessions };
        }),
      choose: (conditionId) => set((s) => (s.conditionId === conditionId ? s : { conditionId, stage: 0 })),
      setStage: (stage) => set({ stage }),
      logPain: (level) => {
        const day = dateKey(new Date());
        set((s) => ({ painLogs: [...s.painLogs.filter((p) => p.day !== day), { day, level }].slice(-365) }));
      },
      logSession: (x) => {
        const day = dateKey(new Date());
        set((s) => {
          const painBefore = s.painLogs.find((p) => p.day === day)?.level;
          return { sessions: [...s.sessions, { ...x, day, painBefore }].slice(-500) };
        });
      },
      markSafe: (id) => set((s) => ({ safetyOk: { ...s.safetyOk, [id]: dateKey(new Date()) } })),
      confirmDoctor: (id) => set((s) => ({ doctorOk: s.doctorOk.includes(id) ? s.doctorOk : [...s.doctorOk, id] })),
      skip: (id) => set((s) => ({ skipped: s.skipped.includes(id) ? s.skipped : [...s.skipped, id] })),
      unskip: (id) => set((s) => ({ skipped: s.skipped.filter((x) => x !== id) })),
      wipe: () => set((s) => ({ ...DEFAULTS, consent: s.consent, onboarded: s.onboarded, remind: s.remind })),
    }),
    {
      name: 'khoe-lai',
      storage: kvStorage,
      version: 1,
      partialize: ({ hydrated, ...rest }) =>
        Object.fromEntries(Object.entries(rest).filter(([, v]) => typeof v !== 'function')) as never,
      onRehydrateStorage: () => () => useKL.setState({ hydrated: true }),
    },
  ),
);

export const hasConsent = (s: Pick<State, 'consent'>) => !!s.consent && s.consent.version >= TERMS_VERSION;

/** Số ngày tập liên tiếp tính tới hôm nay (hoặc hôm qua nếu hôm nay chưa tập). */
export function streak(sessions: SessionLog[], now = new Date()) {
  const days = new Set(sessions.map((s) => s.day));
  const d = new Date(now);
  if (!days.has(dateKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dateKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export { canStepUp, HIGH_PAIN, safetyFresh } from './lib/rules';
