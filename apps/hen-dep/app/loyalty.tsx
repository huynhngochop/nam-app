import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import {
  AppBar,
  Button,
  Card,
  Chip,
  Chips,
  Row,
  Screen,
  SectionHeader,
  Stepper,
  T,
  TextField,
  Toggle,
  useTheme,
  useToast,
} from '@nam/ui';
import { shortMoney } from '@nam/core';
import { useHen } from '../src/store';
import { bookingPageOn } from '../src/cloudSync';
import { BANKS, seasonPresets, vnDate } from '../src/loyalty';
import type { Gift, Season, ShopSettings } from '../src/types';

const DAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const HOURS = [
  '08:00',
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
  '21:00',
];
const pctFmt = (n: number) => (n ? `${n}%` : 'Tắt');

function HourPick({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <View style={{ gap: 4 }}>
      <T v="caption" muted>
        {label}
      </T>
      <Chips scroll>
        {HOURS.map((h) => (
          <Chip key={h} label={h} selected={value === h} onPress={() => onChange(h)} />
        ))}
      </Chips>
    </View>
  );
}

/**
 * Thu hút khách (chủ tiệm): thẻ tem, quà theo mốc, VIP, ưu đãi tự áp, giờ vàng, mùa lễ, giới thiệu bạn,
 * đi cùng bạn, nhận cọc qua VietQR. Khách thấy các mục này trong app và trên trang đặt lịch.
 */
