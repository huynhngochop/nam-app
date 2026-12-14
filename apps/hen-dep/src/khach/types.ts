/** Dữ liệu phía khách: lấy từ máy chủ bằng mã tiệm (slug) và link riêng (token) do tiệm gửi. */
import type { Gift, Golden, Hours, Offers, Package, Season } from '../types';

export type KService = {
  id: string;
  name: string;
  group?: string | null;
  durationMin: number;
  price: number;
  staffIds: string[];
  cycleDays?: number | null;
};
export type KStaff = {
  id: string;
  name: string;
  shiftFrom?: string;
  shiftTo?: string;
  bio?: string | null;
  photo?: string | null;
};
export type KReview = { stars: number; text?: string | null; name: string; staffId?: string | null; at: string };

export type KExtras = {
  cancelBeforeH: number;
  stampGoal: number;
  stampReward?: string | null;
  gifts: Gift[];
  vipVisits: number;
  vipSpend: number;
  vipPerks?: string | null;
  offers: Offers | Record<string, never>;
  golden: Golden | null;
  seasons: Season[];
  referralPct: number;
  partyBonus: number;
  deposit: boolean;
  photos: string[];
  reviews: { count: number; avg: number | null; latest: KReview[] };
};

export type KPage = {
  shop: {
    name: string;
    type?: string;
    address?: string;
    phone?: string;
    hours?: Hours;
    minLeadMin?: number;
    slotStepMin?: number;
    bufferMin?: number;
  };
  services: KService[];
  staff: KStaff[];
  busy: { staffId: string | null; startAt: number; endAt: number }[];
  extras: KExtras;
};

export type KBooking = {
  id: string;
  code?: string;
  startAt: number;
  endAt: number;
  status: string;
  serviceIds: string[];
  staffId?: string | null;
  discountPct?: number | null;
  amount?: number | null;
};

export type KMe = {
  ref: string;
  name?: string | null;
  visits: number;
  spend: number;
  noShows: number;
  bonusStamps: number;
  packages: Package[];
  bookings: KBooking[];
  reviewed: string[];
  pending: { bookingId: string; action: 'cancel' | 'move'; startAt?: number; at: string }[];
};

export type KDeposit = { amount: number; bin: string; account: string; holder?: string; info: string };

/** Một tiệm khách đã thêm. token có khi khách mở link riêng tiệm gửi. */
export type KShop = {
  slug: string;
  name: string;
  token?: string;
  ref?: string;
  /** Mã giới thiệu của người đã giới thiệu mình (dùng ở lần đặt đầu). */
  referredBy?: string;
  favStaff: string[];
  page?: KPage;
  me?: KMe;
  fetchedAt?: number;
  /** Lần cuối báo "giờ vàng" (theo ngày) để không báo lặp. */
  goldenSeen?: string;
  /** Giờ trống thợ yêu thích đã báo (theo ngày). */
  favSeen?: string;
};

/** Yêu cầu đặt lịch gửi từ máy này (chưa có link riêng thì chỉ biết tới đây). */
export type KRequest = {
  id: string;
  slug: string;
  ref: string;
  startAt: number;
  endAt: number;
  serviceIds: string[];
  staffId?: string | null;
  party?: string[];
  deposit?: KDeposit;
  at: number;
};

/** Sổ làm đẹp: chỉ lưu trên máy khách. */
export type KJournal = {
  id: string;
  at: number;
  slug?: string;
  shopName?: string;
  serviceIds?: string[];
  serviceNames?: string;
  staffId?: string | null;
  note?: string;
  before?: string;
  after?: string;
  /** Khách đồng ý cho tiệm xem ảnh (chỉ khi chính khách gửi). */
  consent?: boolean;
};
