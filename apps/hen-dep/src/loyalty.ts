/**
 * Tính toán dùng chung cho phía khách và phía tiệm (không phụ thuộc React Native, chạy được trong test):
 * chu kỳ làm lại, đồng hồ độ mới, tem, VIP, quà theo mốc, ưu đãi tự áp, mùa lễ, giờ trống, mã VietQR.
 */
import type { Bank, Gift, Golden, Hours, Offers, Season, ShopSettings } from './types';

const DAY = 86400000;

/* ------------------------------------------------------------------ Chu kỳ làm lại */
const CYCLE_GUESS: [RegExp, number][] = [
  [/gội|sấy|duỗi nhanh/i, 7],
  [/massage|spa|xông|body/i, 14],
  [/nail|móng|gel|sơn|mi|nối mi|lông mày|brow/i, 21],
  [/da|facial|mụn|chăm sóc mặt|peel/i, 28],
  [/uốn|nhuộm|duỗi|phục hồi|highlight|balayage|tẩy/i, 60],
  [/cắt|tóc|cạo|râu|fade|undercut/i, 30],
];
/** Bao lâu nên làm lại dịch vụ này (ngày): tiệm ghi thì lấy, không thì đoán theo tên. */
export function cycleOf(s: { name: string; group?: string | null; cycleDays?: number | null }): number {
  if (s.cycleDays && s.cycleDays > 0) return s.cycleDays;
  const text = `${s.name} ${s.group ?? ''}`;
  return CYCLE_GUESS.find(([re]) => re.test(text))?.[1] ?? 30;
}

/** Đồng hồ "độ mới": 1 ngay sau khi làm, giảm đều về 0 khi tới chu kỳ. */
export function freshness(lastAt: number, cycleDays: number, now = Date.now()) {
  const left = 1 - (now - lastAt) / (cycleDays * DAY);
  return Math.max(0, Math.min(1, left));
}
/** Ngày nên làm lại (ms). */
export const dueAt = (lastAt: number, cycleDays: number) => lastAt + cycleDays * DAY;

/* ------------------------------------------------------------------ Tem, quà, VIP */
export function stampsOf(visits: number, bonus: number, goal: number) {
  const total = Math.max(0, visits + (bonus || 0));
  if (!goal || goal <= 0) return { total, current: 0, rewards: 0, goal: 0 };
  return { total, current: total % goal, rewards: Math.floor(total / goal), goal };
}

/** Quà theo mốc: mốc đã tới mà chưa nhận, và mốc kế tiếp. Không có yếu tố may rủi. */
export function giftsOf(total: number, gifts: Gift[] = [], taken: number[] = []) {
  const sorted = [...gifts].filter((g) => g.at > 0 && g.label).sort((a, b) => a.at - b.at);
  return {
    ready: sorted.filter((g) => g.at <= total && !taken.includes(g.at)),
    next: sorted.find((g) => g.at > total) ?? null,
    all: sorted,
  };
}

export function isVip(visits: number, spend: number, s: Pick<ShopSettings, 'vipVisits' | 'vipSpend'>) {
  return (s.vipVisits > 0 && visits >= s.vipVisits) || (s.vipSpend > 0 && spend >= s.vipSpend);
}

/* ------------------------------------------------------------------ Giờ Việt Nam */
const VN = 7 * 3600000;
/** Ngày theo giờ Việt Nam, dạng YYYY-MM-DD (máy đặt múi giờ khác vẫn đúng). */
export const vnDate = (ms: number) => new Date(ms + VN).toISOString().slice(0, 10);
/** Phút trong ngày theo giờ Việt Nam. */
export const vnMinutes = (ms: number) => {
  const d = new Date(ms + VN);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};
export const vnWeekday = (ms: number) => new Date(ms + VN).getUTCDay();
export const toMin = (hhmm: string) => {
  const [h, m] = String(hhmm || '0:0')
    .split(':')
    .map(Number);
  return (h || 0) * 60 + (m || 0);
};

/* ------------------------------------------------------------------ Ưu đãi tự áp */
export type OfferCtx = {
  /** Khách chưa từng làm ở tiệm. */
  isNew?: boolean;
  /** Sinh nhật dạng dd/mm. */
  birthday?: string;
  /** Được bạn giới thiệu (lần đầu). */
  referred?: boolean;
};
export type OfferSettings = {
  offers?: Offers;
  golden?: Golden | null;
  referralPct?: number;
};

