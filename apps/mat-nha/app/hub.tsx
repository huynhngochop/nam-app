import React from 'react';
import { View } from 'react-native';
import { AppBar, Banner, Card, Icon, Row, Screen, T, Toggle, useTheme } from '@nam/ui';
import { hasCloud } from '@nam/core';
import { goBack } from '../src/hooks';
import { camkitAvailable } from '../src/native/camkit';
import { useMN } from '../src/store';
import { BottomAd } from '../src/ui/adSlots';

const STEPS = [
  'Dùng một điện thoại Android cũ, cắm sạc, để ở nhà, cùng Wi‑Fi với camera.',
  'Bật Chế độ Hub ở đây. Máy hiện một thông báo thường trực "Mắt Nhà Hub".',
  'Hub theo dõi sự kiện của mọi camera 24/7, chụp ảnh 5 phút một lần cho lưới và widget.',
  'Chia sẻ địa điểm cho gia đình: máy của mọi người nhận sự kiện do Hub gửi, kể cả khi không ở nhà.',
];

/** Chế độ Hub: máy cũ ở nhà làm trạm theo dõi. */
export default function Hub() {
  const { c } = useTheme();
  const hubOn = useMN((s) => s.hubOn);
  const setHubOn = useMN((s) => s.setHubOn);
  const count = useMN((s) => s.cameras.length);
  return (
    <View style={{ flex: 1 }}>
      <Screen scroll>
        <AppBar onBack={() => goBack('/(tabs)/settings')} title="Chế độ Hub" />
        {!camkitAvailable ? <Banner text="Chế độ Hub cần bản cài Android của Mắt Nhà." /> : null}
        {!hasCloud() ? (
          <Banner text="Chưa nối máy chủ: Hub vẫn báo trên máy này, nhưng chưa gửi được cho cả nhà." />
        ) : null}
        <Card variant={hubOn ? 'tint' : 'default'}>
          <Row between>
            <View style={{ flex: 1 }}>
              <T v="headline">Máy này là Hub</T>
              <T v="caption" muted>
                {hubOn ? `Đang theo dõi ${count} camera` : 'Tắt'}
              </T>
            </View>
            <Toggle value={hubOn} onChange={setHubOn} label="Máy này là Hub" />
          </Row>
        </Card>
        <Card>
          {STEPS.map((s, i) => (
            <Row key={i} style={{ alignItems: 'flex-start' }}>
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  backgroundColor: c.at,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <T v="caption" accent weight="semibold">
                  {i + 1}
                </T>
              </View>
              <T style={{ flex: 1 }}>{s}</T>
            </Row>
          ))}
        </Card>
        <Card>
          <Row>
            <Icon name="battery-charging" color={c.warning} />
            <T v="caption" muted style={{ flex: 1 }}>
              Để Hub chạy ổn định, vào Cài đặt pin của máy và cho Mắt Nhà “Không giới hạn”. Xem từ xa video trực tiếp
              qua Hub (WebRTC) sẽ có ở bản sau; hiện tại Hub gửi sự kiện và ảnh chụp.
            </T>
          </Row>
        </Card>
      </Screen>
      <BottomAd />
    </View>
  );
}
