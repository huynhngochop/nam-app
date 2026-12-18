/**
 * Trạng thái riêng của công cụ AI, lưu trên máy: đã đồng ý dùng khuôn mặt chưa, đã đọc lời giải thích tải bộ nhận diện
 * chưa. Store nhỏ riêng để không đụng `useSettings` của giao diện.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { kvStorage } from '@nam/core';
import { CONSENT_VERSION, type ConsentRecord } from './consent';

type AiState = {
  hydrated: boolean;
  consent: ConsentRecord | null;
  /** Đã hiện lời giải thích tải bộ nhận diện của Google một lần. */
  modelsExplained: boolean;
  acceptConsent: (now: number) => void;
  revokeConsent: () => void;
  markModelsExplained: () => void;
};

export const useAiStore = create<AiState>()(
  persist(
    (set) => ({
      hydrated: false,
      consent: null,
      modelsExplained: false,
      acceptConsent: (now) => set({ consent: { version: CONSENT_VERSION, at: now } }),
      revokeConsent: () => set({ consent: null }),
      markModelsExplained: () => set({ modelsExplained: true }),
    }),
    {
      name: 'ev-ai',
      version: 1,
      storage: kvStorage,
      partialize: (s) => ({ consent: s.consent, modelsExplained: s.modelsExplained }),
      onRehydrateStorage: () => () => useAiStore.setState({ hydrated: true }),
    },
  ),
);
