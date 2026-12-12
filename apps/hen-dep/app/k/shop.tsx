import React, { useEffect } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppBar, Avatar, Button, Card, Icon, ListItem, Row, Screen, SectionHeader, T, useTheme } from '@nam/ui';
import { relativeTime, shortMoney } from '@nam/core';
import { useKhach } from '../../src/khach/store';
import { refreshShop } from '../../src/khach/api';
import { call, mapsUrl, open } from '../../src/khach/view';
import { BottomAd } from '../../src/adBar';
import { cycleOf } from '../../src/loyalty';

const DAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/** Trang tiệm phía khách: ảnh, thợ (theo dõi thợ yêu thích), ưu đãi, đánh giá thật, đường đi. */
export default function KShopScreen() {
  const { c } = useTheme();
  const { s } = useLocalSearchParams<{ s: string }>();
  const shop = useKhach((st) => st.shops.find((x) => x.slug === s));
  useEffect(() => {
    if (s) refreshShop(s).catch(() => {});
  }, [s]);
  const page = shop?.page;
  const x = page?.extras;
  const book = (params: Record<string, string> = {}) =>
    router.push({ pathname: '/k/book', params: { s: s!, ...params } } as never);
  const toggleFav = (id: string) => {
    if (!shop) return;
    const fav = shop.favStaff.includes(id) ? shop.favStaff.filter((v) => v !== id) : [...shop.favStaff, id];
    useKhach.getState().patchShop(shop.slug, { favStaff: fav });
  };

  const offers: string[] = [];
  if (x?.golden) offers.push(`Giờ vàng hôm nay ${x.golden.from}–${x.golden.to}: giảm ${x.golden.pct}%`);
  const o = x?.offers as
    | { newPct?: number; birthdayPct?: number; slow?: { from: string; to: string; pct: number; days?: number[] } }
    | undefined;
  if (o?.slow?.pct)
    offers.push(
      `Giờ vắng ${o.slow.from}–${o.slow.to}${o.slow.days?.length ? ` (${o.slow.days.map((d) => DAYS[d]).join(', ')})` : ''}: giảm ${o.slow.pct}%`,
    );
  if (o?.newPct) offers.push(`Khách mới: giảm ${o.newPct}%`);
  if (o?.birthdayPct) offers.push(`Tháng sinh nhật: giảm ${o.birthdayPct}%`);
  if (x?.referralPct) offers.push(`Bạn được giới thiệu: giảm ${x.referralPct}% lần đầu`);
  if (x?.partyBonus) offers.push(`Đi cùng bạn: mỗi người thêm ${x.partyBonus} tem`);

  return (
    <View style={{ flex: 1 }}>
      <Screen
        scroll
        footer={page ? <Button title="Đặt lịch" icon="calendar" full onPress={() => book()} /> : undefined}
      >
        <AppBar onBack={() => router.back()} title={shop?.name ?? 'Tiệm'} />
        {!page ? (
          <T muted>Đang tải…</T>
        ) : (
          <>
            {x?.photos.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {x.photos.map((u) => (
                  <Image
                    key={u}
                    source={{ uri: u }}
                    style={{ width: 220, height: 160, borderRadius: 12, backgroundColor: c.surface2 }}
                  />
                ))}
              </ScrollView>
            ) : null}
            <Card>
              {page.shop.address ? (
                <ListItem
                  left={<Icon name="map-pin" color={c.a} />}
                  title={page.shop.address}
                  subtitle="Chỉ đường"
                  onPress={() => open(mapsUrl(page.shop.address!))}
                />
              ) : null}
              {page.shop.phone ? (
                <ListItem
                  left={<Icon name="phone" color={c.a} />}
                  title={page.shop.phone}
                  subtitle="Gọi tiệm"
                  onPress={() => call(page.shop.phone)}
                />
              ) : null}
              {x?.reviews.count ? (
                <ListItem
                  left={<Icon name="star" color={c.a} />}
                  title={`${x.reviews.avg} / 5`}
                  subtitle={`${x.reviews.count} đánh giá của khách đã làm`}
                />
              ) : null}
            </Card>

            {offers.length ? (
              <>
                <SectionHeader title="Ưu đãi" />
                <Card variant="tint">
                  {offers.map((t) => (
                    <T key={t} v="caption">{`• ${t}`}</T>
                  ))}
                  <T v="micro" muted>
                    Mỗi lịch áp ưu đãi cao nhất, không cộng dồn.
                  </T>
                </Card>
              </>
            ) : null}

            <SectionHeader title="Thợ" />
            <Card>
              {page.staff.map((st, i) => {
                const fav = shop!.favStaff.includes(st.id);
                return (
                  <View
                    key={st.id}
                    style={{
                      gap: 6,
                      paddingVertical: 6,
                      borderBottomWidth: i < page.staff.length - 1 ? 1 : 0,
                      borderColor: c.line,
                    }}
                  >
                    <Row gap={12}>
                      {st.photo ? (
                        <Image source={{ uri: st.photo }} style={{ width: 44, height: 44, borderRadius: 22 }} />
                      ) : (
                        <Avatar name={st.name} size={44} soft />
                      )}
                      <View style={{ flex: 1 }}>
                        <T v="headline">{st.name}</T>
                        {st.bio ? (
                          <T v="caption" muted numberOfLines={2}>
                            {st.bio}
                          </T>
                        ) : null}
                      </View>
                      <Button
                        title={fav ? 'Đang theo dõi' : 'Theo dõi'}
                        size="sm"
                        variant={fav ? 'secondary' : 'text'}
                        icon={fav ? 'star' : undefined}
                        onPress={() => toggleFav(st.id)}
                      />
                    </Row>
                    <Button
                      title={`Đặt với ${st.name}`}
                      size="sm"
                      variant="text"
                      onPress={() => book({ staff: st.id })}
                    />
                  </View>
                );
              })}
              <T v="micro" muted>
                Theo dõi thợ: mở app là biết thợ đó còn giờ trống hôm nay.
              </T>
            </Card>

            <SectionHeader title="Dịch vụ" />
            <Card>
              {page.services.map((sv, i) => (
                <ListItem
                  key={sv.id}
                  title={sv.name}
                  subtitle={`${sv.durationMin} phút · nên làm lại sau ${cycleOf(sv)} ngày`}
                  right={<T v="headline">{shortMoney(sv.price)}</T>}
                  divider={i < page.services.length - 1}
                  onPress={() => book({ svc: sv.id })}
                />
              ))}
            </Card>

            {x?.reviews.latest.length ? (
              <>
                <SectionHeader title="Khách nói gì" />
                <Card>
                  {x.reviews.latest.map((r, i) => (
                    <View key={i} style={{ gap: 2, paddingVertical: 6 }}>
                      <Row between>
                        <T v="headline">{`${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)} · ${r.name}`}</T>
                        <T v="micro" muted>
                          {relativeTime(r.at)}
                        </T>
                      </Row>
                      {r.text ? <T v="caption">{r.text}</T> : null}
                    </View>
                  ))}
                  <T v="micro" muted>
                    Chỉ khách đã làm xong mới đánh giá được.
                  </T>
                </Card>
              </>
            ) : null}
            <Button
              title="Bỏ tiệm này khỏi danh sách"
              variant="text"
              onPress={() => {
                useKhach.getState().removeShop(s!);
                router.back();
              }}
            />
          </>
        )}
      </Screen>
      <BottomAd />
    </View>
  );
}
