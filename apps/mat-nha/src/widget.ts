import { useEffect } from 'react';
import { useEvents } from './events';
import { camkit } from './native/camkit';
import { sortCams, useMN } from './store';

/** Danh sách cho widget: tối đa 4 camera đã ghim (chưa ghim thì 4 camera đầu) có ảnh chụp. */
export function widgetItems() {
  const cams = sortCams(useMN.getState().cameras);
  const snaps = useEvents.getState().snaps;
  const pinned = cams.filter((c) => c.pinned);
  const list = (pinned.length ? pinned : cams).slice(0, 4);
  return list.map((c) => ({ id: c.id, name: c.name, path: (snaps[c.id]?.uri ?? '').replace(/^file:\/\//, '') }));
}

/** Cập nhật widget khi ảnh chụp hoặc camera ghim đổi (gom lại, tối đa mỗi 10 giây một lần). */
export function useWidgetSync() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const push = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        void camkit.updateWidget(widgetItems()).catch(() => undefined);
      }, 10_000);
    };
    const a = useEvents.subscribe((s, p) => s.snaps !== p.snaps && push());
    const b = useMN.subscribe((s, p) => s.cameras !== p.cameras && push());
    push();
    return () => {
      a();
      b();
      if (timer) clearTimeout(timer);
    };
  }, []);
}
