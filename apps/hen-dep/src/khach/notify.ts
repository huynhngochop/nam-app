/**
 * Thông báo trên máy khách, không cần máy chủ gửi:
 * - nhắc lịch trước 24 giờ và 2 giờ;
 * - nhắc "tới lúc làm lại" theo chu kỳ dịch vụ;
 * - lúc mở app: báo giờ vàng hôm nay, thợ yêu thích còn giờ trống hôm nay (mỗi tiệm tối đa một lần mỗi ngày).
 * Đặt lại toàn bộ mỗi lần dữ liệu đổi, giống nhắc lịch của tiệm.
 */
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { hhmm, shortDate } from '@nam/core';
import { cycleOf, dueAt, freeSlots, vnDate } from '../loyalty';
import { useKhach } from './store';
import type { KShop } from './types';

const KIND = 'hd-khach';
const MAX = 50;
const HOUR = 3600000;

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('khach', {
    name: 'Lịch hẹn của tôi',
    importance: Notifications.AndroidImportance.HIGH,
  });
}

async function canNotify(ask: boolean) {
  const p = await Notifications.getPermissionsAsync();
  if (p.granted) return true;
  if (!ask || !p.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

type Job = { at: number; title: string; body: string; data: Record<string, string> };

/** Lịch sắp tới của khách ở một tiệm: từ "Lịch của tôi" nếu có link riêng, không thì từ yêu cầu đã gửi. */
export function upcomingOf(shop: KShop, now = Date.now()) {
  const fromMe = (shop.me?.bookings ?? []).filter((b) => b.status === 'confirmed' && b.startAt > now);
  const known = new Set((shop.me?.bookings ?? []).map((b) => b.id));
  const reqs = useKhach
    .getState()
    .requests.filter((r) => r.slug === shop.slug && r.startAt > now && !known.has(r.id))
    .map((r) => ({
      id: r.id,
      startAt: r.startAt,
      endAt: r.endAt,
      serviceIds: r.serviceIds,
      staffId: r.staffId,
      status: 'requested',
    }));
  return [...fromMe, ...reqs].sort((a, b) => a.startAt - b.startAt);
}

/** Lần làm gần nhất của từng dịch vụ (đã xong) → ngày nên làm lại. */
export function dueList(shop: KShop, now = Date.now()) {
  const last = new Map<string, number>();
  for (const b of shop.me?.bookings ?? [])
    if (b.status === 'completed')
      for (const id of b.serviceIds ?? []) last.set(id, Math.max(last.get(id) ?? 0, b.startAt));
  const out: { serviceId: string; name: string; lastAt: number; cycle: number; due: number }[] = [];
  for (const [serviceId, lastAt] of last) {
    const sv = shop.page?.services.find((s) => s.id === serviceId);
    if (!sv) continue;
    const cycle = cycleOf(sv);
    out.push({ serviceId, name: sv.name, lastAt, cycle, due: dueAt(lastAt, cycle) });
  }
  // Đã có lịch sắp tới thì không nhắc làm lại.
  const booked = new Set(upcomingOf(shop, now).flatMap((b) => b.serviceIds ?? []));
  return out.filter((x) => !booked.has(x.serviceId)).sort((a, b) => a.due - b.due);
}

export async function syncKhachNotifications({ ask = false, now = Date.now() } = {}) {
  if (Platform.OS === 'web') return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.content.data?.kind === KIND)
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
  const jobs: Job[] = [];
  for (const shop of useKhach.getState().shops) {
    for (const b of upcomingOf(shop, now)) {
      for (const h of [24, 2]) {
        const at = b.startAt - h * HOUR;
        if (at <= now + 60000) continue;
        jobs.push({
          at,
          title: `${h === 24 ? 'Ngày mai' : 'Còn 2 giờ'} bạn có hẹn ở ${shop.name}`,
          body: `${hhmm(new Date(b.startAt))} ${shortDate(new Date(b.startAt))}. Bấm để xem đường đi hoặc đổi giờ.`,
          data: { kind: KIND, slug: shop.slug, bookingId: b.id },
        });
      }
    }
    for (const d of dueList(shop, now)) {
      // Nhắc lúc 9 giờ sáng ngày tới hạn (giờ máy), nếu đã quá hạn thì không nhắc lại.
      const day = new Date(d.due);
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9).getTime();
      if (at <= now + 60000) continue;
      jobs.push({
        at,
        title: `Tới lúc làm lại ${d.name}`,
        body: `${shop.name} còn giờ trống. Bấm để đặt lại như lần trước.`,
        data: { kind: KIND, slug: shop.slug, rebook: d.serviceId },
      });
    }
  }
  if (!jobs.length || !(await canNotify(ask))) return;
  await ensureChannel();
  jobs.sort((a, b) => a.at - b.at);
  for (const j of jobs.slice(0, MAX))
    await Notifications.scheduleNotificationAsync({
      content: { title: j.title, body: j.body, data: j.data },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(j.at), channelId: 'khach' },
    });
}

/** Lúc mở app (sau khi tải dữ liệu tiệm): báo ngay giờ vàng và thợ yêu thích còn trống hôm nay. */
export async function checkTodayAlerts(now = Date.now()) {
  if (Platform.OS === 'web') return;
  const today = vnDate(now);
  const st = useKhach.getState();
  const alerts: Job[] = [];
  for (const shop of st.shops) {
    const page = shop.page;
    if (!page) continue;
    const g = page.extras.golden;
    if (g && g.date === today && shop.goldenSeen !== today) {
      alerts.push({
        at: now,
        title: `Giờ vàng hôm nay ở ${shop.name}: giảm ${g.pct}%`,
        body: `Từ ${g.from} đến ${g.to}. Bấm để đặt ngay.`,
        data: { kind: KIND, slug: shop.slug, book: '1' },
      });
      st.patchShop(shop.slug, { goldenSeen: today });
    }
    if (shop.favStaff.length && shop.favSeen !== today) {
      const svc = page.services[0]?.id;
      const free = svc
        ? shop.favStaff.find((id) => freeSlots(page, [svc], id, new Date(now), now).length > 0)
        : undefined;
      const who = page.staff.find((x) => x.id === free);
      if (who) {
        alerts.push({
          at: now,
          title: `${who.name} còn giờ trống hôm nay`,
          body: `Ở ${shop.name}. Bấm để chọn giờ.`,
          data: { kind: KIND, slug: shop.slug, book: '1', staffId: who.id },
        });
        st.patchShop(shop.slug, { favSeen: today });
      }
    }
  }
  if (!alerts.length || !(await canNotify(false))) return;
  await ensureChannel();
  for (const a of alerts.slice(0, 3))
    await Notifications.scheduleNotificationAsync({
      content: { title: a.title, body: a.body, data: a.data },
      trigger: null,
    });
}

/** Đặt lại thông báo (gộp 2 giây) khi danh sách tiệm hay lịch đổi. Trả về hàm hủy. */
export function watchKhachNotifications() {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const run = (ask: boolean) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => syncKhachNotifications({ ask }).catch(() => {}), 2000);
  };
  run(false);
  const unsub = useKhach.subscribe((s, p) => {
    if (s.shops !== p.shops || s.requests !== p.requests) run(s.requests !== p.requests);
  });
  return () => {
    if (timer) clearTimeout(timer);
    unsub();
  };
}

/** Bấm thông báo → mở đúng màn. */
export function onKhachTap(open: (data: Record<string, string>) => void) {
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    const d = r.notification.request.content.data as Record<string, string> | undefined;
    if (d?.kind === KIND) open(d);
  });
  return () => sub.remove();
}
