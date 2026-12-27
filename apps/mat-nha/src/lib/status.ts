/** Tình trạng nhà cho thẻ trên màn Trực tiếp (thuần, có test). */
import type { CamEvent } from '../types';

/** Camera đang mất kết nối: sự kiện kết nối gần nhất của nó là 'offline'. events mới nhất trước. */
export function offlineIds(events: CamEvent[]): Set<string> {
  const seen = new Set<string>();
  const off = new Set<string>();
  for (const e of events) {
    if (e.kind !== 'offline' && e.kind !== 'online') continue;
    if (seen.has(e.camId)) continue;
    seen.add(e.camId);
    if (e.kind === 'offline') off.add(e.camId);
  }
  return off;
}

/** Số sự kiện (không tính kết nối/mất kết nối) từ đầu ngày theo giờ máy. */
export function eventsToday(events: CamEvent[], now = new Date()): number {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return events.filter((e) => e.at >= start && e.kind !== 'online' && e.kind !== 'offline').length;
}

export function homeStatus(total: number, offline: number, today: number, mode: 'home' | 'away' | 'sleep') {
  const online = Math.max(0, total - offline);
  const title = !total ? 'Chưa có camera' : offline ? `${offline} camera mất kết nối` : 'Nhà đang an toàn';
  const modeText = mode === 'away' ? 'Vắng nhà' : mode === 'sleep' ? 'Đi ngủ' : 'Ở nhà';
  const sub = total ? `${online}/${total} camera trực tuyến · ${today} sự kiện hôm nay` : 'Thêm camera để bắt đầu';
  return { title, sub, ok: !!total && !offline, modeText };
}
