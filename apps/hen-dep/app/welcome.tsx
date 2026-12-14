import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Card, Row, Screen, T, Thumb, useTheme } from '@nam/ui';
import { useKhach } from '../src/khach/store';
import { KHACH_HOME } from '../src/access';

/** Màn chào: chọn vai trò. Một app, khách thấy phần khách, tiệm thấy phần tiệm. Đổi lại được trong cài đặt. */
export default function Welcome() {
  const { c } = useTheme();
  const setMode = useKhach((s) => s.setMode);
  return (
    <Screen scroll>
      <T v="display" accessibilityRole="header" style={{ paddingTop: 24 }}>
        Hẹn Đẹp
      </T>
      <T muted>Bạn dùng app để làm gì?</T>
      <Card
        onPress={() => {
          setMode('khach');
          router.replace(KHACH_HOME as never);
        }}
        accessibilityLabel="Tôi là khách"
      >
        <Row gap={12}>
          <Thumb icon="heart" color={c.a} bg={c.at} size={48} />
          <View style={{ flex: 1, gap: 2 }}>
            <T v="headline">Tôi là khách</T>
            <T v="caption" muted>
              Đặt lịch, tích tem, nhận ưu đãi, xem lịch của tôi. Miễn phí.
            </T>
          </View>
        </Row>
      </Card>
      <Card
        onPress={() => {
          setMode('tiem');
          router.replace('/' as never);
        }}
        accessibilityLabel="Tôi là chủ tiệm hoặc thợ"
      >
        <Row gap={12}>
          <Thumb icon="scissors" color={c.a} bg={c.at} size={48} />
          <View style={{ flex: 1, gap: 2 }}>
            <T v="headline">Tôi là chủ tiệm hoặc thợ</T>
            <T v="caption" muted>
              Quản lý lịch hẹn, khách, doanh thu. Miễn phí tới hết 31/12/2027.
            </T>
          </View>
        </Row>
      </Card>
    </Screen>
  );
}