export default function Loyalty() {
  const { c } = useTheme();
  const toast = useToast();
  const shop = useHen((s) => s.shop);
  const setShop = useHen((s) => s.setShop);
  const st = shop.settings;
  const setSt = (p: Partial<ShopSettings>) => setShop({ settings: { ...useHen.getState().shop.settings, ...p } });
  const today = vnDate(Date.now());
  const golden = st.golden && st.golden.date === today ? st.golden : null;
  const nextHour = `${String(Math.min(20, new Date().getHours() + 1)).padStart(2, '0')}:00`;
  const [g, setG] = useState({
    from: nextHour,
    to: HOURS[Math.min(HOURS.length - 1, HOURS.indexOf(nextHour) + 2)] ?? '21:00',
    pct: 15,
  });
  const [bank, setBank] = useState(st.bank ?? { bin: BANKS[0].bin, account: '', holder: '' });
  const gifts: Gift[] = st.gifts ?? [];
  const offers = st.offers ?? {};
  const slow = offers.slow ?? null;
  const seasons: Season[] = st.seasons ?? [];
  const presets = seasonPresets();
  const allSeasons = [...seasons, ...presets.filter((p) => !seasons.some((s) => s.id === p.id))].sort((a, b) =>
    a.from.localeCompare(b.from),
  );

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <AppBar title="Thu hút khách" onBack={() => router.back()} />
      {!bookingPageOn() ? (
        <Card variant="tint">
          <T v="caption">
            Bật đồng bộ và trang đặt lịch online (Tiệm → Link đặt lịch) để khách thấy tem, ưu đãi và đặt trong app.
          </T>
        </Card>
      ) : null}

      <SectionHeader title="Thẻ tích tem" />
      <Card>
        <Row between>
          <T>Số lần làm để được quà</T>
          <Stepper
            value={st.stampGoal ?? 0}
            min={0}
            max={20}
            onChange={(n) => setSt({ stampGoal: n })}
            format={(n) => (n ? `${n} lần` : 'Tắt')}
          />
        </Row>
        {st.stampGoal ? (
          <TextField
            label="Quà khi đủ tem"
            value={st.stampReward ?? ''}
            maxLength={80}
            placeholder="Gội sấy miễn phí"
            onChangeText={(v) => setSt({ stampReward: v })}
          />
        ) : null}
      </Card>

      <SectionHeader title="Quà theo mốc" />
      <Card>
        {gifts.map((gf, i) => (
          <Row key={i} gap={8}>
            <Stepper
              value={gf.at}
              min={1}
              max={100}
              onChange={(n) => setSt({ gifts: gifts.map((x, j) => (j === i ? { ...x, at: n } : x)) })}
              format={(n) => `${n} lần`}
            />
            <View style={{ flex: 1 }}>
              <TextField
                value={gf.label}
                maxLength={60}
                placeholder="Tên quà"
                onChangeText={(v) => setSt({ gifts: gifts.map((x, j) => (j === i ? { ...x, label: v } : x)) })}
              />
            </View>
            <Button
              title="Bỏ"
              size="sm"
              variant="text"
              onPress={() => setSt({ gifts: gifts.filter((_, j) => j !== i) })}
            />
          </Row>
        ))}
        <Row gap={8} wrap>
          <Button
            title="Thêm mốc"
            size="sm"
            variant="secondary"
            icon="plus"
            onPress={() => setSt({ gifts: [...gifts, { at: (gifts[gifts.length - 1]?.at ?? 0) + 3, label: '' }] })}
          />
          {!gifts.length ? (
            <Button
              title="Dùng gợi ý 3 / 5 / 10 lần"
              size="sm"
              variant="text"
              onPress={() =>
                setSt({
                  gifts: [
                    { at: 3, label: 'Gội dưỡng miễn phí' },
                    { at: 5, label: 'Giảm 20% lần kế tiếp' },
                    { at: 10, label: 'Một dịch vụ tặng kèm' },
                  ],
                })
              }
            />
          ) : null}
        </Row>
        <T v="micro" muted>
          Quà theo số lần làm, không bốc thăm may rủi (chương trình may rủi phải đăng ký với Sở Công Thương).
        </T>
      </Card>

      <SectionHeader title="Khách VIP" />
      <Card>
        <Row between>
          <T>Từ số lần làm</T>
          <Stepper
            value={st.vipVisits}
            min={0}
            max={50}
            onChange={(n) => setSt({ vipVisits: n })}
            format={(n) => (n ? `${n} lần` : 'Tắt')}
          />
        </Row>
        <TextField
          label="Quyền lợi VIP (khách thấy)"
          value={st.vipPerks ?? ''}
          maxLength={160}
          placeholder="Ưu tiên giờ đẹp, giảm 10% mọi dịch vụ"
          onChangeText={(v) => setSt({ vipPerks: v })}
        />
      </Card>

      <SectionHeader title="Ưu đãi tự áp" />
      <Card>
        <Row between>
          <T>Khách mới</T>
          <Stepper
            value={offers.newPct ?? 0}
            min={0}
            max={50}
            step={5}
            onChange={(n) => setSt({ offers: { ...offers, newPct: n } })}
            format={pctFmt}
          />
        </Row>
        <Row between>
          <T>Tháng sinh nhật</T>
          <Stepper
            value={offers.birthdayPct ?? 0}
            min={0}
            max={50}
            step={5}
            onChange={(n) => setSt({ offers: { ...offers, birthdayPct: n } })}
            format={pctFmt}
          />
        </Row>
        <Toggle
          label="Giảm giá giờ vắng"
          value={!!slow}
          onChange={(on) =>
            setSt({ offers: { ...offers, slow: on ? { days: [1, 2, 3], from: '13:00', to: '16:00', pct: 10 } : null } })
          }
        />
        {slow ? (
          <>
            <Chips>
              {DAYS.map((d, i) => (
                <Chip
                  key={d}
                  label={d}
                  selected={slow.days.includes(i)}
                  onPress={() =>
                    setSt({
                      offers: {
                        ...offers,
                        slow: {
                          ...slow,
                          days: slow.days.includes(i) ? slow.days.filter((x) => x !== i) : [...slow.days, i],
                        },
                      },
                    })
                  }
                />
              ))}
            </Chips>
            <HourPick
              label="Từ"
              value={slow.from}
              onChange={(v) => setSt({ offers: { ...offers, slow: { ...slow, from: v } } })}
            />
            <HourPick
              label="Đến"
              value={slow.to}
              onChange={(v) => setSt({ offers: { ...offers, slow: { ...slow, to: v } } })}
            />
            <Row between>
              <T>Giảm</T>
              <Stepper
                value={slow.pct}
                min={5}
                max={50}
                step={5}
                onChange={(n) => setSt({ offers: { ...offers, slow: { ...slow, pct: n } } })}
                format={pctFmt}
              />
            </Row>
          </>
        ) : null}
        <T v="micro" muted>
          Mỗi lịch chỉ áp ưu đãi cao nhất, không cộng dồn. Giá giảm hiện sẵn khi tính tiền.
        </T>
      </Card>

      <SectionHeader title="Giờ vàng hôm nay" />
      <Card variant={golden ? 'accent' : 'default'}>
        {golden ? (
          <>
            <T v="headline" color={c.onAccent}>{`Đang bật: ${golden.from}–${golden.to}, giảm ${golden.pct}%`}</T>
            <T v="caption" color={c.onAccent}>
              Khách mở app hôm nay sẽ được báo. Tự tắt khi hết ngày.
            </T>
            <Button title="Tắt giờ vàng" variant="secondary" onPress={() => setSt({ golden: null })} />
          </>
        ) : (
          <>
            <T v="caption" muted>
              Còn trống giờ hôm nay? Bật giờ vàng để báo cho khách quen đang theo dõi tiệm.
            </T>
            <HourPick label="Từ" value={g.from} onChange={(v) => setG({ ...g, from: v })} />
            <HourPick label="Đến" value={g.to} onChange={(v) => setG({ ...g, to: v })} />
            <Row between>
              <T>Giảm</T>
              <Stepper
                value={g.pct}
                min={5}
                max={50}
                step={5}
                onChange={(n) => setG({ ...g, pct: n })}
                format={pctFmt}
              />
            </Row>
            <Button
              title="Bật giờ vàng hôm nay"
              icon="zap"
              disabled={g.to <= g.from}
              onPress={() => {
                setSt({ golden: { date: today, ...g } });
                toast('Đã bật giờ vàng hôm nay.', { tone: 'success' });
              }}
            />
          </>
        )}
      </Card>

      <SectionHeader title="Mùa lễ" />
      <Card>
        <T v="caption" muted>
          Bật mùa nào thì khách đặt sớm được từ 45 ngày trước (xa hơn 31 ngày thường lệ) và thấy đếm ngược.
        </T>
        {allSeasons.map((s) => {
          const on = seasons.some((x) => x.id === s.id && x.on !== false);
          return (
            <Toggle
              key={s.id}
              label={`${s.name} (${s.from.slice(8)}/${s.from.slice(5, 7)}–${s.to.slice(8)}/${s.to.slice(5, 7)})`}
              value={on}
              onChange={(v) =>
                setSt({
                  seasons: v
                    ? [...seasons.filter((x) => x.id !== s.id), { ...s, on: true }]
                    : seasons.filter((x) => x.id !== s.id),
                })
              }
            />
          );
        })}
      </Card>

      <SectionHeader title="Giới thiệu bạn và đi cùng bạn" />
      <Card>
        <Row between>
          <T style={{ flex: 1 }}>Bạn được giới thiệu giảm</T>
          <Stepper
            value={st.referralPct ?? 0}
            min={0}
            max={50}
            step={5}
            onChange={(n) => setSt({ referralPct: n })}
            format={pctFmt}
          />
        </Row>
        <T v="micro" muted>
          Người giới thiệu được thêm 1 tem khi bạn mới làm xong lần đầu.
        </T>
        <Row between>
          <T style={{ flex: 1 }}>Đi cùng bạn: mỗi người thêm</T>
          <Stepper
            value={st.partyBonus ?? 0}
            min={0}
            max={3}
            onChange={(n) => setSt({ partyBonus: n })}
            format={(n) => (n ? `${n} tem` : 'Tắt')}
          />
        </Row>
      </Card>

      <SectionHeader title="Chuyển khoản và nhận cọc" />
      <Card>
        <Chips scroll>
          {BANKS.map((b) => (
            <Chip
              key={b.bin}
              label={b.name}
              selected={bank.bin === b.bin}
              onPress={() => setBank({ ...bank, bin: b.bin })}
            />
          ))}
        </Chips>
        <TextField
          label="Số tài khoản"
          value={bank.account}
          keyboardType="number-pad"
          onChangeText={(v) => setBank({ ...bank, account: v.replace(/\D/g, '') })}
        />
        <TextField
          label="Tên chủ tài khoản"
          value={bank.holder}
          autoCapitalize="characters"
          onChangeText={(v) => setBank({ ...bank, holder: v.toUpperCase() })}
        />
        <Button
          title="Lưu tài khoản"
          size="md"
          disabled={bank.account.length < 6 || bank.holder.trim().length < 2}
          onPress={() => {
            setSt({ bank: { ...bank, holder: bank.holder.trim() } });
            toast('Đã lưu. Mã QR chuyển khoản hiện khi tính tiền.', { tone: 'success' });
          }}
        />
        <Toggle
          label="Nhờ khách hay bỏ hẹn chuyển cọc"
          value={st.depositForNoShow}
          onChange={(v) => {
            if (v && !st.bank?.account) return toast('Lưu tài khoản ngân hàng trước nhé.', { tone: 'error' });
            setSt({ depositForNoShow: v });
          }}
        />
        {st.depositForNoShow ? (
          <Row between>
            <T>Tiền cọc</T>
            <Stepper
              value={st.depositAmount ?? 50000}
              min={10000}
              max={500000}
              step={10000}
              onChange={(n) => setSt({ depositAmount: n })}
              format={shortMoney}
            />
          </Row>
        ) : null}
        <T v="micro" muted>
          Chỉ khách đã bỏ hẹn từ 2 lần mới được nhờ cọc. Khách quét mã VietQR, tiền vào thẳng tài khoản tiệm.
        </T>
      </Card>
    </Screen>
  );
}
