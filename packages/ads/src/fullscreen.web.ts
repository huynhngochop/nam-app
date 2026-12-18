/** Bản web không có quảng cáo. */
export function preloadInterstitial(): void {}
export function showInterstitial(): Promise<boolean> {
  return Promise.resolve(false);
}
export function rewardedAvailable(): boolean {
  return false;
}
export function preloadRewarded(): void {}
export type RewardOutcome = 'earned' | 'dismissed' | 'unavailable';
export function showRewarded(_waitMs?: number): Promise<RewardOutcome> {
  return Promise.resolve('unavailable');
}
