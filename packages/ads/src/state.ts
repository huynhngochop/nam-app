import { useSyncExternalStore } from 'react';

/**
 * Trạng thái quảng cáo dùng chung trong app: đã khởi tạo xong chưa, có đang ẩn (người dùng đã mua gói) không,
 * và mã đơn vị quảng cáo của app. Không lưu xuống máy.
 */
type PlatformUnit = { android?: string; ios?: string };
export type AdUnits = {
  banner?: PlatformUnit;
  native?: PlatformUnit;
  /** Khung vừa 300×250 (MREC), ví dụ lúc chờ xuất video. */
  mrec?: PlatformUnit;
  /** Toàn màn hình, người dùng tự đóng. */
  interstitial?: PlatformUnit;
  /** Có thưởng: người dùng chủ động xem để mở một tính năng. */
  rewarded?: PlatformUnit;
};
export type AdFormat = keyof AdUnits;

type AdsState = {
  ready: boolean;
  hidden: boolean;
  units: AdUnits;
  contentRating: 'G' | 'PG' | 'T';
  /** Nơi luật yêu cầu (EU, Anh…): app phải có nút để người dùng đổi lựa chọn quyền riêng tư. */
  privacyOptionsRequired: boolean;
};

let state: AdsState = { ready: false, hidden: false, units: {}, contentRating: 'PG', privacyOptionsRequired: false };
const listeners = new Set<() => void>();

export function getAdsState(): AdsState {
  return state;
}
export function setAdsState(patch: Partial<AdsState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
/** Có hiện quảng cáo lúc này không: SDK đã sẵn sàng và người dùng không thuộc gói không quảng cáo. */
export function useAdsVisible(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => state.ready && !state.hidden,
    () => false,
  );
}

/** Có cần hiện nút "Tuỳ chọn quyền riêng tư" (UMP) trong Cài đặt không. */
export function usePrivacyOptionsRequired(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => state.privacyOptionsRequired,
    () => false,
  );
}
