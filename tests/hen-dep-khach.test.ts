// Hẹn Đẹp · phía khách và thu hút khách: tem, quà, ưu đãi, mùa lễ, giờ trống, VietQR, link, phân vai trò.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bestOffer,
  crc16,
  cycleOf,
  dayBookable,
  discounted,
  freeSlots,
  freshness,
  giftsOf,
  horizonDays,
  seasonPresets,
  stampsOf,
  vietQr,
} from '../apps/hen-dep/src/loyalty';
import { parseLink } from '../apps/hen-dep/src/khach/link';
import { KHACH_HOME, redirectFor } from '../apps/hen-dep/src/access';

const DAY = 86400000;
// 10:00 thứ Hai 14/12/2026 giờ Việt Nam
const MON_10 = Date.parse('2026-12-14T10:00:00+07:00');

test('tem: tính vòng, tem tặng cộng vào, tắt khi goal = 0', () => {
  assert.deepEqual(stampsOf(7, 1, 5), { total: 8, current: 3, rewards: 1, goal: 5 });
  assert.equal(stampsOf(3, 0, 0).current, 0);
});

test('quà theo mốc: mốc đã tới mà chưa trao, và mốc kế tiếp', () => {
  const gifts = [
    { at: 10, label: 'C' },
    { at: 3, label: 'A' },
    { at: 5, label: 'B' },
  ];
  const r = giftsOf(5, gifts, [3]);
  assert.deepEqual(
    r.ready.map((g) => g.label),
    ['B'],
  );
  assert.equal(r.next?.label, 'C');
});

test('chu kỳ làm lại: tiệm ghi thì lấy, không thì đoán theo tên', () => {
  assert.equal(cycleOf({ name: 'Uốn sóng', cycleDays: 45 }), 45);
  assert.equal(cycleOf({ name: 'Nhuộm nâu' }), 60);
  assert.equal(cycleOf({ name: 'Sơn gel' }), 21);
  assert.equal(cycleOf({ name: 'Cắt tóc nam', group: null }), 30);
  assert.equal(freshness(MON_10, 30, MON_10 + 15 * DAY), 0.5);
  assert.equal(freshness(MON_10, 30, MON_10 + 40 * DAY), 0);
});

test('ưu đãi: lấy mức cao nhất, không cộng dồn', () => {
  const s = {
    offers: { newPct: 10, birthdayPct: 15, slow: { days: [1], from: '09:00', to: '11:00', pct: 20 } },
    golden: { date: '2026-12-14', from: '10:00', to: '12:00', pct: 30 },
    referralPct: 25,
  };
  assert.deepEqual(bestOffer(s, MON_10, { isNew: true }), { pct: 30, label: 'Giờ vàng' });
  assert.deepEqual(bestOffer({ ...s, golden: null }, MON_10, { isNew: true }), { pct: 20, label: 'Giờ vắng' });
  // 15:00 không phải giờ vắng; khách mới được giới thiệu
  assert.deepEqual(bestOffer({ ...s, golden: null }, MON_10 + 5 * 3600000, { isNew: true, referred: true }), {
    pct: 25,
    label: 'Bạn giới thiệu',
  });
  assert.equal(bestOffer({}, MON_10, {}), null);
  assert.equal(
    bestOffer({ ...s, golden: null }, MON_10 + 5 * 3600000, { birthday: '03/12' })?.label,
    'Tháng sinh nhật',
  );
  assert.equal(discounted(180000, 15), 153000);
  assert.equal(discounted(180000), 180000);
});

test('mùa lễ: gợi ý Tết 2027, mở đặt sớm 45 ngày, tầm đặt xa hơn khi mùa đang mở', () => {
  const now = Date.parse('2026-12-20T09:00:00+07:00');
  const p = seasonPresets(now);
  const tet = p.find((x) => x.id === 'tet-2027');
  assert.ok(tet);
  assert.equal(tet!.to, '2027-02-05');
  assert.equal(tet!.opensAt <= '2026-12-20', true);
  assert.equal(horizonDays([], now), 31);
  assert.ok(horizonDays([tet!], now) > 31);
  assert.equal(dayBookable(Date.parse('2027-02-01T10:00:00+07:00'), [tet!], now), true);
  assert.equal(dayBookable(Date.parse('2027-02-01T10:00:00+07:00'), [], now), false);
  assert.equal(dayBookable(now + 200 * DAY, [tet!], now), false);
});

