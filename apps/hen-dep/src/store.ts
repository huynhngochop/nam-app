import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { bigKvStorage, createOutbox, getConfig, hasCloud, uid } from '@nam/core';
import type { ThemePref } from '@nam/ui';
import { nextBookingCode } from './codes';
import { discounted } from './loyalty';
import { DEFAULT_SHOP, SEED_CUSTOMERS, SEED_SERVICES, SEED_STAFF, seedBookings } from './seed';
import {
  Booking,
  BookingStatus,
  Campaign,
  Customer,
  FREE_UNTIL,
  Hours,
  Plan,
  Review,
  Service,
  Shop,
  Staff,
  WaitItem,
} from './types';
import type { CloudLink } from './cloudSync';

/** Hàng chờ thay đổi gửi máy chủ (HD-C15). Mọi thao tác ghi đều ghi vào đây; dữ liệu đã nằm trên máy nên dùng được khi ngoại tuyến. */
// Xếp hàng khi có máy chủ nam-cloud (đồng bộ nhiều máy) hoặc máy chủ riêng; tiệm chưa bật đồng bộ thì pushPending bỏ hàng chờ.
export const useOutbox = createOutbox('hen-dep', () => hasCloud() || !!getConfig().apiBaseUrl);

type State = {
  hydrated: boolean;
  auth: { phone: string; role: 'owner' | 'staff'; staffId?: string } | null;
  setupDone: boolean;
  theme: ThemePref;
  shop: Shop;
  services: Service[];
  staff: Staff[];
  customers: Customer[];
  bookings: Booking[];
  campaigns: Campaign[];
  plan: Plan;
  aiUsed: { month: string; count: number };
  /** Số mã lịch hẹn lớn nhất đã cấp (HD-n). Không đặt lại khi xóa dữ liệu, để không cấp trùng mã. */
  lastBookingCode: number;
  /** Đã bật đồng bộ nhiều máy (nam-cloud): nhóm tiệm, vai trò, link đặt lịch, con trỏ đồng bộ. */
  cloud: CloudLink | null;
  /** Đánh giá khách gửi qua link riêng (kéo về từ máy chủ). */
  reviews: Review[];
  /** Khách xin vào danh sách chờ khi ngày đó đã kín. */
  waitlist: WaitItem[];
  /** Link riêng đã cấp cho khách, theo 9 số cuối SĐT. */
  links: Record<string, { token: string; ref: string }>;
  set: (p: Partial<State>) => void;
  setShop: (p: Partial<Shop>) => void;
  upsertService: (s: Omit<Service, 'id' | 'order'> & { id?: string }) => void;
  addServices: (list: Omit<Service, 'id' | 'order'>[]) => void;
  removeService: (id: string) => void;
  removeStaff: (id: string) => void;
  removeCustomer: (id: string) => void;
  upsertStaff: (s: Omit<Staff, 'id'> & { id?: string }) => void;
  upsertCustomer: (c: Omit<Customer, 'id' | 'createdAt'> & { id?: string }) => string;
  /** Sửa vài trường của khách (tem tặng, thẻ liệu trình, quà đã nhận). */
  patchCustomer: (id: string, p: Partial<Customer>) => void;
  createBooking: (b: Omit<Booking, 'id' | 'code' | 'synced' | 'status'> & { status?: BookingStatus }) => Booking;
  updateBooking: (id: string, p: Partial<Booking>) => void;
  addCampaign: (c: Omit<Campaign, 'id' | 'sentAt'>) => void;
  consumeAi: () => void;
  loadDemo: () => void;
  clearAll: () => void;
};

const enqueue = (kind: string, payload: unknown) => useOutbox.getState().enqueue(kind, payload);

