import { create } from 'zustand';

/**
 * Vị trí đầu phát và trạng thái phát của màn chỉnh sửa. Store riêng, nhỏ: chỉ đồng hồ thời gian và nút phát
 * vẽ lại theo từng khung, timeline và thanh công cụ không vẽ lại khi đầu phát chạy.
 */
type Playhead = {
  timeMs: number;
  playing: boolean;
  /**
   * Ai đang đổi thời gian, tránh hai bên giành nhau:
   * - 'user': người kéo timeline (bộ phát tua theo),
   * - 'player': bộ phát đang chạy (timeline cuộn theo),
   * - 'jump': giao diện nhảy tới một mốc (cả bộ phát tua và timeline cuộn theo).
   */
  source: 'user' | 'player' | 'jump';
  seek: (t: number, source?: 'user' | 'player' | 'jump') => void;
  setPlaying: (v: boolean) => void;
  reset: () => void;
};

export const usePlayhead = create<Playhead>((set) => ({
  timeMs: 0,
  playing: false,
  source: 'user',
  seek: (t, source = 'user') => set({ timeMs: Math.max(0, Math.round(t)), source }),
  setPlaying: (playing) => set({ playing }),
  reset: () => set({ timeMs: 0, playing: false, source: 'user' }),
}));
