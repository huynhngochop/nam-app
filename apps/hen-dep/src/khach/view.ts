/** Tiện ích hiển thị phía khách. */
import { Linking } from 'react-native';
import { STATUS_LABEL, type BookingStatus } from '../types';
import { BOOKING_BASE } from '../cloudSync';
import type { KPage, KShop } from './types';

export const statusLabel = (s: string) =>
  s === 'requested' ? 'Chờ tiệm xác nhận' : (STATUS_LABEL[s as BookingStatus] ?? s);

export const serviceNames = (page: KPage | undefined, ids: string[] = []) =>
  ids
    .map((id) => page?.services.find((s) => s.id === id)?.name)
    .filter(Boolean)
    .join(', ') || 'Dịch vụ';

export const staffName = (page: KPage | undefined, id?: string | null) =>
  (id && page?.staff.find((s) => s.id === id)?.name) || null;

const z = (ms: number) =>
  new Date(ms)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

/** Thêm vào Google Lịch (mở trình duyệt / app Lịch). Không cần quyền đọc lịch của máy. */
export function calendarUrl(shop: KShop, b: { startAt: number; endAt: number; serviceIds: string[] }) {
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${serviceNames(shop.page, b.serviceIds)} · ${shop.name}`,
    dates: `${z(b.startAt)}/${z(b.endAt)}`,
    location: shop.page?.shop.address ?? '',
    details: 'Đặt qua app Hẹn Đẹp',
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

export const mapsUrl = (address: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

/** Link mời bạn đặt lịch (có mã giới thiệu để cả hai được ưu đãi). */
export const inviteUrl = (slug: string, ref?: string) =>
  `${BOOKING_BASE}?s=${encodeURIComponent(slug)}${ref ? `&ref=${ref}` : ''}`;

export const open = (url: string) => Linking.openURL(url).catch(() => {});
export const call = (phone?: string) => (phone ? open(`tel:${phone.replace(/[^0-9+]/g, '')}`) : undefined);
