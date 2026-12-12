import * as Notifications from 'expo-notifications';
import { CloudError, deviceId, hasCloud, hhmm, rpc, shortDate } from '@nam/core';
import { customerStats, overlaps, useHen, useOutbox } from './store';
import { Booking, Customer, Review, Service, Shop, Staff, WaitItem } from './types';
import { bestOffer, phone9 } from './loyalty';

/**
 * Đồng bộ nhiều máy cho Hẹn Đẹp qua nam-cloud (nhóm "shop"): chủ tiệm bật, thợ vào bằng mã mời.
 *  - Đẩy: mỗi thay đổi trong outbox → bản ghi đầy đủ hiện tại (shop/service/staff/customer/booking/campaign),
 *    gom một lần gọi. Máy chủ giữ bản sửa sau cùng (last-write-wins theo thời điểm sửa).
 *  - Kéo: thay đổi của máy khác + lịch khách tự đặt trên trang web ('web_booking').
 *  - Lịch đặt online: mọi máy tạo cùng một lịch (id = id yêu cầu) nên không bị nhân đôi.
 */
export type CloudLink = { groupId: string; role: 'owner' | 'admin' | 'member'; slug?: string | null; cursor: number };

export const cloudOn = () => hasCloud() && !!useHen.getState().cloud;
const APP = 'hendep';
const COLLECTION: Record<string, 'shop' | 'service' | 'staff' | 'customer' | 'booking' | 'campaign'> = {
  shop: 'shop',
  service: 'service',
  staff: 'staff',
  customer: 'customer',
  booking: 'booking',
  campaign: 'campaign',
};

type Rec = { collection: string; id: string; data: unknown; deleted?: boolean; updated_at: string };

/** Bản ghi đầy đủ hiện tại của một thực thể (null = đã xóa). */
function current(collection: string, id: string): unknown | null {
  const s = useHen.getState();
  switch (collection) {
    case 'shop':
      return s.shop;
    case 'service':
      return s.services.find((x) => x.id === id) ?? null;
    case 'staff':
      return s.staff.find((x) => x.id === id) ?? null;
    case 'customer':
      return s.customers.find((x) => x.id === id) ?? null;
    case 'booking': {
      const b = s.bookings.find((x) => x.id === id);
      return b ? { ...b, synced: undefined } : null;
    }
    case 'campaign':
      return s.campaigns.find((x) => x.id === id) ?? null;
  }
  return null;
}

/** Toàn bộ dữ liệu tiệm thành bản ghi (dùng khi vừa bật đồng bộ). */
function snapshot(groupId: string): Rec[] {
  const s = useHen.getState();
  const at = new Date().toISOString();
  const r = (collection: string, x: { id: string }) => ({
    collection,
    id: x.id,
    data: current(collection, x.id),
    updated_at: at,
  });
  return [
    { collection: 'shop', id: groupId, data: s.shop, updated_at: at },
    ...s.services.map((x) => r('service', x)),
    ...s.staff.map((x) => r('staff', x)),
    ...s.customers.map((x) => r('customer', x)),
    ...s.bookings.map((x) => r('booking', x)),
    ...s.campaigns.map((x) => r('campaign', x)),
  ];
}

async function pushRecords(link: CloudLink, records: Rec[]) {
  const device = await deviceId();
  for (let i = 0; i < records.length; i += 400) {
    const out = await rpc<{ conflicts: { collection: string; id: string; data: unknown; deleted: boolean }[] }>(
      'nc_sync_push',
      { p_group: link.groupId, p_device: device, p_records: records.slice(i, i + 400), p_events: [] },
      { auth: true, timeoutMs: 20000 },
    );
    // Bản trên máy chủ mới hơn → lấy bản đó.
    if (out.conflicts?.length)
      applyRecords(out.conflicts.map((c) => ({ ...c, kind: 'r' as const, device: 'server', seq: 0, updated_at: '' })));
  }
}

