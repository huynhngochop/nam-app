import { useEffect } from 'react';
import { InteractionManager } from 'react-native';
import { initAds, type AdUnits } from '@nam/ads';

/**
 * Quảng cáo AdMob cho bản miễn phí (gói Pro sau này ẩn quảng cáo qua setAdsHidden).
 * Mã đơn vị thật đặt qua biến EXPO_PUBLIC_ADMOB_EDIT_VIDEO_* (hoặc ghi vào đây khi đã tạo trên AdMob);
 * chưa có thì bản thử dùng quảng cáo thử của Google, bản phát hành không hiện.
 * Vị trí (chủ app đã duyệt):
 * - banner cố định ngay trên thanh menu dưới; màn không có menu thì ở đáy màn hình;
 * - màn Xuất: khung vừa (MREC) giữa màn khi lượt xuất chạy quá 5 giây, mỗi lượt một lần, nút Dừng ở trên cùng;
 * - sau khi xuất: quảng cáo xen kẽ khi bấm Đóng hoặc Chia sẻ, bỏ qua 2 video đầu, cách nhau ít nhất 3 phút;
 * - có thưởng: người dùng tự bấm "Xem quảng cáo để mở" quyền lợi 24 giờ (src/monetize.ts).
 * Không có quảng cáo ở màn Chỉnh sửa, không quảng cáo khi mở app, không quảng cáo trong lưới mẫu. Nội dung mức G.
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
  mrec: {
    android: process.env.EXPO_PUBLIC_ADMOB_EDIT_VIDEO_ANDROID_MREC,
    ios: process.env.EXPO_PUBLIC_ADMOB_EDIT_VIDEO_IOS_MREC,
  },
  interstitial: {
    android: process.env.EXPO_PUBLIC_ADMOB_EDIT_VIDEO_ANDROID_INTERSTITIAL,
    ios: process.env.EXPO_PUBLIC_ADMOB_EDIT_VIDEO_IOS_INTERSTITIAL,
  },
  rewarded: {
    android: process.env.EXPO_PUBLIC_ADMOB_EDIT_VIDEO_ANDROID_REWARDED,
    ios: process.env.EXPO_PUBLIC_ADMOB_EDIT_VIDEO_IOS_REWARDED,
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
