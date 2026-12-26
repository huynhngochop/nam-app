import { useEffect } from 'react';
import { initAds, type AdUnits } from '@nam/ads';

/**
 * Quảng cáo AdMob. App miễn phí hoàn toàn, không có gói ẩn quảng cáo.
 * Banner Android: mã thật ghi sẵn dưới đây (biến EXPO_PUBLIC_ADMOB_KHOE_LAI_* nếu đặt sẽ ghi đè).
 * Bản chạy thử (dev, máy ảo CI) luôn dùng quảng cáo thử của Google; dạng chưa có mã thật thì không hiện.
 * Vị trí: banner cố định ngay trên thanh menu dưới; màn không có menu thì ở đáy màn hình.
 * Không đặt quảng cáo ở màn Đồng ý điều khoản, Điều khoản và Kiểm tra an toàn. Nội dung quảng cáo mức G.
 */
const UNITS: AdUnits = {
  banner: {
    android: process.env.EXPO_PUBLIC_ADMOB_KHOE_LAI_ANDROID_BANNER || 'ca-app-pub-3572139488685748/3930394611',
    ios: process.env.EXPO_PUBLIC_ADMOB_KHOE_LAI_IOS_BANNER,
  },
  native: {
    android: process.env.EXPO_PUBLIC_ADMOB_KHOE_LAI_ANDROID_NATIVE,
    ios: process.env.EXPO_PUBLIC_ADMOB_KHOE_LAI_IOS_NATIVE,
  },
};

/** Gọi một lần ở gốc app, sau khi người dùng đã đồng ý điều khoản. */
export function useAppAds(enabled: boolean) {
  useEffect(() => {
    if (enabled) void initAds({ units: UNITS, contentRating: 'G' });
  }, [enabled]);
}
