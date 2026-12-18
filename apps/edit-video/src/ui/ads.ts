import { useEffect } from 'react';
import { InteractionManager } from 'react-native';
import { initAds, type AdUnits } from '@nam/ads';

/**
 * Quảng cáo AdMob cho bản miễn phí (gói Pro sau này ẩn quảng cáo qua setAdsHidden).
 * Mã đơn vị thật đặt qua biến EXPO_PUBLIC_ADMOB_EDIT_VIDEO_* (hoặc ghi vào đây khi đã tạo trên AdMob);
 * chưa có thì bản thử dùng quảng cáo thử của Google, bản phát hành không hiện.
 * Vị trí: banner cố định ngay trên thanh menu dưới; màn không có menu thì ở đáy màn hình.
 * Không đặt quảng cáo ở màn Chỉnh sửa và Xuất (timeline sát đáy, dễ bấm nhầm). Nội dung quảng cáo mức G.
 */
const UNITS: AdUnits = {
  banner: {
    android: process.env.EXPO_PUBLIC_ADMOB_EDIT_VIDEO_ANDROID_BANNER,
    ios: process.env.EXPO_PUBLIC_ADMOB_EDIT_VIDEO_IOS_BANNER,
  },
  native: {
    android: process.env.EXPO_PUBLIC_ADMOB_EDIT_VIDEO_ANDROID_NATIVE,
    ios: process.env.EXPO_PUBLIC_ADMOB_EDIT_VIDEO_IOS_NATIVE,
  },
};
/** Gọi một lần ở gốc app; SDK chỉ khởi động sau khi màn đầu vẽ xong. */
export function useAppAds(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const task = InteractionManager.runAfterInteractions(() => {
      void initAds({ units: UNITS, contentRating: 'G' });
    });
    return () => task.cancel();
  }, [enabled]);
}