/** Gửi các thay đổi đang chờ. Không bật đồng bộ thì bỏ hàng chờ (dữ liệu đã nằm trên máy). */
export async function pushPending(): Promise<void> {
  const ob = useOutbox.getState();
  const items = [...ob.items];
  if (!items.length) return;
  const link = useHen.getState().cloud;
  if (!hasCloud() || !link) {
    useOutbox.setState({ items: [] });
    return;
  }
  const byKey = new Map<string, Rec>();
  for (const it of items) {
    const [entity, op] = it.kind.split('.');
    const collection = COLLECTION[entity];
    if (!collection) continue;
    const at = new Date(it.createdAt).toISOString();
    const ids =
      collection === 'shop'
        ? [link.groupId]
        : op === 'bulk'
          ? useHen.getState().services.map((x) => x.id)
          : [String((it.payload as { id?: string })?.id ?? '')].filter(Boolean);
    for (const id of ids) {
      const data = current(collection, collection === 'shop' ? '' : id);
      byKey.set(`${collection}:${id}`, { collection, id, data, deleted: data === null, updated_at: at });
    }
  }
  await pushRecords(link, [...byKey.values()]);
  const sent = new Set(items.map((x) => x.id));
  useOutbox.setState((s) => ({ items: s.items.filter((x) => !sent.has(x.id)) }));
  useHen.setState((s) =>
    s.bookings.some((b) => !b.synced)
      ? { bookings: s.bookings.map((b) => (b.synced ? b : { ...b, synced: true })) }
      : s,
  );
}

type Change =
  | {
      kind: 'r';
      seq: number;
      device: string;
      collection: string;
      id: string;
      data: unknown;
      deleted: boolean;
      updated_at: string;
    }
  | {
      kind: 'e';
      seq: number;
      device: string;
      collection: string;
      id: string;
      payload: Record<string, unknown>;
      occurred_at?: string;
    };
type EventChange = Extract<Change, { kind: 'e' }>;
type WebBooking = {
  name: string;
  phone: string;
  serviceIds: string[];
  staffId?: string | null;
  startAt: number;
  endAt: number;
  note?: string;
  src?: string;
  /** Người giới thiệu (9 số cuối SĐT). */
  refPhone9?: string;
  /** Đặt cho cả nhóm: số người. Lịch của bạn đi cùng có partyOf. */
  partySize?: number;
  partyOf?: string;
  /** Khách hay bỏ hẹn: tiền cọc cần chuyển. */
  deposit?: number;
};
type ChangeReq = { bookingId: string; action: 'cancel' | 'move'; startAt?: number; endAt?: number };
type ReviewEv = { bookingId: string; stars: number; text?: string; name?: string; staffId?: string };

function upsertList<T extends { id: string }>(list: T[], id: string, data: unknown, deleted: boolean): T[] {
  const at = list.findIndex((x) => x.id === id);
  if (deleted) return at >= 0 ? list.filter((x) => x.id !== id) : list;
  if (!data) return list;
  const next = list.slice();
  if (at >= 0) next[at] = data as T;
  else next.push(data as T);
  return next;
}

function applyRecords(changes: Extract<Change, { kind: 'r' }>[]) {
  if (!changes.length) return;
  const conflicts: Booking[] = [];
  useHen.setState((s) => {
    let { shop, services, staff, customers, bookings, campaigns } = s;
    for (const c of changes) {
      if (c.collection === 'shop' && c.data && !c.deleted) shop = { ...shop, ...(c.data as Shop) };
      else if (c.collection === 'service') services = upsertList<Service>(services, c.id, c.data, c.deleted);
      else if (c.collection === 'staff') staff = upsertList<Staff>(staff, c.id, c.data, c.deleted);
      else if (c.collection === 'customer') customers = upsertList<Customer>(customers, c.id, c.data, c.deleted);
      else if (c.collection === 'campaign') campaigns = upsertList(campaigns, c.id, c.data, c.deleted);
      else if (c.collection === 'booking') {
        const remote = c.data as Booking | null;
        // Lịch trên máy (chưa gửi) trùng giờ với lịch máy khác vừa tạo → hỏi chủ tiệm xử lý.
        if (remote && !c.deleted) {
          const clash = bookings.find(
            (b) =>
              !b.synced &&
              b.id !== remote.id &&
              b.staffId === remote.staffId &&
              b.startAt < remote.endAt &&
              remote.startAt < b.endAt,
          );
          if (clash) conflicts.push(clash);
        }
        bookings = upsertList<Booking>(bookings, c.id, remote ? { ...remote, synced: true } : null, c.deleted);
      }
    }
    return { shop, services, staff, customers, bookings, campaigns };
  });
  if (conflicts.length)
    useOutbox.setState((o) => ({
      conflicts: [
        ...o.conflicts,
        ...conflicts.map((b) => ({
          id: `cf-${b.id}`,
          kind: 'booking.conflict',
          payload: b,
          createdAt: Date.now(),
          tries: 0,
        })),
      ],
    }));
}

