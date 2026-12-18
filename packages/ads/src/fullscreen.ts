import { AdEventType, InterstitialAd, RewardedAd, RewardedAdEventType } from 'react-native-google-mobile-ads';
import { getAdsState } from './state';
import { requestOptions, unitId } from './units';

/**
 * Quảng cáo toàn màn hình (xen kẽ) và có thưởng. Mỗi loại giữ đúng một quảng cáo đã tải sẵn; gọi preload*() sớm (ví dụ
 * lúc đang xuất video) để show*() mở ngay, không bắt người dùng chờ tải. Không có mạng, chưa có mã hay người dùng đã mua
 * gói không quảng cáo thì các hàm trả về ngay, app chạy tiếp như không có quảng cáo.
 */

type Slot<A> = { ad: A | null; unit: string | null; loaded: boolean; loading: boolean };

const inter: Slot<InterstitialAd> = { ad: null, unit: null, loaded: false, loading: false };
const reward: Slot<RewardedAd> = { ad: null, unit: null, loaded: false, loading: false };

function allowed(): boolean {
  const s = getAdsState();
  return s.ready && !s.hidden;
}

/** Tải sẵn một quảng cáo xen kẽ (không làm gì nếu đã có hoặc đang tải). */
export function preloadInterstitial(): void {
  const unit = unitId('interstitial');
  if (!allowed() || !unit || inter.loading || (inter.loaded && inter.unit === unit)) return;
  const ad = InterstitialAd.createForAdRequest(unit, requestOptions());
  Object.assign(inter, { ad, unit, loaded: false, loading: true });
  const offs = [
    ad.addAdEventListener(AdEventType.LOADED, () => Object.assign(inter, { loaded: true, loading: false })),
    ad.addAdEventListener(AdEventType.ERROR, () => {
      Object.assign(inter, { ad: null, loaded: false, loading: false });
      offs.forEach((off) => off());
    }),
  ];
  ad.load();
}

/** Mở quảng cáo xen kẽ đã tải sẵn; xong khi người dùng đóng. false nếu chưa có quảng cáo nào sẵn sàng. */
export function showInterstitial(): Promise<boolean> {
  const ad = inter.ad;
  if (!allowed() || !ad || !inter.loaded) return Promise.resolve(false);
  Object.assign(inter, { ad: null, loaded: false });
  return new Promise((resolve) => {
    const offs: (() => void)[] = [];
    const done = (shown: boolean) => {
      offs.forEach((off) => off());
      resolve(shown);
    };
    offs.push(ad.addAdEventListener(AdEventType.CLOSED, () => done(true)));
    offs.push(ad.addAdEventListener(AdEventType.ERROR, () => done(false)));
    ad.show().catch(() => done(false));
  });
}

/** Có mã quảng cáo có thưởng để dùng không (không xét mạng). Không có thì app nên mở tính năng miễn phí. */
export function rewardedAvailable(): boolean {
  return allowed() && !!unitId('rewarded');
}

/** Tải sẵn một quảng cáo có thưởng. */
export function preloadRewarded(): void {
  const unit = unitId('rewarded');
  if (!allowed() || !unit || reward.loading || (reward.loaded && reward.unit === unit)) return;
  const ad = RewardedAd.createForAdRequest(unit, requestOptions());
  Object.assign(reward, { ad, unit, loaded: false, loading: true });
  const offs = [
    ad.addAdEventListener(RewardedAdEventType.LOADED, () => Object.assign(reward, { loaded: true, loading: false })),
    ad.addAdEventListener(AdEventType.ERROR, () => {
      Object.assign(reward, { ad: null, loaded: false, loading: false });
      offs.forEach((off) => off());
    }),
  ];
  ad.load();
}

export type RewardOutcome = 'earned' | 'dismissed' | 'unavailable';

/**
 * Mở quảng cáo có thưởng (người dùng đã bấm "Xem quảng cáo"). Chưa tải xong thì chờ tối đa waitMs.
 * 'earned': xem đủ, mở phần thưởng. 'dismissed': đóng sớm. 'unavailable': không có quảng cáo (mất mạng, hết quảng cáo).
 */
export async function showRewarded(waitMs = 8000): Promise<RewardOutcome> {
  if (!allowed() || !unitId('rewarded')) return 'unavailable';
  preloadRewarded();
  const until = Date.now() + waitMs;
  while (!reward.loaded && reward.loading && Date.now() < until) await new Promise((r) => setTimeout(r, 200));
  const ad = reward.ad;
  if (!ad || !reward.loaded) return 'unavailable';
  Object.assign(reward, { ad: null, loaded: false });
  return new Promise((resolve) => {
    let earned = false;
    const offs: (() => void)[] = [];
    const done = (outcome: RewardOutcome) => {
      offs.forEach((off) => off());
      resolve(outcome);
    };
    offs.push(ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => (earned = true)));
    offs.push(ad.addAdEventListener(AdEventType.CLOSED, () => done(earned ? 'earned' : 'dismissed')));
    offs.push(ad.addAdEventListener(AdEventType.ERROR, () => done(earned ? 'earned' : 'unavailable')));
    ad.show().catch(() => done('unavailable'));
  });
}
