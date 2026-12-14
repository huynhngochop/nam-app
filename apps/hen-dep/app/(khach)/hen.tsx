import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import {
  Button,
  Card,
  EmptyState,
  ListItem,
  ProgressBar,
  Row,
  Screen,
  SectionHeader,
  T,
  Thumb,
  useTheme,
} from '@nam/ui';
import { hhmm, shortDate } from '@nam/core';
import { useKhach } from '../../src/khach/store';
import { dueList, upcomingOf } from '../../src/khach/notify';
import { serviceNames, statusLabel } from '../../src/khach/view';
import { activeSeasons, freshness } from '../../src/loyalty';

const go = (pathname: string, params: Record<string, string>) => router.push({ pathname, params } as never);

/** Tab Lịch hẹn của khách: lịch sắp tới, giờ vàng hôm nay, đồng hồ độ mới, mùa lễ sắp tới. */
export default function KhachHome() {
  const { c } = useTheme();
  const shops = useKhach((s) => s.shops);
  useKhach((s) => s.requests);
  const now = Date.now();

  const upcoming = shops
    .flatMap((shop) => upcomingOf(shop, now).map((b) => ({ shop, b })))
    .sort((a, b) => a.b.startAt - b.b.startAt);
  const golden = shops.filter((s) => s.page?.extras.golden);
  const fresh = shops.flatMap((shop) =>
    dueList(shop, now).map((d) => ({ shop, d, f: freshness(d.lastAt, d.cycle, now) })),
  );
  const seasons = shops.flatMap((shop) =>
    activeSeasons(shop.page?.extras.seasons ?? [], now)
      .slice(0, 1)
      .map((s) => ({ shop, s })),
  );

  if (!shops.length)
    return (
      <Screen>
        <EmptyState
          icon="calendar"
          title="Chưa có tiệm nào"
          body="Thêm tiệm quen bằng link tiệm gửi hoặc mã tiệm để đặt lịch, tích tem và nhận ưu đãi."
          action="Thêm tiệm"
          onAction={() => router.push('/(khach)/tiem' as never)}
        />
      </Screen>
    );

  return (
    <Screen scroll>
      <T v="display" accessibilityRole="header" style={{ paddingTop: 8 }}>
        Lịch hẹn
      </T>

      {golden.map(({ slug, name, page }) => {
        const g = page!.extras.golden!;
        return (
          <Card key={`g-${slug}`} variant="accent" onPress={() => go('/k/book', { s: slug })}>
            <T v="headline" color={c.onAccent}>{`Giờ vàng hôm nay · giảm ${g.pct}%`}</T>
            <T v="caption" color={c.onAccent}>{`${name}, từ ${g.from} đến ${g.to}. Chạm để đặt.`}</T>
          </Card>
        );
      })}

      <SectionHeader title="Sắp tới" />
      {upcoming.length ? (
        <Card>
          {upcoming.map(({ shop, b }, i) => (
            <ListItem
              key={b.id}
              left={<Thumb icon="clock" color={c.a} bg={c.at} />}
              title={`${hhmm(new Date(b.startAt))} · ${shortDate(new Date(b.startAt))}`}
              subtitle={`${shop.name} · ${serviceNames(shop.page, b.serviceIds)} · ${statusLabel(b.status)}`}
              chevron
              divider={i < upcoming.length - 1}
              onPress={() => go('/k/booking', { s: shop.slug, id: b.id })}
            />
          ))}
        </Card>
      ) : (
        <T muted>Chưa có lịch sắp tới.</T>
      )}

      {fresh.length ? <SectionHeader title="Độ mới" /> : null}
      {fresh.map(({ shop, d, f }) => (
        <Card key={`${shop.slug}-${d.serviceId}`}>
          <Row between>
            <T v="headline">{d.name}</T>
            <T v="caption" muted>
              {shop.name}
            </T>
          </Row>
          <ProgressBar value={f} color={f < 0.3 ? c.warning : c.a} />
          <Row between>
            <T v="caption" muted>
              {f > 0 ? `Còn ${Math.round(f * 100)}% · nên làm lại ${shortDate(new Date(d.due))}` : 'Đã tới lúc làm lại'}
            </T>
            {f < 0.3 ? (
              <Button
                title="Làm mới ngay"
                size="sm"
                onPress={() => go('/k/book', { s: shop.slug, svc: d.serviceId })}
              />
            ) : null}
          </Row>
        </Card>
      ))}

      {seasons.length ? <SectionHeader title="Mùa lễ" /> : null}
      {seasons.map(({ shop, s }) => (
        <Card
          key={`${shop.slug}-${s.id}`}
          variant="tint"
          onPress={s.open ? () => go('/k/book', { s: shop.slug }) : undefined}
        >
          <View style={{ gap: 2 }}>
            <T v="headline">{s.name}</T>
            <T v="caption">
              {s.daysLeft > 0 ? `Còn ${s.daysLeft} ngày · ${shop.name}` : `Đang diễn ra · ${shop.name}`}
            </T>
            <T v="caption" muted>
              {s.open
                ? 'Đã mở đặt sớm. Chạm để giữ chỗ.'
                : `Mở đặt sớm từ ${s.opensAt.split('-').reverse().join('/')}.`}
            </T>
          </View>
        </Card>
      ))}
    </Screen>
  );
}
