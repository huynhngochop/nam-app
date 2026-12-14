import { Linking, Platform } from 'react-native';
import { getConfig, hhmm, shortDate } from '@nam/core';
import { Booking, Customer, Service, Shop } from './types';
import { svcOf } from './store';
import { bookingPageOn, bookingUrl } from './cloudSync';

/** Có máy chủ Hẹn Đẹp (trang đặt lịch, gửi Zalo tự động, cọc). Chưa có thì app chạy hoàn toàn trên máy. */
export const hasServer = () => !!getConfig().apiBaseUrl;

/** Cách khách đặt lịch, ghi trong tin nhắn: link trang đặt lịch khi đã bật, không thì số điện thoại của tiệm. */
export function bookingContact(shop: Shop) {
  if (bookingPageOn()) return bookingUrl(shop.slug).replace('https://', '');
  if (hasServer()) return `hendep.app/${shop.slug}`;
  return shop.phone ? `gọi/nhắn ${shop.phone}` : shop.name;
}

const when = (b: Booking) => `${hhmm(new Date(b.startAt))} ${shortDate(new Date(b.startAt))}`;

/** link: link riêng của khách (xem lịch, tự đổi / hủy, tích tem). Không có thì để số điện thoại của tiệm. */
export function confirmText(shop: Shop, cust: Customer, b: Booking, services: Service[], link?: string | null) {
  const svc = svcOf(b.serviceIds, services)
    .map((x) => x.name)
    .join(', ');
  const offer = b.discountPct ? ` Ưu đãi ${b.offerLabel ?? ''} giảm ${b.discountPct}%.`.replace('  ', ' ') : '';
  const deposit =
    b.deposit && !b.deposit.paid ? ` Vui lòng chuyển cọc ${b.deposit.amount.toLocaleString('vi-VN')}đ để giữ chỗ.` : '';
  const more = link
    ? ` Xem lịch, đổi / hủy và tích tem: ${link.replace('https://', '')}`
    : shop.phone
      ? ` Đổi / hủy lịch: ${shop.phone}.`
      : '';
  return `${shop.name} xác nhận lịch hẹn của ${cust.name}: ${svc}, ${when(b)}. Mã ${b.code}.${offer}${deposit}${more}`;
}

export function reminderText(shop: Shop, cust: Customer, b: Booking) {
  const addr = shop.address ? ` tại ${shop.address}` : '';
  return `${shop.name} nhắc ${cust.name}: bạn có lịch hẹn ${when(b)}${addr}. Hẹn gặp bạn!`;
}

/**
 * Mở app Tin nhắn với nội dung soạn sẵn (người dùng bấm gửi). Không cần máy chủ, không tốn phí ZNS.
 * iOS dùng "&body=", Android dùng "?body=".
 */
export async function openSms(phone: string, body: string) {
  const sep = Platform.OS === 'ios' ? '&' : '?';
  const url = `sms:${phone.replace(/[^\d+]/g, '')}${sep}body=${encodeURIComponent(body)}`;
  await Linking.openURL(url);
}

export function thanksText(shop: Shop, cust: Customer, link?: string | null) {
  const how = link
    ? `Chấm sao và xem tem của bạn tại: ${link.replace('https://', '')}`
    : 'Trả lời tin này để góp ý giúp tiệm nhé.';
  return `Cảm ơn ${cust.name} đã ghé ${shop.name} hôm nay! Bạn thấy dịch vụ thế nào? ${how}`;
}

/** Nhắc khách đến hạn làm lại (đồng hồ độ mới), kèm link đặt lại 1 chạm. */
export function dueText(shop: Shop, cust: Customer, service: string, link?: string | null) {
  const book = link ? ` Đặt lại 1 chạm: ${link.replace('https://', '')}` : ` Đặt lịch: ${bookingContact(shop)}`;
  return `${shop.name} chào ${cust.name}! Đã tới lúc làm mới ${service.toLowerCase()} rồi đó.${book}`;
}