/** Ưu đãi tốt nhất cho một giờ hẹn (không cộng dồn). null = không có. */
export function bestOffer(
  s: OfferSettings,
  startAt: number,
  ctx: OfferCtx = {},
): { pct: number; label: string } | null {
  const list: { pct: number; label: string }[] = [];
  const day = vnDate(startAt);
  const min = vnMinutes(startAt);
  const g = s.golden;
  if (g && g.pct > 0 && g.date === day && min >= toMin(g.from) && min < toMin(g.to))
    list.push({ pct: g.pct, label: 'Giờ vàng' });
  const slow = s.offers?.slow;
  if (
    slow &&
    slow.pct > 0 &&
    (!slow.days?.length || slow.days.includes(vnWeekday(startAt))) &&
    min >= toMin(slow.from) &&
    min < toMin(slow.to)
  )
    list.push({ pct: slow.pct, label: 'Giờ vắng' });
  if (ctx.isNew && s.offers?.newPct) list.push({ pct: s.offers.newPct, label: 'Khách mới' });
  if (ctx.referred && s.referralPct) list.push({ pct: s.referralPct, label: 'Bạn giới thiệu' });
  if (ctx.birthday && s.offers?.birthdayPct) {
    const [, mm] = ctx.birthday.split('/').map(Number);
    if (mm && Number(day.slice(5, 7)) === mm) list.push({ pct: s.offers.birthdayPct, label: 'Tháng sinh nhật' });
  }
  const pct = (x: { pct: number }) => Math.min(100, Math.max(0, Math.round(x.pct)));
  const best = list.sort((a, b) => b.pct - a.pct)[0];
  return best && pct(best) > 0 ? { pct: pct(best), label: best.label } : null;
}

export const discounted = (price: number, pct?: number) =>
  pct ? Math.round((price * (100 - pct)) / 100 / 1000) * 1000 : price;

