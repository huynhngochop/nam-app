import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppBar, Badge, Button, Card, Dialog, ListItem, Row, Screen, T, TextField, useTheme, useToast } from '@nam/ui';
import { hhmm, shortDate, vnd } from '@nam/core';
import { useKhach } from '../../src/khach/store';
import { cancelBooking, errText, review } from '../../src/khach/api';
import { calendarUrl, call, mapsUrl, open, serviceNames, staffName, statusLabel } from '../../src/khach/view';
import { BottomAd } from '../../src/adBar';

/** Một lịch hẹn của khách: thêm vào lịch, chỉ đường, tự đổi / hủy trong hạn, đánh giá sau khi làm, đặt lại. */
export default function KBooking() {
  const { c } = useTheme();
  const toast = useToast();
  const { s, id } = useLocalSearchParams<{ s: string; id: string }>();
  const shop = useKhach((st) => st.shops.find((x) => x.slug === s));
  const req = useKhach((st) => st.requests.find((r) => r.id === id));
  const b =
    shop?.me?.bookings.find((x) => x.id === id) ?? (req ? { ...req, status: 'requested' as string } : undefined);
  const [ask, setAsk] = useState(false);
  const [stars, setStars] = useState(0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  if (!shop || !b)
    return (
      <Screen>
        <AppBar onBack={() => router.back()} title="Lịch hẹn" />
        <T muted>Không tìm thấy lịch này.</T>
      </Screen>
    );

  const page = shop.page;
  const x = page?.extras;
  const hasLink = !!shop.token && !!shop.me?.bookings.some((v) => v.id === b.id);
  const pending = shop.me?.pending.find((p) => p.bookingId === b.id);
  const canChange =
    hasLink && b.status === 'confirmed' && !pending && b.startAt - Date.now() >= (x?.cancelBeforeH ?? 2) * 3600000;
  const canReview =
    hasLink && b.status === 'completed' && b.startAt > Date.now() - 60 * 86400000 && !shop.me?.reviewed.includes(b.id);
  const who = staffName(page, b.staffId);
  const amount = 'amount' in b ? (b.amount as number | null | undefined) : undefined;

  const doCancel = async () => {
    setAsk(false);
    setBusy(true);
    try {
      await cancelBooking(shop.slug, b.id);
      toast('Đã hủy lịch. Tiệm đã nhận được.', { tone: 'success' });
    } catch (e) {
      toast(errText(e), { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  const doReview = async () => {
    setBusy(true);
    try {
      await review(shop.slug, b.id, stars, text);
      toast('Cảm ơn bạn đã đánh giá!', { tone: 'success' });
    } catch (e) {
      toast(errText(e), { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen scroll>
        <AppBar onBack={() => router.back()} title={shop.name} />
        <Row between>
          <T v="title">{`${hhmm(new Date(b.startAt))} · ${shortDate(new Date(b.startAt))}`}</T>
          <Badge
            label={pending ? (pending.action === 'cancel' ? 'Đã báo hủy' : 'Đã báo đổi giờ') : statusLabel(b.status)}
            tone={
              b.status === 'cancelled' || b.status === 'no_show'
                ? 'negative'
                : b.status === 'completed'
                  ? 'positive'
                  : 'accent'
            }
          />
        </Row>
        <T>{serviceNames(page, b.serviceIds)}</T>
        {who ? <T muted>{`Thợ: ${who}`}</T> : null}
        {amount ? <T muted>{`Đã thanh toán ${vnd(amount)}`}</T> : null}
        {req?.deposit && req.id === b.id && b.status !== 'completed' ? (
          <T
            v="caption"
            color={c.warning}
          >{`Tiệm nhờ chuyển cọc ${vnd(req.deposit.amount)}, nội dung ${req.deposit.info}.`}</T>
        ) : null}

        <Card>
          {b.startAt > Date.now() ? (
            <ListItem title="Thêm vào lịch điện thoại" chevron onPress={() => open(calendarUrl(shop, b))} />
          ) : null}
          {page?.shop.address ? (
            <ListItem
              title="Chỉ đường"
              subtitle={page.shop.address}
              chevron
              onPress={() => open(mapsUrl(page.shop.address!))}
            />
          ) : null}
          {page?.shop.phone ? (
            <ListItem title="Gọi tiệm" subtitle={page.shop.phone} chevron onPress={() => call(page.shop.phone)} />
          ) : null}
        </Card>

        {canChange ? (
          <Row gap={8}>
            <Button
              title="Đổi giờ"
              variant="secondary"
              icon="clock"
              style={{ flex: 1 }}
              onPress={() => router.push({ pathname: '/k/book', params: { s: shop.slug, move: b.id } } as never)}
            />
            <Button title="Hủy lịch" variant="danger" loading={busy} style={{ flex: 1 }} onPress={() => setAsk(true)} />
          </Row>
        ) : b.status === 'confirmed' || b.status === 'requested' ? (
          <T v="caption" muted>
            {hasLink
              ? `Tự đổi hoặc hủy được trước giờ hẹn ${x?.cancelBeforeH ?? 2} tiếng. Sát giờ, bạn gọi tiệm nhé.`
              : 'Muốn đổi hoặc hủy, bạn gọi tiệm. Có link riêng tiệm gửi thì tự đổi được trong app.'}
          </T>
        ) : null}

        {canReview ? (
          <Card variant="tint">
            <T v="headline">Lần này thế nào?</T>
            <Row gap={4}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable key={n} onPress={() => setStars(n)} accessibilityLabel={`${n} sao`} hitSlop={6}>
                  <T v="display" color={n <= stars ? c.a : c.line}>
                    ★
                  </T>
                </Pressable>
              ))}
            </Row>
            <TextField
              label="Vài lời cho tiệm (không bắt buộc)"
              value={text}
              onChangeText={setText}
              multiline
              maxLength={300}
            />
            <Button title="Gửi đánh giá" disabled={!stars} loading={busy} onPress={doReview} />
          </Card>
        ) : null}

        {b.status === 'completed' || b.status === 'cancelled' ? (
          <Button
            title="Đặt lại như lần này"
            icon="repeat"
            onPress={() =>
              router.push({
                pathname: '/k/book',
                params: { s: shop.slug, svc: b.serviceIds.join(','), staff: b.staffId ?? '' },
              } as never)
            }
          />
        ) : null}
      </Screen>
      <BottomAd />
      <Dialog
        visible={ask}
        title="Hủy lịch này?"
        body="Tiệm sẽ nhận được ngay và mở giờ này cho người khác."
        confirm="Hủy lịch"
        cancel="Giữ lịch"
        destructive
        onConfirm={doCancel}
        onCancel={() => setAsk(false)}
      />
    </View>
  );
}
