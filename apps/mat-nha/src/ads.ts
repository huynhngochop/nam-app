import { useEffect } from 'react';
import { initAds, type AdUnits } from '@nam/ads';

/**
 * Quảng cáo AdMob. Gói Pro ẩn quảng cáo (setAdsHidden trong _layout).
 * Mã đơn vị thật đặt qua biến EXPO_PUBLIC_ADMOB_MAT_NHA_* (hoặc ghi vào đây khi đã tạo trên AdMob);
 * chưa có thì bản thử dùng quảng cáo thử của Google, bản phát hành không hiện.
 * Vị trí: banner cố định ngay trên thanh menu dưới; màn không có menu thì ở đáy màn hình.
 * Không đặt quảng cáo ở màn xem camera toàn màn hình, xem lại và thêm camera. Nội dung quảng cáo mức G.
 */
const UNITS: AdUnits = {
  banner: {
    android: process.env.EXPO_PUBLIC_ADMOB_MAT_NHA_ANDROID_BANNER,
    ios: process.env.EXPO_PUBLIC_ADMOB_MAT_NHA_IOS_BANNER,
  },
  native: {
    android: process.env.EXPO_PUBLIC_ADMOB_MAT_NHA_ANDROID_NATIVE,
    ios: process.env.EXPO_PUBLIC_ADMOB_MAT_NHA_IOS_NATIVE,
  },
};

/** Gọi một lần ở gốc app, sau khi người dùng đã đồng ý điều khoản. */
export function useAppAds(enabled: boolean) {
  useEffect(() => {
    if (enabled) void initAds({ units: UNITS, contentRating: 'G' });
  }, [enabled]);
}
