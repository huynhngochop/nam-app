import React from 'react';
import { router } from 'expo-router';
import { Badge, Card, Grid, ListItem, Row, Screen, SectionHeader, T, Thumb, useTheme } from '@nam/ui';
import { getLimit } from '@nam/core';
import { useHen } from '../../src/store';
import { hasServer } from '../../src/messages';
import { bookingPageOn } from '../../src/cloudSync';

const PLAN_LABEL = {
  trial: 'Miễn phí',
  year: 'Năm',
  basic: 'Cơ bản',
  standard: 'Tiêu chuẩn',
  chain: 'Chuỗi',
} as const;

/** Tab Tiệm · menu quản lý. Tablet: các nhóm xếp 2 cột. */
export default function ShopTab() {
  const { c } = useTheme();
  const state = useHen();
  const trialDays = Math.max(0, Math.ceil((state.plan.trialEndsAt - Date.now()) / 86400000));
  const quota = getLimit(
    state.plan.code === 'chain'
      ? 'AI_QUOTA_CHAIN'
      : state.plan.code === 'standard' || state.plan.code === 'year'
        ? 'AI_QUOTA_STANDARD'
        : 'AI_QUOTA_BASIC',
    10,
  );
  const month = new Date().toISOString().slice(0, 7);
  const used = state.aiUsed.month === month ? state.aiUsed.count : 0;

  return (
    <Screen scroll>
      <T v="caption" muted style={{ paddingTop: 8 }}>
        {state.shop.type}
      </T>
      <T v="display" accessibilityRole="header">
        {state.shop.name}
      </T>
      <Card variant="tint" onPress={() => router.push('/billing')} accessibilityLabel="Gói dịch vụ">
        <Row between>
          <T v="headline">{`Gói ${PLAN_LABEL[state.plan.code]}`}</T>
          {state.plan.code === 'trial' ? (
            <Badge
              label={trialDays > 60 ? 'Tới 31/12/2027' : `Còn ${trialDays} ngày`}
              tone={trialDays <= 14 ? 'warning' : 'accent'}
            />
          ) : null}
        </Row>
        <T v="caption">{`Lượt AI tháng này: ${used}/${quota}`}</T>
      </Card>
      <Grid min={1} gap={12}>
        <Card>
          <SectionHeader title="Khách đặt lịch" />
          {hasServer() ? (
            <ListItem
              left={<Thumb icon="link" color={c.a} bg={c.at} />}
              title="Link & mã QR đặt lịch"
              subtitle={`hendep.app/${state.shop.slug}`}
              chevron
              onPress={() => router.push('/link')}
            />
          ) : null}
          <ListItem
            left={<Thumb icon="send" color={c.a} bg={c.at} />}
            title="Gửi ưu đãi"
            subtitle={`${state.campaigns.length} chiến dịch đã gửi`}
            chevron
            onPress={() => router.push('/campaign')}
          />
          <ListItem
            left={<Thumb icon="gift" color={c.a} bg={c.at} />}
            title="Thu hút khách"
            subtitle="Tem, quà, ưu đãi, giờ vàng, mùa lễ, nhận cọc"
            chevron
            onPress={() => router.push('/loyalty')}
          />
          <ListItem
            left={<Thumb icon="image" color={c.a} bg={c.at} />}
            title="Ảnh tác phẩm & thợ"
            subtitle={bookingPageOn() ? `${state.shop.photos?.length ?? 0}/12 ảnh` : 'Cần bật trang đặt lịch'}
            chevron
            onPress={() => router.push('/photos')}
          />
          <ListItem
            left={<Thumb icon="star" color={c.a} bg={c.at} />}
            title="Đánh giá & danh sách chờ"
            subtitle={`${state.reviews.length} đánh giá · ${state.waitlist.filter((w) => !w.done).length} khách chờ`}
            chevron
            onPress={() => router.push('/reviews')}
            divider={false}
          />
        </Card>
        <Card>
          <SectionHeader title="Quản lý" />
          <ListItem
            left={<Thumb icon="scissors" color={c.a} bg={c.at} />}
            title="Dịch vụ & bảng giá"
            subtitle={`${state.services.length} dịch vụ`}
            chevron
            onPress={() => router.push('/services')}
          />
          <ListItem
            left={<Thumb icon="users" color={c.a} bg={c.at} />}
            title="Nhân viên"
            subtitle={`${state.staff.length} người`}
            chevron
            onPress={() => router.push('/staff')}
          />
          <ListItem
            left={<Thumb icon="settings" color={c.a} bg={c.at} />}
            title="Cài đặt tiệm"
            subtitle="Giờ mở cửa, nhắc lịch, chống bỏ hẹn"
            chevron
            onPress={() => router.push('/settings')}
            divider={false}
          />
        </Card>
      </Grid>
    </Screen>
  );
}
