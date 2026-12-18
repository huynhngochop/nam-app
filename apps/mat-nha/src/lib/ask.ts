/**
 * "Hỏi camera" bằng câu thường, chạy hoàn toàn trên máy (không cần mạng, không gửi gì đi):
 * "Hôm nay ai đến nhà?", "xe vào sân đêm qua", "gói hàng tuần này", "cổng trước lúc 7 giờ sáng".
 * Câu hỏi được đổi thành bộ lọc trên kho sự kiện.
 */
import { fold } from '@nam/core';
import type { Camera, CamEvent, EventKind } from '../types';

export type AskFilter = {
  kinds: EventKind[];
  camIds: string[];
  from: number;
  to: number;
  /** Diễn giải lại bộ lọc cho người dùng, ví dụ "Người · Cổng trước · hôm nay". */
  summary: string;
};

const KIND_WORDS: [EventKind, RegExp][] = [
  ['person', /\b(nguoi|ai|khach|ke la|nguoi la|shipper|tre em|em be|be\b)/],
  ['vehicle', /\b(xe|oto|o to|xe may|xe hoi|bien so)/],
  ['package', /\b(goi hang|buu kien|hang giao|don hang|giao hang)/],
  ['animal', /\b(con cho|chu cho|con meo|vat nuoi|thu cung)/],
  ['sound', /\b(tieng|am thanh|on ao|khoc|keu)/],
  ['offline', /\b(mat ket noi|mat mang|mat tin hieu|offline)/],
  ['tamper', /\b(che|pha|dap)\b/],
  ['motion', /\b(chuyen dong|dong tinh)/],
];

const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const DAY = 86_400_000;

function timeRange(q: string, now: Date): { from: number; to: number; label: string } {
  const today = startOf(now);
  if (/dem qua|toi qua/.test(q)) {
    return { from: today - 2 * 3_600_000, to: today + 7 * 3_600_000, label: 'đêm qua' };
  }
  if (/hom qua/.test(q)) return { from: today - DAY, to: today, label: 'hôm qua' };
  if (/tuan nay|7 ngay/.test(q)) return { from: today - 6 * DAY, to: now.getTime(), label: '7 ngày qua' };
  if (/thang nay|30 ngay/.test(q)) return { from: today - 29 * DAY, to: now.getTime(), label: '30 ngày qua' };
  let from = today;
  let to = now.getTime();
  let label = 'hôm nay';
  const h = /(\d{1,2})\s*(?:h|gio)(?:\s*(\d{1,2}))?/.exec(q);
  if (/sang nay|buoi sang|sang som/.test(q)) {
    from = today + 5 * 3_600_000;
    to = today + 11 * 3_600_000;
    label = 'sáng nay';
  } else if (/trua nay|buoi trua/.test(q)) {
    from = today + 11 * 3_600_000;
    to = today + 14 * 3_600_000;
    label = 'trưa nay';
  } else if (/chieu nay|buoi chieu/.test(q)) {
    from = today + 13 * 3_600_000;
    to = today + 18 * 3_600_000;
    label = 'chiều nay';
  } else if (/toi nay|buoi toi|dem nay/.test(q)) {
    from = today + 18 * 3_600_000;
    to = today + 24 * 3_600_000;
    label = 'tối nay';
  }
  if (h) {
    let hour = Number(h[1]);
    if ((/chieu|toi nay|buoi toi/.test(q) && hour < 12) || (/(\d)\s*(?:h|gio).*pm/.test(q) && hour < 12)) hour += 12;
    const at = today + hour * 3_600_000 + Number(h[2] ?? 0) * 60_000;
    from = at - 30 * 60_000;
    to = at + 30 * 60_000;
    label = `khoảng ${hour}:${String(h[2] ?? '00').padStart(2, '0')}`;
  }
  return { from, to: Math.min(to, now.getTime()), label };
}

export function parseAsk(question: string, cams: Camera[], now = new Date()): AskFilter {
  const q = ` ${fold(question).toLowerCase()} `;
  const kinds = KIND_WORDS.filter(([, re]) => re.test(q)).map(([k]) => k);
  // "ai đến nhà" = người; "có gì" = mọi loại
  const camIds = cams.filter((c) => q.includes(fold(c.name).toLowerCase())).map((c) => c.id);
  // Từ chỉ chỗ: cổng, sân, bếp… khớp camera có tên chứa từ đó
  if (!camIds.length) {
    for (const w of [
      'cong',
      'san',
      'bep',
      'gara',
      'phong khach',
      'phong ngu',
      'cua hang',
      'kho',
      'ban cong',
      'cau thang',
    ]) {
      if (q.includes(` ${w}`)) {
        for (const c of cams) if (fold(c.name).toLowerCase().includes(w) && !camIds.includes(c.id)) camIds.push(c.id);
      }
    }
  }
  const t = timeRange(q, now);
  const parts: string[] = [];
  if (kinds.length) parts.push(kinds.map((k) => KIND_VI[k]).join(', '));
  else parts.push('Mọi sự kiện');
  if (camIds.length)
    parts.push(
      cams
        .filter((c) => camIds.includes(c.id))
        .map((c) => c.name)
        .join(', '),
    );
  parts.push(t.label);
  return { kinds, camIds, from: t.from, to: t.to, summary: parts.join(' · ') };
}

const KIND_VI: Record<EventKind, string> = {
  person: 'Người',
  vehicle: 'Xe',
  package: 'Gói hàng',
  animal: 'Vật nuôi',
  motion: 'Chuyển động',
  sound: 'Âm thanh',
  tamper: 'Che/phá camera',
  offline: 'Mất kết nối',
  online: 'Kết nối lại',
  line: 'Vượt vùng',
};

export function applyAsk(events: CamEvent[], f: AskFilter): CamEvent[] {
  return events.filter(
    (e) =>
      e.at >= f.from &&
      e.at <= f.to &&
      (!f.kinds.length || f.kinds.includes(e.kind)) &&
      (!f.camIds.length || f.camIds.includes(e.camId)),
  );
}