export const useHen = create<State>()(
  persist(
    (set, get) => ({
      hydrated: false,
      auth: null,
      setupDone: false,
      theme: 'system',
      shop: DEFAULT_SHOP,
      services: [],
      staff: [],
      customers: [],
      bookings: [],
      campaigns: [],
      // Miễn phí cho mọi tiệm tới hết 31/12/2027; từ 2028 gói năm 299.000đ.
      plan: { code: 'trial', trialEndsAt: FREE_UNTIL },
      aiUsed: { month: '', count: 0 },
      lastBookingCode: 3000,
      cloud: null,
      reviews: [],
      waitlist: [],
      links: {},
      set: (p) => set(p),
      setShop: (p) => {
        set((s) => ({ shop: { ...s.shop, ...p, settings: { ...s.shop.settings, ...(p.settings ?? {}) } } }));
        enqueue('shop.update', p);
      },
      upsertService: (svc) => {
        const id = svc.id ?? uid();
        set((s) => {
          const exists = s.services.some((x) => x.id === id);
          return {
            services: exists
              ? s.services.map((x) => (x.id === id ? { ...x, ...svc, id } : x))
              : [...s.services, { ...svc, id, order: s.services.length }],
          };
        });
        enqueue('service.upsert', { ...svc, id });
      },
      addServices: (list) => {
        // Bỏ dịch vụ trùng (cùng tên, giá, thời lượng) với cái đã có: quay lại bước "Dịch vụ chính" khi thiết lập
        // tiệm rồi bấm Tiếp tục, hay chụp lại cùng bảng giá, không làm nhân đôi bảng giá.
        const key = (x: { name: string; price: number; durationMin: number }) =>
          `${x.name.trim().toLowerCase()}|${x.price}|${x.durationMin}`;
        const seen = new Set(get().services.map(key));
        const fresh = list.filter((x) => (seen.has(key(x)) ? false : (seen.add(key(x)), true)));
        if (!fresh.length) return;
        set((s) => ({
          services: [...s.services, ...fresh.map((x, i) => ({ ...x, id: uid(), order: s.services.length + i }))],
        }));
        enqueue('service.bulk', fresh);
      },
      removeService: (id) => {
        set((s) => ({ services: s.services.filter((x) => x.id !== id) }));
        enqueue('service.delete', { id });
      },
      removeStaff: (id) => {
        set((s) => ({ staff: s.staff.filter((x) => x.id !== id) }));
        enqueue('staff.delete', { id });
      },
      removeCustomer: (id) => {
        set((s) => ({ customers: s.customers.filter((x) => x.id !== id) }));
        enqueue('customer.delete', { id });
      },
      upsertStaff: (st) => {
        const id = st.id ?? uid();
        set((s) => ({
          staff: s.staff.some((x) => x.id === id)
            ? s.staff.map((x) => (x.id === id ? { ...x, ...st, id } : x))
            : [...s.staff, { ...st, id }],
        }));
        enqueue('staff.upsert', { ...st, id });
      },
      upsertCustomer: (c) => {
        const id = c.id ?? uid();
        set((s) => ({
          customers: s.customers.some((x) => x.id === id)
            ? s.customers.map((x) => (x.id === id ? { ...x, ...c, id } : x))
            : [...s.customers, { ...c, id, createdAt: Date.now() }],
        }));
        enqueue('customer.upsert', { ...c, id });
        return id;
      },
      patchCustomer: (id, p) => {
        set((s) => ({ customers: s.customers.map((x) => (x.id === id ? { ...x, ...p, id } : x)) }));
        enqueue('customer.upsert', { id });
      },
      createBooking: (bk) => {
        const next = nextBookingCode(get().bookings, get().lastBookingCode);
        const newBooking: Booking = {
          ...bk,
          status: bk.status ?? 'confirmed',
          id: uid(),
          code: next.code,
          synced: false,
        };
        set((s) => ({ bookings: [...s.bookings, newBooking], lastBookingCode: next.n }));
        enqueue('booking.create', newBooking);
        return newBooking;
      },
      updateBooking: (id, p) => {
        set((s) => ({ bookings: s.bookings.map((x) => (x.id === id ? { ...x, ...p, synced: false } : x)) }));
        enqueue('booking.update', { id, ...p });
      },
      addCampaign: (c) => {
        set((s) => ({ campaigns: [{ ...c, id: uid(), sentAt: Date.now() }, ...s.campaigns] }));
        enqueue('campaign.send', c);
      },
      consumeAi: () =>
        set((s) => {
          const date = new Date().toISOString().slice(0, 7);
          return { aiUsed: { month: date, count: s.aiUsed.month === date ? s.aiUsed.count + 1 : 1 } };
        }),
      loadDemo: () =>
        set({ staff: SEED_STAFF, services: SEED_SERVICES, customers: SEED_CUSTOMERS, bookings: seedBookings() }),
      clearAll: () => set({ services: [], staff: [], customers: [], bookings: [], campaigns: [] }),
    }),
    {
      name: 'hen-dep',
      version: 1,
      // v1: giai đoạn miễn phí kéo tới hết 2027 cho cả tiệm đang dùng thử.
      migrate: (persisted, from) => {
        const st = persisted as { plan?: Plan };
        if (from < 1 && st.plan?.code === 'trial')
          st.plan = { ...st.plan, trialEndsAt: Math.max(st.plan.trialEndsAt, FREE_UNTIL) };
        return st as never;
      },
      // Store lớn (hàng chục nghìn lịch hẹn): gom các lần ghi, xả khi app chuyển nền (IT3).
      storage: bigKvStorage<unknown>(),
      partialize: ({ hydrated, ...rest }) => rest as never,
      onRehydrateStorage: () => () => useHen.setState({ hydrated: true }),
    },
  ),
);

