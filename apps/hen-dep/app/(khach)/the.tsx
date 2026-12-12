import React, { useState } from 'react';
import { Share, View } from 'react-native';
import { router } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ListItem,
  ProgressBar,
  Row,
  Screen,
  SectionHeader,
  T,
  TextField,
  useTheme,
} from '@nam/ui';
import { vnd } from '@nam/core';
import { useKhach } from '../../src/khach/store';
import { giftsOf, isVip, stampsOf } from '../../src/loyalty';
import { inviteUrl } from '../../src/khach/view';
import type { KShop } from '../../src/khach/types';

/** Thẻ thành viên ở một tiệm: tem, quà theo mốc, VIP, thẻ liệu trình, mã giới thiệu. */
function MemberCard({ shop }: { shop: KShop }) {
  const { c } = useTheme();
  const x = shop.page?.extras;
  const me = shop.me;
  if (!x) return null;
  const st = stampsOf(me?.visits ?? 0, me?.bonusStamps ?? 0, x.stampGoal);
  const gifts = giftsOf(st.total, x.gifts);
  const vip = me ? isVip(me.visits, me.spend, x) : false;
  const packs = (me?.packages ?? []).filter((p) => p.used < p.total && (!p.expiresAt || p.expiresAt > Date.now()));
  const ref = me?.ref ?? shop.ref;

  const invite = () =>
    Share.share({
      message: `Mình hay làm đẹp ở ${shop.name}. Đặt lịch qua link này${
        x.referralPct ? ` để được giảm ${x.referralPct}% lần đầu` : ''
      }: ${inviteUrl(shop.slug, ref)}`,
    }).catch(() => {});

  return (
    <Card variant={vip ? 'accent' : 'default'}>
      <Row between>
        <T v="headline" color={vip ? c.onAccent : undefined}>
          {shop.name}
        </T>
        {vip ? <Badge label="VIP" tone="pro" /> : null}
      </Row>
      {!me ? (
        <T v="caption" color={vip ? c.onAccent : c.inkMuted}>
          Nhờ tiệm gửi link riêng để xem tem và quà của bạn.
        </T>
      ) : null}
      {x.stampGoal > 0 ? (
        <View style={{ gap: 6 }}>
          <Row gap={6} wrap>
            {Array.from({ length: x.stampGoal }, (_, i) => (
              <View
                key={i}
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  borderWidth: 2,
                  borderColor: c.a,
                  backgroundColor: i < st.current ? c.a : 'transparent',
                }}
              />
            ))}
          </Row>
          <T v="caption" color={vip ? c.onAccent : undefined}>
            {`${st.current}/${x.stampGoal} tem${x.stampReward ? ` · đủ tem: ${x.stampReward}` : ''}`}
            {st.rewards ? ` · đã đủ ${st.rewards} lần` : ''}
          </T>
        </View>
      ) : null}
      {gifts.ready.length ? (
        <T v="caption" color={vip ? c.onAccent : c.positive}>
          {`Quà đã tới mốc: ${gifts.ready.map((g) => `${g.label} (${g.at} lần)`).join(', ')}. Báo tiệm khi tới làm.`}
        </T>
      ) : null}
      {gifts.next ? (
        <View style={{ gap: 4 }}>
          <ProgressBar value={st.total / gifts.next.at} />
          <T v="caption" muted={!vip} color={vip ? c.onAccent : undefined}>
            {`Còn ${gifts.next.at - st.total} lần nữa nhận ${gifts.next.label}`}
          </T>
        </View>
      ) : null}
      {x.vipVisits > 0 || x.vipSpend > 0 ? (
        <T v="caption" color={vip ? c.onAccent : c.inkMuted}>
          {vip
            ? `Quyền lợi VIP: ${x.vipPerks || 'tiệm ưu tiên giờ đẹp cho bạn'}`
            : `Lên VIP khi ${[
                x.vipVisits ? `đủ ${x.vipVisits} lần` : null,
                x.vipSpend ? `chi ${vnd(x.vipSpend)}` : null,
              ]
                .filter(Boolean)
                .join(' hoặc ')}${x.vipPerks ? `: ${x.vipPerks}` : ''}`}
        </T>
      ) : null}
      {packs.map((p) => (
        <ListItem key={p.id} title={p.name} subtitle={`Còn ${p.total - p.used}/${p.total} buổi`} />
      ))}
      {ref ? (
        <Row between>
          <T v="caption" color={vip ? c.onAccent : undefined}>{`Mã giới thiệu: ${ref}`}</T>
          <Row gap={8}>
            <Button title="Mời bạn" size="sm" variant="secondary" icon="share-2" onPress={invite} />
            <Button
              title="Khung ảnh"
              size="sm"
              variant="secondary"
              icon="image"
              onPress={() => router.push({ pathname: '/k/frame', params: { s: shop.slug } } as never)}
            />
          </Row>
        </Row>
      ) : null}
    </Card>
  );
}

/** Tab Thẻ: thẻ thành viên từng tiệm, thông tin của tôi, chuyển sang giao diện tiệm. */
export default function KhachCards() {
  const shops = useKhach((s) => s.shops);
  const profile = useKhach((s) => s.profile);
  const setProfile = useKhach((s) => s.setProfile);
  const setMode = useKhach((s) => s.setMode);
  const [edit, setEdit] = useState(false);

  return (
    <Screen scroll>
      <T v="display" accessibilityRole="header" style={{ paddingTop: 8 }}>
        Thẻ thành viên
      </T>
      {shops.length ? (
        shops.map((s) => <MemberCard key={s.slug} shop={s} />)
      ) : (
        <EmptyState icon="award" title="Chưa có thẻ" body="Thêm tiệm quen để tích tem và nhận quà." />
      )}
      <T v="caption" muted>
        Thẻ nằm ngay trong app, không cần ví điện tử. Quà theo mốc số lần làm, không bốc thăm.
      </T>
      <SectionHeader title="Thông tin của tôi" action={edit ? 'Xong' : 'Sửa'} onAction={() => setEdit(!edit)} />
      <Card>
        {edit ? (
          <>
            <TextField label="Tên" value={profile.name} onChangeText={(name) => setProfile({ name })} />
            <TextField
              label="Số điện thoại"
              value={profile.phone}
              keyboardType="phone-pad"
              onChangeText={(phone) => setProfile({ phone })}
            />
            <TextField
              label="Sinh nhật (ngày/tháng, không bắt buộc)"
              value={profile.birthday ?? ''}
              placeholder="20/10"
              onChangeText={(birthday) => setProfile({ birthday })}
            />
          </>
        ) : (
          <ListItem
            title={profile.name || 'Chưa có tên'}
            subtitle={
              [profile.phone, profile.birthday ? `Sinh nhật ${profile.birthday}` : null].filter(Boolean).join(' · ') ||
              'Điền để đặt lịch nhanh hơn'
            }
          />
        )}
      </Card>
      <Button
        title="Chuyển sang giao diện tiệm"
        variant="text"
        icon="repeat"
        onPress={() => {
          setMode('tiem');
          router.replace('/' as never);
        }}
      />
    </Screen>
  );
}
