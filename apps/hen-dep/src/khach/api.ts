/** Gọi máy chủ phía khách. Không cần đăng nhập: tiệm theo mã (slug), khách theo link riêng (token). */
import { hasCloud, rpc } from '@nam/core';
import { useKhach } from './store';
import type { KDeposit, KMe, KPage, KRequest } from './types';

/** Lỗi máy chủ → câu dễ hiểu cho khách. */
export function errText(e: unknown) {
  const m = String((e as Error)?.message ?? e);
  if (/slot_taken/.test(m)) return 'Giờ này vừa có người đặt. Chọn giờ khác nhé.';
  if (/rate_limited/.test(m)) return 'Hôm nay bạn đã thao tác nhiều lần. Vui lòng gọi tiệm.';
  if (/bad_phone/.test(m)) return 'Số điện thoại chưa đúng.';
  if (/bad_name/.test(m)) return 'Bạn nhập tên giúp tiệm nhé.';
  if (/bad_time/.test(m)) return 'Giờ này không còn đặt được. Chọn giờ khác nhé.';
  if (/too_late/.test(m)) return 'Đã quá hạn tự đổi hoặc hủy. Vui lòng gọi tiệm.';
  if (/not_open/.test(m)) return 'Lịch này không còn đổi được.';
  if (/already/.test(m)) return 'Bạn đã đánh giá lần này rồi. Cảm ơn bạn!';
  if (/bad_link/.test(m)) return 'Link riêng đã cũ. Nhờ tiệm gửi lại link mới nhé.';
  if (/closed/.test(m)) return 'Tiệm đang tạm tắt đặt lịch online. Vui lòng gọi tiệm.';
  if (/not_found/.test(m)) return 'Không tìm thấy tiệm. Kiểm tra lại mã tiệm.';
  return 'Chưa kết nối được. Kiểm tra mạng rồi thử lại.';
}

export const cloudReady = () => hasCloud();

export { parseLink, validSlug } from './link';

/** Tải lại thông tin tiệm (và lịch của tôi nếu có link riêng). Lỗi mạng thì giữ dữ liệu cũ. */
export async function refreshShop(slug: string) {
  const st = useKhach.getState();
  const cur = st.shops.find((x) => x.slug === slug);
  const page = await rpc<KPage>('nc_hd_shop', { p_slug: slug });
  let me: KMe | undefined = cur?.me;
  if (cur?.token) {
    try {
      me = await rpc<KMe>('nc_hd_me', { p_slug: slug, p_token: cur.token });
    } catch (e) {
      if (/bad_link/.test(String((e as Error).message))) {
        useKhach.getState().patchShop(slug, { token: undefined, me: undefined });
        me = undefined;
      }
    }
  }
  useKhach
    .getState()
    .addShop(slug, { name: page.shop.name, page, me, ref: me?.ref ?? cur?.ref, fetchedAt: Date.now() });
  return { page, me };
}

/** Tải lại mọi tiệm (lúc mở app). */
export async function refreshAll() {
  const shops = useKhach.getState().shops;
  await Promise.all(shops.map((s) => refreshShop(s.slug).catch(() => null)));
}

export type BookInput = {
  slug: string;
  name: string;
  phone: string;
  serviceIds: string[];
  staffId: string | null;
  startAt: number;
  endAt: number;
  note?: string;
  party?: string[];
  ref?: string;
};

/** Gửi yêu cầu đặt lịch. Trả mã lịch và (nếu tiệm yêu cầu) thông tin chuyển cọc. */
export async function book(input: BookInput) {
  const r = await rpc<{ ok: boolean; ref: string; id: string; deposit?: KDeposit }>('nc_booking_request', {
    p_slug: input.slug,
    p: {
      name: input.name.trim(),
      phone: input.phone.trim(),
      serviceIds: input.serviceIds,
      staffId: input.staffId,
      startAt: input.startAt,
      note: input.note?.trim() ?? '',
      src: 'app',
      ref: input.ref,
      party: input.party?.filter((x) => x.trim().length >= 2),
    },
  });
  const req: KRequest = {
    id: r.id,
    slug: input.slug,
    ref: r.ref,
    startAt: input.startAt,
    endAt: input.endAt,
    serviceIds: input.serviceIds,
    staffId: input.staffId,
    party: input.party,
    deposit: r.deposit,
    at: Date.now(),
  };
  const st = useKhach.getState();
  st.addRequest(req);
  st.setProfile({ name: input.name.trim(), phone: input.phone.trim() });
  return req;
}

const tokenOf = (slug: string) => {
  const t = useKhach.getState().shops.find((x) => x.slug === slug)?.token;
  if (!t) throw new Error('bad_link');
  return t;
};

export async function cancelBooking(slug: string, bookingId: string) {
  await rpc('nc_hd_change', {
    p_slug: slug,
    p_token: tokenOf(slug),
    p_booking: bookingId,
    p_action: 'cancel',
    p_start: null,
  });
  await refreshShop(slug).catch(() => null);
}

export async function moveBooking(slug: string, bookingId: string, startAt: number) {
  await rpc('nc_hd_change', {
    p_slug: slug,
    p_token: tokenOf(slug),
    p_booking: bookingId,
    p_action: 'move',
    p_start: startAt,
  });
  await refreshShop(slug).catch(() => null);
}

export async function review(slug: string, bookingId: string, stars: number, text?: string) {
  await rpc('nc_hd_review', {
    p_slug: slug,
    p_token: tokenOf(slug),
    p_booking: bookingId,
    p_stars: stars,
    p_text: text ?? null,
  });
  await refreshShop(slug).catch(() => null);
}

export async function joinWaitlist(
  slug: string,
  p: { name: string; phone: string; date: string; serviceIds: string[]; staffId?: string | null; note?: string },
) {
  await rpc('nc_hd_waitlist', { p_slug: slug, p });
}
