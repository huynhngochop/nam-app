import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  AppBar,
  Button,
  Card,
  Chip,
  Chips,
  Row,
  Screen,
  SectionHeader,
  T,
  TextField,
  useTheme,
  useToast,
} from '@nam/ui';
import { hhmm, shortDate, shortMoney } from '@nam/core';
import { useKhach } from '../../src/khach/store';
import { book, errText, joinWaitlist, moveBooking, refreshShop } from '../../src/khach/api';
import {
  activeSeasons,
  bestOffer,
  dayBookable,
  discounted,
  freeSlots,
  horizonDays,
  vnDate,
  type OfferSettings,
} from '../../src/loyalty';
import { calendarUrl, open, serviceNames } from '../../src/khach/view';
import { BankQr } from '../../src/BankQr';
import type { KRequest } from '../../src/khach/types';

const DAY = 86400000;
const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/**
 * Đặt lịch trong app (và đổi giờ lịch đã có khi có `move`). Một màn: dịch vụ → thợ → ngày → giờ → thông tin.
 * Giờ có ưu đãi hiện nhãn giảm giá. Ngày kín thì vào danh sách chờ. Mùa lễ mở đặt sớm xa hơn 31 ngày.
 */
export default function KBook() {
  const { c } = useTheme();
  const toast = useToast();
  const params = useLocalSearchParams<{ s: string; svc?: string; staff?: string; move?: string }>();
  const slug = params.s;
  const shop = useKhach((st) => st.shops.find((x) => x.slug === slug));
  const profile = useKhach((st) => st.profile);
  const page = shop?.page;
  const moving = params.move ? shop?.me?.bookings.find((b) => b.id === params.move) : undefined;

  const [picked, setPicked] = useState<string[]>(
    moving?.serviceIds ?? (params.svc ? params.svc.split(',').filter(Boolean) : []),
  );
  const [staffId, setStaffId] = useState<string | null>(moving?.staffId ?? (params.staff || null));
  const [day, setDay] = useState<number>(() => new Date(new Date().setHours(0, 0, 0, 0)).getTime());
  const [slot, setSlot] = useState<number | null>(null);
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [friends, setFriends] = useState<string[]>([]);
  const [ref, setRef] = useState(shop?.referredBy ?? '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<KRequest | null>(null);

  useEffect(() => {
    if (slug) refreshShop(slug).catch(() => {});
  }, [slug]);

  // Bỏ dịch vụ không còn ở tiệm.
  useEffect(() => {
    if (page) setPicked((p) => p.filter((id) => page.services.some((s) => s.id === id)));
  }, [page]);

  const now = Date.now();
  const seasons = page?.extras.seasons ?? [];
  const days = useMemo(() => {
    const out: number[] = [];
    const start = new Date(new Date().setHours(0, 0, 0, 0)).getTime();
    const n = horizonDays(seasons, now);
    for (let i = 0; i <= n; i++) {
      const d = start + i * DAY;
      const h = page?.shop.hours?.find((x) => x.day === new Date(d).getDay());
      if (h?.open && dayBookable(d + 12 * 3600000, seasons, now)) out.push(d);
    }
    return out;
  }, [page, seasons, now]);

  const isNew = !shop?.me || shop.me.visits === 0;
  const offerSet: OfferSettings = {
    offers: page?.extras.offers as OfferSettings['offers'],
    golden: page?.extras.golden ?? null,
    referralPct: page?.extras.referralPct,
  };
  const ctx = { isNew, referred: isNew && !!ref, birthday: profile.birthday };

  const data = useMemo(() => {
    if (!page) return null;
    // Đổi giờ: bỏ chính lịch đang đổi khỏi giờ bận.
    const busyList = moving
      ? page.busy.filter((b) => !(b.startAt === moving.startAt && b.staffId === moving.staffId))
      : page.busy;
    return { ...page, busy: busyList };
  }, [page, moving]);
  const slots = data && picked.length ? freeSlots(data, picked, staffId, new Date(day), now) : [];
  const total = picked.reduce((a, id) => a + (page?.services.find((s) => s.id === id)?.price ?? 0), 0);
  const dur = picked.reduce((a, id) => a + (page?.services.find((s) => s.id === id)?.durationMin ?? 0), 0);
  const offer = slot ? bestOffer(offerSet, slot, ctx) : null;
  const canStaff = (id: string) =>
    picked.every((sid) => {
      const sv = page?.services.find((s) => s.id === sid);
      return !sv?.staffIds.length || sv.staffIds.includes(id);
    });
  const seasonOf = (d: number) =>
    activeSeasons(seasons, now).find((x) => vnDate(d + 12 * 3600000) >= x.from && vnDate(d + 12 * 3600000) <= x.to);

  if (!shop || !page)
    return (
      <Screen>
        <AppBar onBack={() => router.back()} title="Đặt lịch" />
        <T muted>Đang tải tiệm…</T>
      </Screen>
    );

  if (done)
    return (
      <Screen scroll>
        <AppBar onBack={() => router.back()} backIcon="x" title="Đã gửi" />
        <T v="title">{`${moving ? 'Đã đổi giờ' : 'Đã gửi yêu cầu'} · mã ${done.ref}`}</T>
        <T>{`${shop.name} · ${hhmm(new Date(done.startAt))} ${shortDate(new Date(done.startAt))}`}</T>
        <T muted>{moving ? 'Tiệm sẽ thấy giờ mới ngay.' : 'Tiệm sẽ xác nhận sớm. Bạn sẽ được nhắc trước giờ hẹn.'}</T>
        {done.deposit ? (
          <Card variant="tint">
            <T v="headline">Tiệm nhờ bạn chuyển cọc để giữ chỗ</T>
            <BankQr
              bank={{ bin: done.deposit.bin, account: done.deposit.account, holder: done.deposit.holder ?? '' }}
              amount={done.deposit.amount}
              info={done.deposit.info}
            />
            <T v="caption" muted>
              Mở app ngân hàng, quét mã. Tiền cọc được trừ vào hóa đơn khi bạn tới làm.
            </T>
          </Card>
        ) : null}
        <Button
          title="Thêm vào lịch điện thoại"
          icon="calendar"
          variant="secondary"
          onPress={() => open(calendarUrl(shop, done))}
        />
        <Button title="Xong" full onPress={() => router.back()} />
      </Screen>
    );

  const submit = async () => {
    if (!slot) return;
    setBusy(true);
    try {
      if (moving) {
        await moveBooking(shop.slug, moving.id, slot);
        setDone({
          ...moving,
          id: moving.id,
          slug: shop.slug,
          ref: moving.code ?? '',
          at: Date.now(),
          startAt: slot,
          endAt: slot + (moving.endAt - moving.startAt),
        });
      } else {
        const r = await book({
          slug: shop.slug,
          name,
          phone,
          serviceIds: picked,
          staffId,
          startAt: slot,
          endAt: slot + dur * 60000,
          note,
          party: friends.filter((f) => f.trim().length >= 2),
          ref: isNew && ref ? ref.toUpperCase() : undefined,
        });
        setDone(r);
      }
    } catch (e) {
      toast(errText(e), { tone: 'error' });
      if (/slot_taken|bad_time/.test(String((e as Error).message))) refreshShop(shop.slug).catch(() => {});
      setSlot(null);
    } finally {
      setBusy(false);
    }
  };

  const waitlist = async () => {
    if (name.trim().length < 2 || phone.replace(/\D/g, '').length < 9)
      return toast('Nhập tên và số điện thoại bên dưới trước nhé.', { tone: 'error' });
    try {
      await joinWaitlist(shop.slug, {
        name,
        phone,
        date: vnDate(day + 12 * 3600000),
        serviceIds: picked,
        staffId,
        note,
      });
      toast('Đã vào danh sách chờ. Có người hủy, tiệm sẽ gọi bạn.', { tone: 'success' });
    } catch (e) {
      toast(errText(e), { tone: 'error' });
    }
  };

  const ready = !!slot && (moving || (name.trim().length >= 2 && phone.replace(/\D/g, '').length >= 9));

  return (
    <Screen
      scroll
      footer={
        <View style={{ gap: 6 }}>
          {slot ? (
            <T v="caption" center>
              {`${hhmm(new Date(slot))} ${shortDate(new Date(slot))} · ${
                offer
                  ? `${shortMoney(discounted(total, offer.pct))} (${offer.label} −${offer.pct}%)`
                  : shortMoney(total)
              }`}
            </T>
          ) : null}
          <Button
            title={moving ? 'Đổi sang giờ này' : 'Gửi yêu cầu đặt'}
            full
            loading={busy}
            disabled={!ready}
            onPress={submit}
          />
        </View>
      }
    >
      <AppBar onBack={() => router.back()} backIcon="x" title={moving ? 'Đổi giờ' : shop.name} />

      {!moving ? (
        <>
          <SectionHeader title="Dịch vụ" />
          <Chips>
            {page.services.map((s) => (
              <Chip
                key={s.id}
                label={`${s.name} · ${shortMoney(s.price)}`}
                selected={picked.includes(s.id)}
                onPress={() => {
                  setSlot(null);
                  setPicked((p) => (p.includes(s.id) ? p.filter((x) => x !== s.id) : [...p, s.id]));
                }}
              />
            ))}
          </Chips>
          <SectionHeader title="Thợ" />
          <Chips scroll>
            <Chip label="Ai cũng được" selected={!staffId} onPress={() => (setStaffId(null), setSlot(null))} />
            {page.staff
              .filter((s) => canStaff(s.id))
              .map((s) => (
                <Chip
                  key={s.id}
                  label={s.name}
                  icon={shop.favStaff.includes(s.id) ? 'star' : undefined}
                  selected={staffId === s.id}
                  onPress={() => (setStaffId(s.id), setSlot(null))}
                />
              ))}
          </Chips>
        </>
      ) : (
        <T
          muted
        >{`${serviceNames(page, moving.serviceIds)} · đang hẹn ${hhmm(new Date(moving.startAt))} ${shortDate(new Date(moving.startAt))}`}</T>
      )}

      <SectionHeader title="Ngày" />
      <Chips scroll>
        {days.map((d) => {
          const se = seasonOf(d);
          const dt = new Date(d);
          return (
            <Chip
              key={d}
              icon={se ? 'gift' : undefined}
              label={`${WD[dt.getDay()]} ${dt.getDate()}/${dt.getMonth() + 1}`}
              selected={day === d}
              onPress={() => (setDay(d), setSlot(null))}
            />
          );
        })}
      </Chips>
      {seasonOf(day) ? <T v="caption" color={c.a}>{`${seasonOf(day)!.name}: đặt sớm để giữ giờ đẹp.`}</T> : null}

      {picked.length ? (
        <>
          <SectionHeader title="Giờ" />
          {slots.length ? (
            <Row gap={8} wrap>
              {slots.map((t) => {
                const o = bestOffer(offerSet, t, ctx);
                return (
                  <Chip
                    key={t}
                    label={`${hhmm(new Date(t))}${o ? ` −${o.pct}%` : ''}`}
                    selected={slot === t}
                    onPress={() => setSlot(t)}
                  />
                );
              })}
            </Row>
          ) : (
            <Card variant="tint">
              <T>Ngày này đã kín.</T>
              {!moving ? <Button title="Vào danh sách chờ" variant="secondary" icon="bell" onPress={waitlist} /> : null}
            </Card>
          )}
        </>
      ) : (
        <T muted>Chọn dịch vụ để xem giờ trống.</T>
      )}

      {!moving ? (
        <>
          <SectionHeader title="Thông tin" />
          <TextField label="Tên" value={name} onChangeText={setName} />
          <TextField label="Số điện thoại" value={phone} keyboardType="phone-pad" onChangeText={setPhone} />
          {friends.map((f, i) => (
            <TextField
              key={i}
              label={`Tên bạn đi cùng ${i + 1}`}
              value={f}
              onChangeText={(v) => setFriends((x) => x.map((y, j) => (j === i ? v : y)))}
            />
          ))}
          {friends.length < 2 ? (
            <Button
              title={`Đi cùng bạn${page.extras.partyBonus ? ` (mỗi người thêm ${page.extras.partyBonus} tem)` : ''}`}
              variant="text"
              icon="user-plus"
              onPress={() => setFriends((x) => [...x, ''])}
            />
          ) : null}
          {isNew ? (
            <TextField
              label="Mã giới thiệu (nếu có)"
              value={ref}
              autoCapitalize="characters"
              maxLength={6}
              onChangeText={(v) => setRef(v.toUpperCase())}
            />
          ) : null}
          <TextField label="Ghi chú cho tiệm" value={note} onChangeText={setNote} multiline />
        </>
      ) : null}
    </Screen>
  );
}
