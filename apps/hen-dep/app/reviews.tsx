import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { router } from 'expo-router';
import { AppBar, Badge, Button, Card, EmptyState, Row, Screen, Segmented, T, useTheme } from '@nam/ui';
import { relativeTime } from '@nam/core';
import { useHen } from '../src/store';
import { openSms } from '../src/messages';

/** Đánh giá của khách (ẩn được đánh giá không phù hợp) và danh sách chờ khi ngày đã kín. */
export default function Reviews() {
  const { c } = useTheme();
  const [tab, setTab] = useState<'reviews' | 'wait'>('reviews');
  const reviews = useHen((s) => s.reviews);
  const waitlist = useHen((s) => s.waitlist);
  const shop = useHen((s) => s.shop);
  const services = useHen((s) => s.services);
  const staff = useHen((s) => s.staff);
  const hidden = shop.hiddenReviews ?? [];
  const avg = reviews.length
    ? (
        reviews.filter((r) => !hidden.includes(r.id)).reduce((a, r) => a + r.stars, 0) /
        Math.max(1, reviews.filter((r) => !hidden.includes(r.id)).length)
      ).toFixed(1)
    : null;
  const open = waitlist.filter((w) => !w.done).sort((a, b) => a.date.localeCompare(b.date));

  const toggleHide = (id: string) =>
    useHen
      .getState()
      .setShop({ hiddenReviews: hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id] });
  const markDone = (id: string) =>
    useHen
      .getState()
      .set({ waitlist: useHen.getState().waitlist.map((w) => (w.id === id ? { ...w, done: true } : w)) });

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <AppBar title="Đánh giá và chờ chỗ" onBack={() => router.back()} />
      <Segmented
        options={[
          { key: 'reviews', label: `Đánh giá${reviews.length ? ` (${reviews.length})` : ''}` },
          { key: 'wait', label: `Chờ chỗ${open.length ? ` (${open.length})` : ''}` },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'reviews' ? (
        <>
          {avg ? <T v="title">{`★ ${avg} trên ${reviews.length - hidden.length} đánh giá hiện công khai`}</T> : null}
          {!reviews.length ? (
            <EmptyState
              icon="star"
              title="Chưa có đánh giá"
              body="Khách làm xong có link riêng sẽ đánh giá được trong app."
            />
          ) : null}
          {reviews
            .slice()
            .sort((a, b) => b.at - a.at)
            .map((r) => {
              const off = hidden.includes(r.id);
              return (
                <Card key={r.id} variant={off ? 'fill' : 'default'}>
                  <Row between>
                    <T
                      v="headline"
                      color={r.stars <= 3 ? c.warning : undefined}
                    >{`${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)} · ${r.name}`}</T>
                    <T v="micro" muted>
                      {relativeTime(r.at)}
                    </T>
                  </Row>
                  {r.text ? <T>{r.text}</T> : null}
                  {r.staffId ? (
                    <T v="caption" muted>{`Thợ: ${staff.find((s) => s.id === r.staffId)?.name ?? ''}`}</T>
                  ) : null}
                  <Row between>
                    {off ? <Badge label="Đang ẩn" tone="neutral" /> : <View />}
                    <Button
                      title={off ? 'Hiện lại' : 'Ẩn khỏi trang tiệm'}
                      size="sm"
                      variant="text"
                      onPress={() => toggleHide(r.id)}
                    />
                  </Row>
                </Card>
              );
            })}
          <T v="caption" muted>
            Đánh giá chỉ đến từ khách đã làm xong. Ẩn để bỏ đánh giá không phù hợp, nên trả lời khách trực tiếp khi họ
            chưa hài lòng.
          </T>
        </>
      ) : (
        <>
          {!open.length ? (
            <EmptyState
              icon="users"
              title="Chưa có ai chờ"
              body="Khi ngày đã kín, khách vào danh sách chờ. Có người hủy, bạn báo họ ở đây."
            />
          ) : null}
          {open.map((w) => (
            <Card key={w.id}>
              <Row between>
                <T v="headline">{w.name}</T>
                <T v="caption" muted>
                  {w.date.split('-').reverse().slice(0, 2).join('/')}
                </T>
              </Row>
              <T v="caption" muted>
                {[
                  w.serviceIds
                    .map((id) => services.find((s) => s.id === id)?.name)
                    .filter(Boolean)
                    .join(', '),
                  w.staffId ? staff.find((s) => s.id === w.staffId)?.name : null,
                  w.note,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </T>
              <Row gap={8} wrap>
                <Button
                  title="Gọi"
                  size="sm"
                  variant="secondary"
                  icon="phone"
                  onPress={() => Linking.openURL(`tel:${w.phone}`).catch(() => {})}
                />
                <Button
                  title="Nhắn có chỗ"
                  size="sm"
                  variant="secondary"
                  icon="message-circle"
                  onPress={() =>
                    openSms(
                      w.phone,
                      `${shop.name}: Chào ${w.name}, ngày ${w.date.split('-').reverse().slice(0, 2).join('/')} vừa có chỗ trống. Bạn trả lời tin này để tiệm giữ giờ nhé.`,
                    ).catch(() => {})
                  }
                />
                <Button title="Xong" size="sm" variant="text" onPress={() => markDone(w.id)} />
              </Row>
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}