/** Khách đặt trên trang web → lịch hẹn (id lấy theo yêu cầu, nên máy nào xử lý cũng ra cùng một lịch). */
function applyWebBookings(events: EventChange[]) {
  const fresh = events.filter(
    (e) => e.collection === 'web_booking' && !useHen.getState().bookings.some((b) => b.id === e.id),
  );
  if (!fresh.length) return;
  const created: Booking[] = [];
  for (const e of fresh) {
    const p = e.payload as unknown as WebBooking;
    const s = useHen.getState();
    // Bạn đi cùng dùng chung SĐT với người đặt: tạo hồ sơ riêng theo tên.
    let cust = p.partyOf
      ? s.customers.find((c) => c.name === p.name && phone9(c.phone) === phone9(p.phone))
      : s.customers.find((c) => c.phone && phone9(c.phone) === phone9(p.phone));
    if (!cust) {
      cust = {
        id: e.id,
        name: p.name,
        phone: p.partyOf ? undefined : p.phone,
        note: p.partyOf ? `Đi cùng khách SĐT ${p.phone}` : undefined,
        createdAt: Date.now(),
        marketingConsent: false,
        refPhone9: p.refPhone9 || undefined,
      };
      useHen.setState({ customers: [...s.customers, cust] });
      useOutbox.getState().enqueue('customer.upsert', { id: cust.id });
    }
    const visits = customerStats(cust.id, s.bookings, s.services).visits;
    const offer = bestOffer(s.shop.settings, p.startAt, {
      isNew: visits === 0,
      birthday: cust.birthday,
      referred: visits === 0 && !!cust.refPhone9,
    });
    const can = (st: Staff) =>
      p.serviceIds.every((id) => {
        const sv = s.services.find((x) => x.id === id);
        return !sv?.staffIds.length || sv.staffIds.includes(st.id);
      });
    const staffId =
      (p.staffId && s.staff.some((x) => x.id === p.staffId) && p.staffId) ||
      s.staff.find((st) => can(st) && !overlaps(s.bookings, st.id, p.startAt, p.endAt))?.id ||
      s.staff[0]?.id ||
      '';
    const code = `HD-${s.lastBookingCode + 1}`;
    const b: Booking = {
      id: e.id,
      code,
      customerId: cust.id,
      staffId,
      serviceIds: p.serviceIds,
      startAt: p.startAt,
      endAt: p.endAt,
      status: 'confirmed',
      source: p.src === 'app' ? 'app' : 'web',
      customerNote: p.note || undefined,
      synced: false,
      discountPct: offer?.pct,
      offerLabel: offer?.label,
      partySize: p.partySize || (p.partyOf ? 2 : undefined),
      deposit: p.deposit ? { amount: p.deposit, paid: false } : undefined,
    };
    useHen.setState((x) => ({ bookings: [...x.bookings, b], lastBookingCode: x.lastBookingCode + 1 }));
    useOutbox.getState().enqueue('booking.create', { id: b.id });
    created.push(b);
  }
  for (const b of created) {
    const cust = useHen.getState().customers.find((c) => c.id === b.customerId);
    Notifications.scheduleNotificationAsync({
      content: {
        title: b.deposit ? 'Khách đặt lịch online, cần cọc' : 'Khách vừa đặt lịch online',
        body: `${cust?.name ?? 'Khách'} · ${hhmm(new Date(b.startAt))} ${shortDate(new Date(b.startAt))}`,
        data: { bookingId: b.id },
      },
      trigger: null,
    }).catch(() => {});
  }
}

const notify = (title: string, body: string, bookingId?: string) =>
  Notifications.scheduleNotificationAsync({
    content: { title, body, data: bookingId ? { bookingId } : {} },
    trigger: null,
  }).catch(() => {});

