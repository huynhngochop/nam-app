import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Icon, Screen, T, useTheme } from '@nam/ui';
import { requestNotify } from '../src/notify';
import { useMN } from '../src/store';

const POINTS: { icon: React.ComponentProps<typeof Icon>['name']; title: string; body: string }[] = [
  {
    icon: 'grid',
    title: 'Mọi hãng trên một màn hình',
    body: 'Hikvision, Dahua, Imou, Ezviz, Tapo, KBVision… và mọi camera có ONVIF hoặc RTSP.',
  },
  {
    icon: 'shield',
    title: 'Video đi thẳng về máy bạn',
    body: 'Mắt Nhà không lưu video của bạn trên máy chủ. Mật khẩu camera nằm trong vùng bảo mật của điện thoại.',
  },
  {
    icon: 'bell',
    title: 'Báo khi có người, xe, gói hàng',
    body: 'Dùng phát hiện có sẵn trong camera. Bạn chọn loại nào được báo và giờ im lặng.',
  },
];

export default function Onboarding() {
  const { c } = useTheme();
  const finish = useMN((s) => s.finishOnboarding);
  const go = async (askNotify: boolean) => {
    if (askNotify) await requestNotify().catch(() => false);
    finish();
    router.replace('/(tabs)/live');
  };
  return (
    <Screen
      scroll
      footer={
        <View style={{ gap: 8 }}>
          <Button title="Bắt đầu và bật thông báo" icon="bell" full onPress={() => go(true)} />
          <Button title="Để sau" variant="text" full onPress={() => go(false)} />
        </View>
      }
    >
      <View style={{ paddingTop: 32, gap: 8 }}>
        <Icon name="eye" size={40} color={c.a} />
        <T v="display" accessibilityRole="header">
          Mắt Nhà
        </T>
        <T muted>Xem tất cả camera trong nhà, cửa hàng, kho trên một màn hình.</T>
      </View>
      {POINTS.map((p) => (
        <Card key={p.title}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Icon name={p.icon} size={22} color={c.a} />
            <View style={{ flex: 1, gap: 4 }}>
              <T v="headline">{p.title}</T>
              <T v="caption" muted>
                {p.body}
              </T>
            </View>
          </View>
        </Card>
      ))}
    </Screen>
  );
}