/* ------------------------------------------------------------------ Mùa lễ */
/** Mùng 1 Tết âm lịch các năm tới (dương lịch). */
const TET: Record<number, string> = { 2027: '2027-02-06', 2028: '2028-01-26', 2029: '2029-02-13', 2030: '2030-02-03' };
const shift = (ymd: string, days: number) =>
  new Date(Date.parse(`${ymd}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

/** Gợi ý các mùa lễ sắp tới (tiệm bật / tắt). Mở đặt sớm 45 ngày trước. */
export function seasonPresets(now = Date.now()): Season[] {
  const today = vnDate(now);
  const y = Number(today.slice(0, 4));
  const out: Season[] = [];
  for (const yr of [y, y + 1]) {
    const tet = TET[yr];
    if (tet)
      out.push({
        id: `tet-${yr}`,
        name: `Làm đẹp đón Tết ${yr}`,
        from: shift(tet, -17),
        to: shift(tet, -1),
        opensAt: '',
        on: true,
      });
    out.push({
      id: `83-${yr}`,
      name: `Quốc tế Phụ nữ 8/3/${yr}`,
      from: `${yr}-03-01`,
      to: `${yr}-03-08`,
      opensAt: '',
      on: true,
    });
    out.push({
      id: `cuoi-${yr}`,
      name: `Mùa cưới ${yr}`,
      from: `${yr}-10-01`,
      to: `${yr}-12-31`,
      opensAt: '',
      on: true,
    });
    out.push({
      id: `2010-${yr}`,
      name: `Phụ nữ Việt Nam 20/10/${yr}`,
      from: `${yr}-10-14`,
      to: `${yr}-10-20`,
      opensAt: '',
      on: true,
    });
  }
  return out
    .map((s) => ({ ...s, opensAt: shift(s.from, -45) }))
    .filter((s) => s.to >= today)
    .sort((a, b) => a.from.localeCompare(b.from))
    .slice(0, 5);
}

/** Mùa lễ đang mở đặt sớm hoặc sắp tới, với số ngày còn lại tới ngày bắt đầu. */
export function activeSeasons(list: Season[] = [], now = Date.now()) {
  const today = vnDate(now);
  return list
    .filter((s) => s.on !== false && s.to >= today)
    .map((s) => ({
      ...s,
      open: !s.opensAt || s.opensAt <= today,
      daysLeft: Math.max(0, Math.ceil((Date.parse(`${s.from}T00:00:00+07:00`) - now) / DAY)),
    }))
    .sort((a, b) => a.from.localeCompare(b.from));
}

/** Ngày xa nhất đặt được (khớp máy chủ): 31 ngày, hoặc tới hết mùa lễ đang mở (tối đa 120 ngày). */
export function horizonDays(seasons: Season[] = [], now = Date.now()) {
  let days = 31;
  for (const s of activeSeasons(seasons, now))
    if (s.open) days = Math.max(days, Math.ceil((Date.parse(`${s.to}T23:59:59+07:00`) - now) / DAY));
  return Math.min(days, 120);
}
/** Ngày này có nằm trong tầm đặt không (máy chủ cũng kiểm tra lại). */
export function dayBookable(ms: number, seasons: Season[] = [], now = Date.now()) {
  if (ms <= now + 31 * DAY) return true;
  if (ms > now + 120 * DAY) return false;
  const d = vnDate(ms);
  return activeSeasons(seasons, now).some((s) => s.open && d >= s.from && d <= s.to);
}

/* ------------------------------------------------------------------ Giờ trống */
export type PageData = {
  shop: { hours?: Hours; minLeadMin?: number; slotStepMin?: number; bufferMin?: number };
  services: { id: string; durationMin: number; staffIds: string[] }[];
  staff: { id: string; shiftFrom?: string; shiftTo?: string }[];
  busy: { staffId: string | null; startAt: number; endAt: number }[];
};

/** Các giờ bắt đầu còn trống trong một ngày (ngày = 0h giờ máy), giống trang đặt lịch trên web. */
export function freeSlots(d: PageData, serviceIds: string[], staffId: string | null, day: Date, now = Date.now()) {
  const h = (d.shop.hours ?? []).find((x) => x.day === day.getDay());
  if (!h || !h.open) return [];
  const dur = d.services.filter((s) => serviceIds.includes(s.id)).reduce((a, s) => a + (s.durationMin || 0), 0);
  if (!dur) return [];
  const step = d.shop.slotStepMin || 15;
  const buf = d.shop.bufferMin || 0;
  const earliest = now + (d.shop.minLeadMin || 0) * 60000;
  const can = (st: { id: string }) =>
    serviceIds.every((id) => {
      const sv = d.services.find((x) => x.id === id);
      return !sv || !sv.staffIds.length || sv.staffIds.includes(st.id);
    });
  const who = staffId ? d.staff.filter((x) => x.id === staffId) : d.staff.filter(can);
  if (!who.length) return [];
  const busy = (id: string, a: number, b: number) =>
    d.busy.some((x) => x.staffId === id && x.startAt < b && x.endAt > a);
  const out: number[] = [];
  for (let m = toMin(h.from); m + dur <= toMin(h.to); m += step) {
    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(m / 60), m % 60).getTime();
    if (start < earliest) continue;
    const end = start + (dur + buf) * 60000;
    const ok = who.some((st) => {
      if (st.shiftFrom && st.shiftTo && (m < toMin(st.shiftFrom) || m + dur > toMin(st.shiftTo))) return false;
      return !busy(st.id, start, end);
    });
    if (ok) out.push(start);
  }
  return out;
}

/* ------------------------------------------------------------------ VietQR */
const tlv = (id: string, v: string) => `${id}${String(v.length).padStart(2, '0')}${v}`;
export function crc16(s: string) {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
/** Bỏ dấu, chỉ giữ chữ số và chữ cái (nội dung chuyển khoản). */
export const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, (c) => (c === 'đ' ? 'd' : 'D'))
    .replace(/[^A-Za-z0-9 ]/g, '')
    .trim();

/** Chuỗi mã VietQR (chuẩn EMVCo / NAPAS) để mọi app ngân hàng quét và điền sẵn số tiền, nội dung. */
export function vietQr(bank: Bank, amount?: number, info?: string) {
  const acc =
    tlv('00', 'A000000727') + tlv('01', tlv('00', bank.bin) + tlv('01', bank.account)) + tlv('02', 'QRIBFTTA');
  let s = tlv('00', '01') + tlv('01', amount ? '12' : '11') + tlv('38', acc) + tlv('53', '704');
  if (amount) s += tlv('54', String(Math.round(amount)));
  s += tlv('58', 'VN');
  if (info) s += tlv('62', tlv('08', plain(info).slice(0, 50)));
  s += '6304';
  return s + crc16(s);
}

/** Một số ngân hàng phổ biến (mã BIN NAPAS) cho ô chọn ngân hàng. */
export const BANKS: { bin: string; name: string }[] = [
  { bin: '970436', name: 'Vietcombank' },
  { bin: '970415', name: 'VietinBank' },
  { bin: '970418', name: 'BIDV' },
  { bin: '970405', name: 'Agribank' },
  { bin: '970407', name: 'Techcombank' },
  { bin: '970422', name: 'MB Bank' },
  { bin: '970416', name: 'ACB' },
  { bin: '970432', name: 'VPBank' },
  { bin: '970423', name: 'TPBank' },
  { bin: '970403', name: 'Sacombank' },
  { bin: '970437', name: 'HDBank' },
  { bin: '970441', name: 'VIB' },
  { bin: '970443', name: 'SHB' },
  { bin: '970448', name: 'OCB' },
  { bin: '970454', name: 'Viet Capital Bank' },
];

export const phone9 = (p?: string) => (p ?? '').replace(/\D/g, '').slice(-9);