/** Khách tự hủy / đổi giờ qua link riêng (máy chủ đã kiểm tra hạn hủy và giờ trống). */
function applyCustomerChanges(events: EventChange[]) {
  for (const e of events.filter((x) => x.collection === 'hd_change')) {
    const p = e.payload as unknown as ChangeReq;
    const s = useHen.getState();
    const b = s.bookings.find((x) => x.id === p.bookingId);
    if (!b || b.status !== 'confirmed') continue;
    const cust = s.customers.find((c) => c.id === b.customerId);
    const who = cust?.name ?? 'Khách';
    if (p.action === 'cancel') {
      s.updateBooking(b.id, { status: 'cancelled' });
      notify('Khách tự hủy lịch', `${who} · ${hhmm(new Date(b.startAt))} ${shortDate(new Date(b.startAt))}`, b.id);
      const day = new Date(b.startAt + 7 * 3600000).toISOString().slice(0, 10);
      const waiting = s.waitlist.filter((w) => !w.done && w.date === day).length;
      if (waiting) notify('Có khách đang chờ ngày này', `${waiting} khách trong danh sách chờ có thể vào chỗ trống`);
    } else if (p.action === 'move' && p.startAt && p.endAt) {
      if (b.startAt === p.startAt) continue;
      if (overlaps(s.bookings, b.staffId, p.startAt, p.endAt, b.id)) {
        notify(
          'Khách xin đổi giờ nhưng bị trùng',
          `${who} muốn đổi sang ${hhmm(new Date(p.startAt))} ${shortDate(new Date(p.startAt))}. Gọi khách nhé.`,
          b.id,
        );
        continue;
      }
      s.updateBooking(b.id, { startAt: p.startAt, endAt: p.endAt });
      notify('Khách đổi giờ hẹn', `${who} · ${hhmm(new Date(p.startAt))} ${shortDate(new Date(p.startAt))}`, b.id);
    }
  }
}

/** Đánh giá và danh sách chờ: chỉ lưu trên máy để tiệm xem, không đẩy ngược lên máy chủ. */
function applyReviewsAndWaitlist(events: EventChange[]) {
  const s = useHen.getState();
  const reviews: Review[] = events
    .filter((e) => e.collection === 'hd_review' && !s.reviews.some((r) => r.id === e.id))
    .map((e) => {
      const p = e.payload as unknown as ReviewEv;
      return {
        id: e.id,
        bookingId: p.bookingId,
        stars: Number(p.stars) || 0,
        text: p.text || undefined,
        name: p.name || 'Khách',
        staffId: p.staffId,
        at: e.occurred_at ? Date.parse(e.occurred_at) : Date.now(),
      };
    });
  const waits: WaitItem[] = events
    .filter((e) => e.collection === 'hd_waitlist' && !s.waitlist.some((w) => w.id === e.id))
    .map((e) => {
      const p = e.payload as unknown as Omit<WaitItem, 'id' | 'at'>;
      return {
        ...p,
        id: e.id,
        serviceIds: p.serviceIds ?? [],
        at: e.occurred_at ? Date.parse(e.occurred_at) : Date.now(),
      };
    });
  if (!reviews.length && !waits.length) return;
  useHen.setState((x) => ({
    reviews: [...reviews, ...x.reviews].slice(0, 300),
    // Bỏ danh sách chờ của ngày đã qua.
    waitlist: [...waits, ...x.waitlist].filter(
      (w) => w.date >= new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10),
    ),
  }));
  for (const r of reviews.filter((x) => x.stars <= 3))
    notify(`Đánh giá ${r.stars} sao`, r.text ? `${r.name}: ${r.text}` : `${r.name} vừa đánh giá`);
  if (waits.length)
    notify(
      'Khách xin vào danh sách chờ',
      waits.map((w) => `${w.name} · ngày ${w.date.slice(8, 10)}/${w.date.slice(5, 7)}`).join(', '),
    );
}

let pulling = false;
/** Kéo thay đổi từ máy chủ (theo con trỏ). Gọi khi mở app, khi app quay lại và mỗi phút khi đang mở. */
export async function pull(): Promise<number> {
  const link = useHen.getState().cloud;
  if (!hasCloud() || !link || pulling) return 0;
  pulling = true;
  let n = 0;
  try {
    let cursor = link.cursor;
    for (;;) {
      const page = await rpc<{ changes: Change[]; cursor: number; has_more: boolean }>(
        'nc_sync_pull',
        { p_group: link.groupId, p_cursor: cursor, p_limit: 500 },
        { auth: true, timeoutMs: 20000 },
      );
      applyRecords(page.changes.filter((c): c is Extract<Change, { kind: 'r' }> => c.kind === 'r'));
      const events = page.changes.filter((c): c is EventChange => c.kind === 'e');
      applyWebBookings(events);
      applyCustomerChanges(events);
      applyReviewsAndWaitlist(events);
      n += page.changes.length;
      cursor = page.cursor;
      useHen.setState((s) => (s.cloud ? { cloud: { ...s.cloud, cursor } } : s));
      if (!page.has_more) break;
    }
  } catch (e) {
    // Bị xóa khỏi tiệm → tắt đồng bộ trên máy này, dữ liệu vẫn giữ.
    if (e instanceof CloudError && e.code === '42501') useHen.setState({ cloud: null });
    else throw e;
  } finally {
    pulling = false;
  }
  return n;
}

