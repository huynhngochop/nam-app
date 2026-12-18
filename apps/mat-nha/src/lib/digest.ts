/**
 * "Tóm tắt đêm qua": viết trên máy từ danh sách sự kiện (luôn có, không cần mạng).
 * Khi có Cổng AI (EXPO_PUBLIC_AI_GATEWAY_URL), app gửi CHỈ thống kê đã ẩn danh (giờ, loại, tên camera do người
 * dùng đặt) để viết lại cho tự nhiên hơn; không gửi ảnh hay video.
 */
import { AiUnavailableError, callAi } from '@nam/core';
import type { Camera, CamEvent, EventKind } from '../types';

export type Digest = {
  from: number;
  to: number;
  counts: Partial<Record<EventKind, number>>;
  text: string;
  /** Sự kiện đáng chú ý nhất (để xem lại). */
  highlights: CamEvent[];
  ai: boolean;
};

const hhmm = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Khoảng "đêm qua": 22:00 hôm trước tới 07:00 hôm nay (hoặc tới giờ hiện tại nếu chưa tới 7 giờ). */
export function lastNight(now = new Date()): { from: number; to: number } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const sevenAm = today + 7 * 3_600_000;
  const end = now.getTime() < sevenAm ? now.getTime() : sevenAm;
  return { from: today - 2 * 3_600_000, to: end };
}

const IMPORTANT: EventKind[] = [
  'person',
  'vehicle',
  'package',
  'tamper',
  'line',
  'offline',
  'sound',
  'animal',
  'motion',
];

export function buildDigest(events: CamEvent[], cams: Camera[], range = lastNight()): Digest {
  const list = events.filter((e) => e.at >= range.from && e.at <= range.to).sort((a, b) => a.at - b.at);
  const counts: Partial<Record<EventKind, number>> = {};
  for (const e of list) counts[e.kind] = (counts[e.kind] ?? 0) + 1;
  const name = (id: string) => cams.find((c) => c.id === id)?.name ?? 'camera';
  const highlights = [...list]
    .sort((a, b) => IMPORTANT.indexOf(a.kind) - IMPORTANT.indexOf(b.kind) || b.at - a.at)
    .slice(0, 4);

  const parts: string[] = [];
  if (!list.length) {
    parts.push('Nhà yên tĩnh, không có sự kiện nào.');
  } else {
    const people = list.filter((e) => e.kind === 'person');
    if (people.length) {
      const first = people[0];
      parts.push(
        people.length === 1
          ? `Có 1 lần phát hiện người ở ${name(first.camId)} lúc ${hhmm(first.at)}.`
          : `Có ${people.length} lần phát hiện người, sớm nhất lúc ${hhmm(first.at)} ở ${name(first.camId)}.`,
      );
    } else parts.push('Không có ai xuất hiện.');
    if (counts.package) parts.push(`Có ${counts.package} lần giao hàng.`);
    if (counts.vehicle) parts.push(`${counts.vehicle} lần có xe ra vào.`);
    if (counts.tamper) parts.push(`Cảnh báo: ${counts.tamper} lần camera bị che hoặc tác động.`);
    const off = list.filter((e) => e.kind === 'offline');
    if (off.length) parts.push(`${name(off[0].camId)} mất kết nối lúc ${hhmm(off[0].at)}.`);
    if (counts.sound) parts.push(`${counts.sound} lần có tiếng động lớn.`);
  }
  return { ...range, counts, text: parts.join(' '), highlights, ai: false };
}

/** Viết lại bằng AI nếu có Cổng AI; lỗi gì cũng trả bản viết trên máy. */
export async function polishDigest(d: Digest, cams: Camera[]): Promise<Digest> {
  try {
    const r = await callAi<{ text?: string }>(
      'mn-digest',
      {
        from: d.from,
        to: d.to,
        counts: d.counts,
        events: d.highlights.map((e) => ({
          at: hhmm(e.at),
          kind: e.kind,
          camera: cams.find((c) => c.id === e.camId)?.name,
        })),
        draft: d.text,
        lang: 'vi',
      },
      { timeoutMs: 12000 },
    );
    if (r?.text && r.text.length > 10 && r.text.length < 800) return { ...d, text: r.text.trim(), ai: true };
  } catch (e) {
    if (!(e instanceof AiUnavailableError)) {
      // mất mạng, hết lượt: giữ bản trên máy
    }
  }
  return d;
}
