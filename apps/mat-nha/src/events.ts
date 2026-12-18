/**
 * Kho sự kiện (người, xe, gói hàng, mất kết nối…) và ảnh chụp gần nhất của từng camera.
 * Lưu trên máy, giữ 30 ngày, tối đa 3.000 sự kiện; sự kiện cùng loại của cùng camera trong 60 giây
 * được gộp làm một (camera thường bắn nhiều lần liền cho một lần có người đi qua).
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { bigKvStorage, uid } from '@nam/core';
import type { CamEvent, EventKind } from './types';

export const KEEP_DAYS = 30;
export const MAX_EVENTS = 3000;
export const MERGE_MS = 60_000;

export const KIND_LABEL: Record<EventKind, string> = {
  person: 'Người',
  vehicle: 'Xe',
  package: 'Gói hàng',
  animal: 'Vật nuôi',
  motion: 'Chuyển động',
  sound: 'Âm thanh',
  tamper: 'Che/phá camera',
  offline: 'Mất kết nối',
  online: 'Kết nối lại',
  line: 'Vượt vùng cảnh báo',
};

export type Snap = { uri: string; at: number };

type State = {
  events: CamEvent[];
  /** Ảnh chụp gần nhất của mỗi camera: hiện ngay khi mở app, trước khi có luồng trực tiếp. */
  snaps: Record<string, Snap>;
  add: (e: Omit<CamEvent, 'id'>) => CamEvent | null;
  addMany: (list: Omit<CamEvent, 'id'>[]) => CamEvent[];
  markSeen: (ids?: string[]) => void;
  setLabel: (id: string, label: string) => void;
  setSnap: (camId: string, uri: string) => void;
  forgetCamera: (camId: string) => void;
  clear: () => void;
};

/** Thêm sự kiện vào danh sách (đã sắp mới nhất trước), gộp trùng, cắt bớt. Hàm thuần để test. */
export function mergeEvent(list: CamEvent[], e: CamEvent, now = Date.now()): { list: CamEvent[]; added: boolean } {
  const dup = list.find((x) => x.camId === e.camId && x.kind === e.kind && Math.abs(x.at - e.at) < MERGE_MS);
  if (dup) {
    const updated: CamEvent = {
      ...dup,
      thumb: dup.thumb ?? e.thumb,
      label: dup.label ?? e.label,
      durationSec: Math.max(dup.durationSec ?? 0, Math.round(Math.abs(e.at - dup.at) / 1000)) || dup.durationSec,
    };
    return { list: list.map((x) => (x === dup ? updated : x)), added: false };
  }
  const cutoff = now - KEEP_DAYS * 86_400_000;
  const next = [e, ...list].filter((x) => x.at >= cutoff);
  next.sort((a, b) => b.at - a.at);
  return { list: next.slice(0, MAX_EVENTS), added: true };
}

export const useEvents = create<State>()(
  persist(
    (set, get) => ({
      events: [],
      snaps: {},
      add: (e) => {
        const ev: CamEvent = { ...e, id: uid() };
        const r = mergeEvent(get().events, ev);
        set({ events: r.list });
        return r.added ? ev : null;
      },
      addMany: (list) => {
        let cur = get().events;
        const added: CamEvent[] = [];
        for (const e of list) {
          const ev: CamEvent = { ...e, id: uid() };
          const r = mergeEvent(cur, ev);
          cur = r.list;
          if (r.added) added.push(ev);
        }
        set({ events: cur });
        return added;
      },
      markSeen: (ids) =>
        set((s) => ({
          events: s.events.map((e) => (!ids || ids.includes(e.id) ? (e.seen ? e : { ...e, seen: true }) : e)),
        })),
      setLabel: (id, label) => set((s) => ({ events: s.events.map((e) => (e.id === id ? { ...e, label } : e)) })),
      setSnap: (camId, uri) => set((s) => ({ snaps: { ...s.snaps, [camId]: { uri, at: Date.now() } } })),
      forgetCamera: (camId) =>
        set((s) => {
          const snaps = { ...s.snaps };
          delete snaps[camId];
          return { snaps, events: s.events.filter((e) => e.camId !== camId) };
        }),
      clear: () => set({ events: [] }),
    }),
    { name: 'mat-nha-events', storage: bigKvStorage<unknown>(800), version: 1 },
  ),
);

export const unseenCount = (s: Pick<State, 'events'>) => s.events.reduce((n, e) => n + (e.seen ? 0 : 1), 0);
