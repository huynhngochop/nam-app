import mobileAds, {
  AdsConsent,
  AdsConsentPrivacyOptionsRequirementStatus,
  MaxAdContentRating,
} from 'react-native-google-mobile-ads';
import { getAdsState, setAdsState, type AdUnits } from './state';

let started = false;

/**
 * Khởi tạo quảng cáo một lần khi mở app: hỏi đồng ý theo quy định (UMP, chỉ hiện ở nơi luật yêu cầu),
 * giới hạn nội dung quảng cáo, rồi khởi tạo SDK. Lỗi gì cũng bỏ qua: app vẫn chạy, chỉ không có quảng cáo.
 */
export async function initAds(opts: { units: AdUnits; contentRating?: 'G' | 'PG' | 'T' }) {
  setAdsState({ units: opts.units, contentRating: opts.contentRating ?? getAdsState().contentRating });
  if (started) return;
  started = true;
  try {
    await AdsConsent.gatherConsent();
  } catch {
    // không hỏi được (mất mạng…): dùng lựa chọn đã lưu từ lần trước
  }
  try {
    const info = await AdsConsent.getConsentInfo();
    setAdsState({
      privacyOptionsRequired:
        info.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED,
    });
    // Nơi luật yêu cầu mà người dùng chưa chọn: chưa được gọi quảng cáo (chính sách của Google).
    if (!info.canRequestAds) {
      started = false;
      return;
    }
  } catch {
    // không đọc được trạng thái đồng ý: vẫn khởi tạo như trước
  }
  try {
    const rating = getAdsState().contentRating;
    await mobileAds().setRequestConfiguration({
      maxAdContentRating:
        rating === 'G' ? MaxAdContentRating.G : rating === 'T' ? MaxAdContentRating.T : MaxAdContentRating.PG,
      tagForChildDirectedTreatment: false,
      tagForUnderAgeOfConsent: false,
    });
    await mobileAds().initialize();
    setAdsState({ ready: true });
  } catch {
    started = false;
  }
}

/** Người dùng đã mua gói không quảng cáo (hoặc gói trả phí của app) thì ẩn mọi quảng cáo. */
export function setAdsHidden(hidden: boolean) {
  if (getAdsState().hidden !== hidden) setAdsState({ hidden });
}

/**
 * Mở bảng "Tuỳ chọn quyền riêng tư" của Google (UMP) để người dùng đổi lựa chọn đồng ý quảng cáo.
 * Gắn vào một nút trong Cài đặt, chỉ hiện khi usePrivacyOptionsRequired() là true.
 */
export async function showPrivacyOptions(): Promise<void> {
  try {
    await AdsConsent.showPrivacyOptionsForm();
  } catch {
    return;
  }
  try {
    const info = await AdsConsent.getConsentInfo();
    if (info.canRequestAds && !getAdsState().ready) {
      started = false;
      await initAds({ units: getAdsState().units, contentRating: getAdsState().contentRating });
    }
  } catch {
    // bỏ qua
  }
}
