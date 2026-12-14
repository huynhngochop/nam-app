import { customerStats, svcOf, useHen } from './store';
import { phone9, stampsOf } from './loyalty';
import { Booking, Package } from './types';

/** Thẻ liệu trình còn buổi dùng được cho lịch này (đúng dịch vụ, còn hạn). */
export function usablePackages(b: Booking): Package[] {
  const s = useHen.getState();
  const cust = s.customers.find((c) => c.id === b.customerId);
  return (cust?.packages ?? []).filter(
    (p) =>
      p.used < p.total &&
      (!p.expiresAt || p.expiresAt > Date.now()) &&
      (!p.serviceId || b.serviceIds.includes(p.serviceId)),
  );
}

/** Giá phải thu khi trừ một buổi thẻ liệu trình: bỏ giá dịch vụ của thẻ (thẻ chung thì bỏ cả lịch). */
export function priceWithPackage(b: Booking, pkg: Package, total: number) {
  if (!pkg.serviceId) return 0;
  const svc = svcOf([pkg.serviceId], useHen.getState().services)[0];
  return Math.max(0, total - (svc?.price ?? 0));
}

/**
 * Hoàn thành lịch: ghi tiền, trừ thẻ liệu trình, cộng tem thưởng (giới thiệu bạn ở lần làm đầu tiên, đi cùng bạn).
 * Trả về thông báo cho tiệm (khách vừa đủ tem để nhận quà).
 */
export function completeBooking(b: Booking, amount: number, method: 'cash' | 'transfer' | 'card', pkg?: Package) {
  const s = useHen.getState();
  const cust = s.customers.find((c) => c.id === b.customerId);
  const before = customerStats(b.customerId, s.bookings, s.services).visits;
  s.updateBooking(b.id, {
    status: 'completed',
    payment: { amount, method, paidAt: Date.now() },
    packageId: pkg?.id,
  });
  if (!cust) return null;
  const set = s.shop.settings;
  let bonus = cust.bonusStamps ?? 0;
  if (b.partySize && b.partySize > 1 && set.partyBonus) bonus += set.partyBonus;
  const packages = pkg
    ? (cust.packages ?? []).map((p) => (p.id === pkg.id ? { ...p, used: p.used + 1 } : p))
    : cust.packages;
  if (bonus !== (cust.bonusStamps ?? 0) || pkg) s.patchCustomer(cust.id, { bonusStamps: bonus || undefined, packages });

  // Người giới thiệu được 1 tem khi bạn mới làm xong lần đầu.
  if (before === 0 && cust.refPhone9) {
    const ref = s.customers.find((c) => c.id !== cust.id && phone9(c.phone) === cust.refPhone9);
    if (ref) s.patchCustomer(ref.id, { bonusStamps: (ref.bonusStamps ?? 0) + 1 });
  }
  const goal = set.stampGoal ?? 0;
  if (!goal) return null;
  const st = stampsOf(before + 1, bonus, goal);
  return st.current === 0 && st.total > 0
    ? `${cust.name} vừa đủ ${goal} tem${set.stampReward ? `: tặng ${set.stampReward}` : ''}`
    : null;
}