test('giờ trống: bỏ giờ bận, theo ca thợ, đủ thời lượng', () => {
  const day = new Date(2026, 11, 14);
  const at = (h: number, m = 0) => new Date(2026, 11, 14, h, m).getTime();
  const data = {
    shop: { hours: [{ day: 1, open: true, from: '09:00', to: '12:00' }], slotStepMin: 30, minLeadMin: 0 },
    services: [{ id: 's1', durationMin: 60, staffIds: [] }],
    staff: [{ id: 'a', shiftFrom: '09:00', shiftTo: '11:00' }],
    busy: [{ staffId: 'a', startAt: at(9, 30), endAt: at(10, 0) }],
  };
  const slots = freeSlots(data, ['s1'], null, day, at(0)).map(
    (t) => new Date(t).getHours() * 60 + new Date(t).getMinutes(),
  );
  assert.deepEqual(slots, [600]); // chỉ 10:00 (9:00 và 9:30 trùng giờ bận, sau 10:00 hết ca)
  assert.deepEqual(freeSlots(data, [], null, day, at(0)), []);
});

test('VietQR: đúng CRC-16/CCITT và cấu trúc EMVCo', () => {
  assert.equal(crc16('123456789'), '29B1');
  const s = vietQr({ bin: '970436', account: '0123456789', holder: 'NGUYEN VAN A' }, 50000, 'HD Cọc ABC123');
  assert.ok(s.startsWith('000201010212'));
  assert.ok(s.includes('0006970436'));
  assert.ok(s.includes('54055000'));
  assert.ok(s.includes('HD Coc ABC123'));
  assert.equal(s.slice(-4), crc16(s.slice(0, -4)));
  assert.ok(vietQr({ bin: '970436', account: '1', holder: 'A' }).startsWith('000201010211'));
});

test('link tiệm gửi: đọc mã tiệm, link riêng, mã giới thiệu; bỏ giá trị lạ', () => {
  const tok = 'AbCdEfGhIjKlMnOpQrStUvWx';
  assert.deepEqual(parseLink(`https://x.github.io/nam-app/dat-lich/?s=toc-xinh&t=${tok}&ref=ab23cd`), {
    slug: 'toc-xinh',
    token: tok,
    ref: 'AB23CD',
  });
  assert.deepEqual(parseLink('Toc-Xinh'), { slug: 'toc-xinh' });
  assert.equal(parseLink('https://x/?s=a'), null);
  assert.equal(parseLink(`hendep://k/link?s=toc-xinh&t=bad!&ref=0OOOOO`)?.token, undefined);
});

test('một app hai vai trò: khách chỉ thấy phần khách, tiệm chỉ thấy phần tiệm', () => {
  // chưa chọn vai trò → màn chào
  assert.equal(redirectFor(['(tabs)', 'calendar'], null, null), '/welcome');
  assert.equal(redirectFor(['welcome'], null, null), null);
  // khách
  assert.equal(redirectFor(['(khach)', 'hen'], null, 'khach'), null);
  assert.equal(redirectFor(['k', 'book'], null, 'khach'), null);
  assert.equal(redirectFor(['(tabs)', 'revenue'], 'owner', 'khach'), KHACH_HOME);
  assert.equal(redirectFor(['settings'], null, 'khach'), KHACH_HOME);
  // tiệm không vào phần khách
  assert.equal(redirectFor(['(khach)', 'the'], 'owner', 'tiem'), '/(tabs)/calendar');
  assert.equal(redirectFor(['loyalty'], 'staff', 'tiem'), '/(tabs)/calendar');
  // link tiệm gửi mở được ở mọi vai trò
  assert.equal(redirectFor(['k', 'link'], 'owner', 'tiem'), null);
  assert.equal(redirectFor(['k', 'link'], null, null), null);
});
