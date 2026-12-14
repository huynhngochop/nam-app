import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { router } from 'expo-router';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  Dialog,
  IconButton,
  Row,
  Sheet,
  T,
  TextField,
  useTheme,
  useToast,
} from '@nam/ui';
import { hhmm, shortDate, track, vnd } from '@nam/core';
import { Booking, SOURCE_LABEL, STATUS_LABEL } from './types';
import { customerStats, priceOf, svcOf, useHen } from './store';
import { confirmText, openSms, reminderText, thanksText } from './messages';
import { customerLink } from './cloudSync';
import { completeBooking, priceWithPackage, usablePackages } from './rewards';
import { BankQr } from './BankQr';

const NEXT: Partial<Record<Booking['status'], { label: string; to: Booking['status'] }>> = {
  confirmed: { label: 'Khách đã đến', to: 'checked_in' },
  checked_in: { label: 'Bắt đầu làm', to: 'in_service' },
};

/** HD-C06 · Chi tiết lịch hẹn (dùng cho trang riêng và cột chi tiết trên tablet). */
export function BookingDetail({ booking, onClose }: { booking: Booking; onClose?: () => void }) {
  const { c } = useTheme();
  const toast = useToast();
  const state = useHen();
  const [pay, setPay] = useState(false);
  const [amount, setAmount] = useState(String(priceOf(booking, state.services)));
  const [method, setMethod] = useState<'cash' | 'transfer' | 'card'>('cash');
  const [cancelAsk, setCancelAsk] = useState(false);
  const [pkgId, setPkgId] = useState<string | null>(null);
  const packages = usablePackages(booking);
  const cust = state.customers.find((x) => x.id === booking.customerId);
  const staff = state.staff.find((x) => x.id === booking.staffId);
  const stats = customerStats(booking.customerId, state.bookings, state.services);
  const svcs = svcOf(booking.serviceIds, state.services);
  const late = Date.now() > booking.startAt + 10 * 60000;
  const next = NEXT[booking.status];
  const steps: Booking['status'][] = ['checked_in', 'in_service', 'completed'];
  const stepIdx = steps.indexOf(booking.status);

  const setStatus = (to: Booking['status']) => {
    state.updateBooking(booking.id, { status: to });
    track(`booking_${to}`);
  };
  const finish = () => {
    const value = Number(amount.replace(/\D/g, '')) || 0;
    const note = completeBooking(
      booking,
      value,
      method,
      packages.find((p) => p.id === pkgId),
    );
    setPay(false);
    toast(note ?? `Đã thu ${vnd(value)}`, { tone: 'success' });
    track('booking_completed', { amount: value, method, pkg: !!pkgId });
  };
  /** Mở Tin nhắn với nội dung kèm link riêng của khách (khi đã bật trang đặt lịch). */
  const sms = async (make: (link?: string | null) => string) => {
    if (!cust?.phone) return;
    const link = await customerLink(cust.phone);
    await openSms(cust.phone, make(link?.url)).catch(() => toast('Không mở được Tin nhắn'));
  };

  return (
    <View style={{ gap: 12 }}>
      <Row between>
        {onClose ? <IconButton icon="chevron-left" label="Quay lại" onPress={onClose} /> : <View />}
        <T v="headline">{`Lịch hẹn #${booking.code}`}</T>
        {booking.status === 'confirmed' ? (
          <IconButton icon="x-circle" label="Hủy lịch" onPress={() => setCancelAsk(true)} />
        ) : (
          <View style={{ width: 40 }} />
        )}
      </Row>
      <Row gap={12}>
        <Avatar name={cust?.name ?? 'Khách'} />
        <View style={{ flex: 1 }}>
          <T v="headline" onPress={() => cust && router.push(`/customer/${cust.id}`)}>
            {cust?.name ?? 'Khách lẻ'}
          </T>
          <T v="caption" muted>{`${cust?.phone ?? 'Không có SĐT'} · lần thứ ${stats.visits + 1}`}</T>
        </View>
        {cust?.phone ? (
          <IconButton
            icon="phone"
            label="Gọi"
            color={c.a}
            bg={c.at}
            onPress={() => Linking.openURL(`tel:${cust.phone}`)}
          />
        ) : null}
        {cust?.phone ? (
          <IconButton
            icon="message-square"
            label="Nhắn Zalo"
            color={c.a}
            bg={c.at}
            onPress={() => Linking.openURL(`https://zalo.me/${cust.phone}`)}
          />
        ) : null}
      </Row>
      <Card>
        {[
          ['Dịch vụ', svcs.map((x) => x.name).join(', ')],
          [
            'Thời gian',
            `${hhmm(new Date(booking.startAt))} – ${hhmm(new Date(booking.endAt))} · ${shortDate(new Date(booking.startAt))}`,
          ],
          ['Thợ', staff?.name ?? '—'],
          ['Nguồn', SOURCE_LABEL[booking.source]],
          ...(booking.partySize ? [['Đi cùng', `Nhóm ${booking.partySize} người`]] : []),
          ...(booking.discountPct ? [['Ưu đãi', `${booking.offerLabel ?? 'Giảm'} ${booking.discountPct}%`]] : []),
          ...(booking.deposit
            ? [['Cọc', `${vnd(booking.deposit.amount)} · ${booking.deposit.paid ? 'đã nhận' : 'chưa nhận'}`]]
            : []),
          ['Tạm tính', vnd(priceOf(booking, state.services))],
        ].map(([k, v]) => (
          <Row key={k} between>
            <T v="caption" muted>
              {k}
            </T>
            <T v="headline" style={{ flexShrink: 1, textAlign: 'right' }}>
              {v}
            </T>
          </Row>
        ))}
      </Card>
      {booking.customerNote ? (
        <Card variant="tint">
          <T v="micro" accent>
            Ghi chú của khách
          </T>
          <T v="body">{booking.customerNote}</T>
        </Card>
      ) : null}
      {['cancelled', 'no_show', 'completed'].includes(booking.status) ? (
        <Badge label={STATUS_LABEL[booking.status]} tone={booking.status === 'completed' ? 'positive' : 'negative'} />
      ) : (
        <Row wrap>
          {steps.map((st, i) => (
            <Badge
              key={st}
              label={`${i + 1} ${STATUS_LABEL[st]}`}
              tone={i < stepIdx ? 'positive' : i === stepIdx ? 'accent' : 'neutral'}
            />
          ))}
        </Row>
      )}
      {booking.status === 'confirmed' && late ? (
        <Button
          title="Khách không đến"
          variant="danger"
          onPress={() => {
            setStatus('no_show');
            toast('Đã đánh dấu không đến');
          }}
        />
      ) : null}
      {next ? <Button title={next.label} onPress={() => setStatus(next.to)} /> : null}
      {booking.deposit && !booking.deposit.paid && booking.status === 'confirmed' ? (
        <Button
          title="Đã nhận tiền cọc"
          icon="check-circle"
          variant="secondary"
          onPress={() => state.updateBooking(booking.id, { deposit: { ...booking.deposit!, paid: true } })}
        />
      ) : null}
      {booking.status === 'confirmed' && cust?.phone ? (
        <Button
          title="Gửi tin xác nhận kèm link"
          icon="send"
          variant="secondary"
          onPress={() => sms((link) => confirmText(state.shop, cust, booking, state.services, link))}
        />
      ) : null}
      {booking.status === 'confirmed' && !late && cust?.phone ? (
        <Button
          title="Gửi tin nhắc khách"
          icon="message-circle"
          variant="secondary"
          onPress={() =>
            openSms(cust.phone!, reminderText(state.shop, cust, booking)).catch(() => toast('Không mở được Tin nhắn'))
          }
        />
      ) : null}
      {booking.status === 'in_service' ? (
        <Button title="Hoàn thành & thu tiền" icon="check" onPress={() => setPay(true)} />
      ) : null}
      {booking.status === 'completed' && state.shop.settings.askReview && cust?.phone ? (
        <Button
          title="Gửi tin cảm ơn & xin góp ý"
          icon="heart"
          variant="secondary"
          onPress={() => sms((link) => thanksText(state.shop, cust, link))}
        />
      ) : null}
      {booking.payment ? (
        <T
          v="caption"
          muted
        >{`Đã thu ${vnd(booking.payment.amount)} · ${{ cash: 'Tiền mặt', transfer: 'Chuyển khoản', card: 'Thẻ' }[booking.payment.method]}`}</T>
      ) : null}

      <Sheet
        visible={pay}
        onClose={() => setPay(false)}
        title="Thu tiền"
        footer={<Button title="Xác nhận" onPress={finish} />}
      >
        {packages.length ? (
          <Row wrap>
            {packages.map((p) => (
              <Chip
                key={p.id}
                icon="layers"
                label={`Trừ thẻ ${p.name} (còn ${p.total - p.used})`}
                selected={pkgId === p.id}
                onPress={() => {
                  const on = pkgId !== p.id;
                  setPkgId(on ? p.id : null);
                  const full = priceOf(booking, state.services);
                  setAmount(String(on ? priceWithPackage(booking, p, full) : full));
                }}
              />
            ))}
          </Row>
        ) : null}
        <TextField
          label="Tổng tiền"
          keyboardType="number-pad"
          value={amount}
          onChangeText={setAmount}
          right={<T v="headline">đ</T>}
        />
        <Row wrap>
          {(['cash', 'transfer', 'card'] as const).map((m) => (
            <Chip
              key={m}
              label={{ cash: 'Tiền mặt', transfer: 'Chuyển khoản', card: 'Thẻ' }[m]}
              selected={method === m}
              onPress={() => setMethod(m)}
            />
          ))}
        </Row>
        {method === 'transfer' ? (
          state.shop.settings.bank?.account ? (
            <BankQr
              bank={state.shop.settings.bank}
              amount={Number(amount.replace(/\D/g, '')) || undefined}
              info={`${state.shop.name} ${booking.code}`}
            />
          ) : (
            <T v="caption" muted>
              Khai báo tài khoản nhận tiền ở Tiệm → Thu hút khách để hiện mã VietQR.
            </T>
          )
        ) : null}
      </Sheet>
      <Dialog
        visible={cancelAsk}
        destructive
        title="Hủy lịch hẹn?"
        body="Khách sẽ nhận tin báo hủy kèm link đặt lại."
        confirm="Hủy lịch"
        cancel="Giữ lịch"
        onCancel={() => setCancelAsk(false)}
        onConfirm={() => {
          setStatus('cancelled');
          setCancelAsk(false);
          toast('Đã hủy lịch');
          onClose?.();
        }}
      />
    </View>
  );
}