/* ------------------------------------------------------------------ Tính toán */
export const svcOf = (ids: string[], services: Service[]) =>
  ids.map((id) => services.find((s) => s.id === id)).filter(Boolean) as Service[];
export const priceOf = (b: Booking, services: Service[]) =>
  b.payment?.amount ??
  discounted(
    svcOf(b.serviceIds, services).reduce((a, s) => a + s.price, 0),
    b.discountPct,
  );
export const durationOf = (ids: string[], services: Service[]) =>
  svcOf(ids, services).reduce((a, s) => a + s.durationMin, 0);
export const isActive = (b: Booking) => b.status !== 'cancelled' && b.status !== 'no_show';

export function customerStats(cId: string, bookings: Booking[], services: Service[]) {
  const mine = bookings.filter((b) => b.customerId === cId);
  const done = mine.filter((b) => b.status === 'completed');
  const last = done.sort((a, b) => b.startAt - a.startAt)[0];
  return {
    visits: done.length,
    spend: done.reduce((a, b) => a + priceOf(b, services), 0),
    noShows: mine.filter((b) => b.status === 'no_show').length,
    lastAt: last?.startAt,
    history: mine.sort((a, b) => b.startAt - a.startAt),
  };
}

export { customerIndex, type CustomerSummary } from './customerIndex';

/** Khung trống ≥ 60 phút trong 4 giờ tới của từng thợ (gợi ý gửi ưu đãi ở HD-C05). */
export function findGap(
  staff: Staff[],
  bookings: Booking[],
  now = Date.now(),
  hours?: Hours,
): { staffId: string; from: number; to: number } | null {
  const horizon = now + 4 * 3600000;
  // Giờ mở cửa của tiệm hôm nay: ngày nghỉ thì không gợi ý; không gợi ý ngoài giờ mở cửa.
  const today = hours?.find((h) => h.day === new Date(now).getDay());
  if (today && !today.open) return null;
  const at = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    const date = new Date(now);
    date.setHours(h, m, 0, 0);
    return date.getTime();
  };
  for (const member of staff.filter((s) => s.onlineToday)) {
    const end = Math.min(at(member.shiftTo), today ? at(today.to) : Infinity);
    const start = Math.max(at(member.shiftFrom), today ? at(today.from) : -Infinity);
    const busy = bookings
      .filter((b) => b.staffId === member.id && isActive(b) && b.endAt > now && b.startAt < horizon)
      .sort((a, b) => a.startAt - b.startAt);
    let cursor = Math.max(Math.ceil(now / 900000) * 900000, start);
    for (const booking of [...busy, { startAt: Math.min(horizon, end), endAt: Infinity } as Booking]) {
      if (booking.startAt - cursor >= 3600000) return { staffId: member.id, from: cursor, to: booking.startAt };
      cursor = Math.max(cursor, booking.endAt);
    }
  }
  return null;
}

/** Kiểm tra trùng lịch của một thợ. */
export function overlaps(bookings: Booking[], staffId: string, start: number, end: number, ignoreId?: string) {
  return bookings.find(
    (b) => b.id !== ignoreId && b.staffId === staffId && isActive(b) && b.startAt < end && b.endAt > start,
  );
}
