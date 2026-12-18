import { useEffect } from 'react';
import { initAds, type AdUnits } from '@nam/ads';

/**
 * Quảng cáo AdMob. App miễn phí hoàn toàn, không có gói ẩn quảng cáo.
 * Mã đơn vị thật đặt qua biến EXPO_PUBLIC_ADMOB_HAIR_STYLE_* (hoặc ghi vào đây khi đã tạo trên AdMob);
 * chưa có thì bản thử dùng quảng cáo thử của Google, bản phát hành không hiện.
 * Vị trí: banner cố định ngay trên thanh menu dưới; màn không có menu thì ở đáy màn hình.
 * Không đặt quảng cáo ở màn camera, màn đang phân tích và màn đồng ý gửi ảnh AI. Nội dung quảng cáo mức G.
 */
const UNITS: AdUnits = {
  banner: {
    android: process.env.EXPO_PUBLIC_ADMOB_HAIR_STYLE_ANDROID_BANNER,
    ios: process.env.EXPO_PUBLIC_ADMOB_HAIR_STYLE_IOS_BANNER,
  },
  native: {
    android: process.env.EXPO_PUBLIC_ADMOB_HAIR_STYLE_ANDROID_NATIVE,
    ios: process.env.EXPO_PUBLIC_ADMOB_HAIR_STYLE_IOS_NATIVE,
  },
};

/** Gọi một lần ở gốc app, sau khi xem xong phần giới thiệu. */
export function useAppAds(enabled: boolean) {
  useEffect(() => {
    if (enabled) void initAds({ units: UNITS, contentRating: 'G' });
  }, [enabled]);
}