/** Chủ tiệm bật đồng bộ: tạo nhóm tiệm và đẩy toàn bộ dữ liệu hiện có. */
export async function enableCloud(): Promise<CloudLink> {
  const s = useHen.getState();
  const g = await rpc<{ id: string }>(
    'nc_create_group',
    { p_app: APP, p_kind: 'shop', p_name: s.shop.name || 'Tiệm' },
    { auth: true },
  );
  const link: CloudLink = { groupId: g.id, role: 'owner', slug: null, cursor: 0 };
  useHen.setState({ cloud: link });
  useOutbox.setState({ items: [] });
  await pushRecords(link, snapshot(g.id));
  await pull();
  return link;
}

/** Thợ / máy thứ hai vào tiệm bằng mã mời: dữ liệu trên máy được thay bằng dữ liệu của tiệm. */
export async function joinShop(code: string): Promise<void> {
  const g = await rpc<{ id: string; role: CloudLink['role'] }>('nc_join_group', { p_code: code }, { auth: true });
  useOutbox.setState({ items: [], conflicts: [] });
  useHen.setState({
    cloud: { groupId: g.id, role: g.role, slug: null, cursor: 0 },
    services: [],
    staff: [],
    customers: [],
    bookings: [],
    campaigns: [],
    setupDone: true,
  });
  await pull();
}

export const createInvite = () =>
  rpc<{ code: string; expires_at: string }>(
    'nc_create_invite',
    { p_group: useHen.getState().cloud!.groupId },
    { auth: true },
  );

/** Bật / tắt trang đặt lịch online với tên link (slug) của tiệm. */
export async function setBookingPage(slug: string, enabled: boolean) {
  const link = useHen.getState().cloud;
  if (!link) throw new Error('Chưa bật đồng bộ');
  const r = await rpc<{ slug: string }>(
    'nc_booking_claim',
    { p_group: link.groupId, p_slug: slug, p_enabled: enabled },
    { auth: true },
  );
  useHen.setState((s) => ({
    cloud: s.cloud ? { ...s.cloud, slug: enabled ? r.slug : null } : s.cloud,
    shop: { ...s.shop, slug: r.slug },
  }));
  useOutbox.getState().enqueue('shop.update', {});
  await pushPending();
}

/** Trang đặt lịch (GitHub Pages của repo, gọi thẳng máy chủ nam-cloud). */
export const BOOKING_BASE = 'https://huynhngochop.github.io/nam-app/dat-lich/';
export const bookingPageOn = () => cloudOn() && !!useHen.getState().cloud?.slug;
export const bookingUrl = (slug: string) => `${BOOKING_BASE}?s=${encodeURIComponent(slug)}`;

/**
 * Link riêng của khách ("Lịch của tôi": xem lịch, đổi / hủy, tem, đánh giá). Gửi kèm tin xác nhận nên chỉ chủ số
 * điện thoại nhận được. null khi chưa bật trang đặt lịch hoặc đang mất mạng.
 */
export async function customerLink(phone?: string): Promise<{ url: string; ref: string } | null> {
  const s = useHen.getState();
  const p9 = phone9(phone);
  if (!bookingPageOn() || p9.length !== 9 || !s.cloud) return null;
  let link = s.links[p9];
  if (!link) {
    try {
      link = await rpc<{ token: string; ref: string }>(
        'nc_hd_token',
        { p_group: s.cloud.groupId, p_phone: phone },
        { auth: true },
      );
      useHen.setState((x) => ({ links: { ...x.links, [p9]: link! } }));
    } catch {
      return null;
    }
  }
  return { url: `${bookingUrl(s.shop.slug)}&t=${encodeURIComponent(link.token)}`, ref: link.ref };
}
