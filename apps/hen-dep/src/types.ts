export type Role = 'owner' | 'manager' | 'stylist' | 'assistant';
export type Hours = { day: number; open: boolean; from: string; to: string }[];
export type ShopSettings = {
  selfBooking: boolean;
  minLeadMin: number;
  cancelBeforeH: number;
  bufferMin: number;
  slotStepMin: number;
  remind24h: boolean;
  remind2h: boolean;
  askReview: boolean;
  depositForNoShow: boolean;
  vipVisits: number;
  vipSpend: number;
  /* ---- Thu hút khách (mọi trường tùy chọn: dữ liệu cũ vẫn đọc được) ---- */
  /** Thẻ tích tem: số lần làm để được quà (0 = tắt) và quà đó. */
  stampGoal?: number;
  stampReward?: string;
  /** Quà theo mốc tem, không quay số (khuyến mại may rủi phải đăng ký với Sở Công Thương). */
  gifts?: Gift[];
  vipPerks?: string;
  offers?: Offers;
  /** Giờ vàng hôm nay: tiệm bấm một lần, chỉ có hiệu lực trong ngày ghi ở date. */
  golden?: Golden | null;
  seasons?: Season[];
  /** Giới thiệu bạn: bạn mới được giảm referralPct %, người giới thiệu được 1 tem. */
  referralPct?: number;
  /** Đi cùng bạn: mỗi người trong nhóm được thêm số tem này. */
  partyBonus?: number;
  /** Tài khoản nhận cọc / chuyển khoản (VietQR). */
  bank?: Bank | null;
  depositAmount?: number;
};
export type Gift = { at: number; label: string };
export type SlowHours = { days: number[]; from: string; to: string; pct: number };
export type Offers = { newPct?: number; birthdayPct?: number; slow?: SlowHours | null };
export type Golden = { date: string; from: string; to: string; pct: number };
export type Season = { id: string; name: string; from: string; to: string; opensAt: string; on: boolean };
export type Bank = { bin: string; account: string; holder: string };
export type Package = {
  id: string;
  name: string;
  serviceId?: string;
  total: number;
  used: number;
  price: number;
  soldAt: number;
  expiresAt?: number;
};
export type Review = {
  id: string;
  bookingId: string;
  stars: number;
  text?: string;
  name: string;
  staffId?: string;
  at: number;
};
export type WaitItem = {
  id: string;
  name: string;
  phone: string;
  date: string;
  serviceIds: string[];
  staffId?: string | null;
  note?: string;
  at: number;
  done?: boolean;
};
export type Shop = {
  name: string;
  type: string;
  address: string;
  phone: string;
  slug: string;
  hours: Hours;
  settings: ShopSettings;
  /** Ảnh tác phẩm (link ảnh đã nén trên máy chủ), tối đa 12. */
  photos?: string[];
  /** Đánh giá tiệm đã ẩn khỏi trang khách (id). */
  hiddenReviews?: string[];
};
export type Service = {
  id: string;
  group: string;
  name: string;
  durationMin: number;
  price: number;
  staffIds: string[];
  visible: boolean;
  order: number;
  /** Bao lâu nên làm lại (ngày). Trống = đoán theo tên dịch vụ. */
  cycleDays?: number;
};
export type Staff = {
  id: string;
  name: string;
  phone?: string;
  role: Role;
  shiftFrom: string;
  shiftTo: string;
  onlineToday: boolean;
  commissionPct: number;
  bio?: string;
  photo?: string;
};
export type Customer = {
  id: string;
  name: string;
  phone?: string;
  birthday?: string;
  note?: string;
  createdAt: number;
  marketingConsent: boolean;
  /** Tem tặng thêm (giới thiệu bạn, đi cùng bạn). */
  bonusStamps?: number;
  /** Quà theo mốc đã nhận (số tem của mốc). */
  giftsTaken?: number[];
  packages?: Package[];
  /** 9 số cuối SĐT của người đã giới thiệu khách này. */
  refPhone9?: string;
};
export type BookingStatus = 'confirmed' | 'checked_in' | 'in_service' | 'completed' | 'cancelled' | 'no_show';
export type Booking = {
  id: string;
  code: string;
  customerId: string;
  staffId: string;
  serviceIds: string[];
  startAt: number;
  endAt: number;
  status: BookingStatus;
  source: 'zalo' | 'facebook' | 'maps' | 'qr' | 'web' | 'app' | 'manual';
  customerNote?: string;
  payment?: { amount: number; method: 'cash' | 'transfer' | 'card'; paidAt: number };
  synced: boolean;
  /** Ưu đãi tự áp khi khách đặt (giờ vắng, giờ vàng, sinh nhật, khách mới, được giới thiệu). */
  discountPct?: number;
  offerLabel?: string;
  /** Trừ một buổi của thẻ liệu trình khi hoàn thành. */
  packageId?: string;
  /** Số người đi cùng (đặt nhóm). */
  partySize?: number;
  /** Tiền cọc khách cần chuyển (khách hay bỏ hẹn). */
  deposit?: { amount: number; paid: boolean };
};
export type Campaign = {
  id: string;
  audience: 'lapsed' | 'vip' | 'custom';
  count: number;
  message: string;
  sentAt: number;
};
/**
 * Gói của tiệm. 'trial' = giai đoạn miễn phí (tới hết 31/12/2027). 'year' = gói năm 299.000đ.
 * basic / standard / chain là gói tháng cũ, chỉ còn để đọc dữ liệu đã lưu.
 */
export type Plan = {
  code: 'trial' | 'year' | 'basic' | 'standard' | 'chain';
  cycle?: 'month' | 'year';
  trialEndsAt: number;
  paidUntil?: number;
};
/** Hết 31/12/2027 giờ Việt Nam. */
export const FREE_UNTIL = Date.UTC(2027, 11, 31, 17, 0, 0);
export const YEAR_PRICE = 299000;

export const SOURCE_LABEL: Record<Booking['source'], string> = {
  zalo: 'Link Zalo',
  facebook: 'Facebook',
  maps: 'Google Maps',
  qr: 'Mã QR',
  web: 'Trang đặt lịch',
  app: 'App Hẹn Đẹp',
  manual: 'Tạo tay',
};
export const STATUS_LABEL: Record<BookingStatus, string> = {
  confirmed: 'Đã xác nhận',
  checked_in: 'Đã đến',
  in_service: 'Đang làm',
  completed: 'Hoàn thành',
  cancelled: 'Đã hủy',
  no_show: 'Không đến',
};
export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Chủ tiệm',
  manager: 'Quản lý',
  stylist: 'Thợ',
  assistant: 'Phụ việc',
};
