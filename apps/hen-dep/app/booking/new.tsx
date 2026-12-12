import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  AppBar,
  Avatar,
  Button,
  Card,
  Check,
  Chip,
  Chips,
  ListItem,
  Row,
  Screen,
  SectionHeader,
  T,
  TextField,
  useTheme,
  useToast,
} from '@nam/ui';
import { addDays, fold, hhmm, shortDate, track, vnd } from '@nam/core';
import { durationOf, overlaps, useHen } from '../../src/store';
import { confirmText, openSms } from '../../src/messages';
import { customerLink } from '../../src/cloudSync';

/** HD-C07 · Tạo lịch hẹn (khách gọi điện / vãng lai). Chạm ô trống trên lịch điền sẵn thợ + giờ. */
export default function NewBooking() {
  const { c } = useTheme();
  const toast = useToast();
  const params = useLocalSearchParams<{ staffId?: string; at?: string; customerId?: string }>();
  const state = useHen();
  const init = params.at
    ? new Date(Math.ceil(Number(params.at) / 900000) * 900000)
    : new Date(Math.ceil(Date.now() / 900000) * 900000);
  const [q, setQ] = useState('');
  const [customerId, setCustomerId] = useState<string | null>(params.customerId ?? null);
  const [walkIn, setWalkIn] = useState(false);
  const [newName, setNewName] = useState('');
  const [svcIds, setSvcIds] = useState<string[]>(state.services.slice(0, 1).map((x) => x.id));
  const [staffId, setStaffId] = useState(params.staffId ?? state.staff[0]?.id);
  const [dayOff, setDayOff] = useState(
    Math.round((new Date(init).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000),
  );
  const [pickedTime, setTime] = useState(hhmm(init));
  const [notify, setNotify] = useState(true);

  const matches = useMemo(
    () =>
      q.length >= 2
        ? state.customers
            .filter((x) => fold(x.name).includes(fold(q)) || (x.phone ?? '').includes(q.replace(/\s/g, '')))
            .slice(0, 5)
        : [],
    [q, state.customers],
  );
  const cust = state.customers.find((x) => x.id === customerId);
  const duration = durationOf(svcIds, state.services) || 30;
  const day = addDays(new Date(), dayOff);
  // Ô giờ theo giờ mở cửa của ngày đã chọn, chỉ những giờ làm xong trước giờ đóng cửa.
  const dayHours = state.shop.hours.find((h) => h.day === day.getDay());
  const closed = !!dayHours && !dayHours.open;
  const toMin = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  };
  const openMin = toMin(dayHours?.from ?? '08:00');
  const closeMin = toMin(dayHours?.to ?? '21:00');
  // Bước giờ theo cài đặt tiệm, mặc định 15 phút.
  const step = state.shop.settings.slotStepMin || 15;
  const times = closed
    ? []
    : Array.from({ length: Math.max(0, Math.floor((closeMin - duration - openMin) / step) + 1) }, (_, i) => {
        const minute = openMin + i * step;
        return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
      });
  // Giờ đã chọn không còn hợp lệ (đổi ngày / thêm dịch vụ dài hơn) → lấy ô gần nhất.
  const time = times.includes(pickedTime)
    ? pickedTime
    : (times.find((t) => toMin(t) >= toMin(pickedTime)) ?? times[times.length - 1] ?? pickedTime);
  const [hh, mm] = time.split(':').map(Number);
  const start = new Date(day);
  start.setHours(hh, mm, 0, 0);
  const end = start.getTime() + duration * 60000;
  // Tính cả thời gian nghỉ giữa 2 khách (Cài đặt → Lịch hẹn).
  const gapMs = state.shop.settings.bufferMin * 60000;
  const clash = staffId ? overlaps(state.bookings, staffId, start.getTime() - gapMs, end + gapMs) : undefined;
  const clashName = clash ? state.customers.find((x) => x.id === clash.customerId)?.name : null;
  const ok = (customerId || walkIn || newName.trim()) && svcIds.length && staffId && !closed && times.length > 0;
  const eligibleStaff = state.staff.filter((st) =>
    svcIds.every((id) => {
      const sv = state.services.find((x) => x.id === id);
      return !sv?.staffIds.length || sv.staffIds.includes(st.id);
    }),
  );

  const typedPhone = /^\d{9,11}$/.test(q.replace(/\s/g, '')) ? q.replace(/\s/g, '') : undefined;
  const create = () => {
    let cid = customerId;
    if (!cid)
      cid = state.upsertCustomer({
        name: walkIn ? 'Khách lẻ' : newName.trim(),
        phone: typedPhone,
        marketingConsent: false,
      });
    const booking = state.createBooking({
      customerId: cid,
      staffId: staffId!,
      serviceIds: svcIds,
      startAt: start.getTime(),
      endAt: end,
      source: 'manual',
    });
    track('manual_booking_created', { walkIn });
    toast(`Đã tạo lịch ${hhmm(start)}`, { tone: 'success' });
    router.back();
    // Xác nhận cho khách: mở app Tin nhắn soạn sẵn, chủ tiệm bấm gửi (chưa có máy chủ gửi Zalo tự động).
    const latest = useHen.getState();
    const who = latest.customers.find((x) => x.id === cid);
    if (notify && who?.phone)
      customerLink(who.phone)
        .then((link) => openSms(who.phone!, confirmText(latest.shop, who, booking, latest.services, link?.url)))
        .catch(() => toast('Không mở được Tin nhắn'));
  };

  return (
    <Screen scroll edges={['top', 'bottom']} footer={<Button title="Tạo lịch hẹn" disabled={!ok} onPress={create} />}>
      <AppBar title="Tạo lịch hẹn" onBack={() => router.back()} backIcon="x" />
      {cust ? (
        <Card>
          <Row>
            <Avatar name={cust.name} soft />
            <View style={{ flex: 1 }}>
              <T v="headline">{cust.name}</T>
              <T v="caption" muted>
                {cust.phone ?? ''}
              </T>
            </View>
            <Button title="Đổi" size="sm" variant="text" onPress={() => setCustomerId(null)} />
          </Row>
        </Card>
      ) : (
        <>
          <TextField
            label="Khách"
            icon="search"
            value={q}
            onChangeText={(t) => {
              setQ(t);
              setWalkIn(false);
            }}
            placeholder="Tìm tên hoặc SĐT"
            autoFocus
          />
          {matches.map((m) => (
            <ListItem
              key={m.id}
              left={<Avatar name={m.name} soft size={36} />}
              title={m.name}
              subtitle={m.phone}
              onPress={() => setCustomerId(m.id)}
            />
          ))}
          {q.length >= 2 && !matches.length ? (
            <TextField label="Tên khách mới" value={newName} onChangeText={setNewName} placeholder="Họ tên" />
          ) : null}
          <Chip label="Khách vãng lai (không cần SĐT)" selected={walkIn} onPress={() => setWalkIn((w) => !w)} />
        </>
      )}
      <SectionHeader title="Dịch vụ" />
      <Chips>
        {state.services.map((sv) => (
          <Chip
            key={sv.id}
            label={`${sv.name} · ${vnd(sv.price)}`}
            selected={svcIds.includes(sv.id)}
            onPress={() => setSvcIds((x) => (x.includes(sv.id) ? x.filter((y) => y !== sv.id) : [...x, sv.id]))}
          />
        ))}
      </Chips>
      <SectionHeader title="Thợ" />
      <Chips>
        {eligibleStaff.map((st) => (
          <Chip key={st.id} label={st.name} selected={staffId === st.id} onPress={() => setStaffId(st.id)} />
        ))}
      </Chips>
      <SectionHeader title={`Ngày · ${shortDate(day)}`} />
      <Chips scroll>
        {[0, 1, 2, 3, 4, 5, 6].map((d) => (
          <Chip
            key={d}
            label={d === 0 ? 'Hôm nay' : shortDate(addDays(new Date(), d))}
            selected={dayOff === d}
            onPress={() => setDayOff(d)}
          />
        ))}
      </Chips>
      {closed ? (
        <Card variant="tint">
          <T v="body">Tiệm nghỉ ngày này. Chọn ngày khác hoặc đổi giờ mở cửa trong Cài đặt tiệm.</T>
        </Card>
      ) : times.length ? (
        <>
          <SectionHeader title={`Giờ · ${time} – ${hhmm(new Date(end))}`} />
          <Chips scroll>
            {times.map((t) => (
              <Chip key={t} label={t} selected={time === t} onPress={() => setTime(t)} />
            ))}
          </Chips>
        </>
      ) : (
        <Card variant="tint">
          <T v="body">{`Dịch vụ dài ${duration} phút, không vừa giờ mở cửa ngày này.`}</T>
        </Card>
      )}
      {clash ? (
        <Card variant="danger">
          <T v="body">{`Trùng với lịch ${clashName ?? 'khách'} ${hhmm(new Date(clash.startAt))}. Vẫn tạo được nếu bạn chắc chắn.`}</T>
        </Card>
      ) : null}
      {cust?.phone || typedPhone ? (
        <Pressable
          onPress={() => setNotify((n) => !n)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: notify }}
        >
          <Row>
            <Check on={notify} />
            <T v="body">Soạn tin xác nhận cho khách sau khi tạo</T>
          </Row>
        </Pressable>
      ) : null}
      <T v="caption" muted>{`Thời lượng ${duration} phút`}</T>
      <View style={{ height: 1, backgroundColor: c.line }} />
    </Screen>
  );
}
