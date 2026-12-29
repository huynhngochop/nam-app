import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppBar, Banner, Card, Icon, Row, Screen, T, Toggle, useTheme } from '@nam/ui';
import { hasCloud } from '@nam/core';
import { goBack } from '../src/hooks';
import { camkit, camkitAvailable } from '../src/native/camkit';
import { hasRelay } from '../src/remote';
import { useMN } from '../src/store';
import { BottomAd } from '../src/ui/adSlots';

const STEPS = [
  'Dùng một điện thoại Android cũ, cắm sạc, để ở nhà, cùng Wi‑Fi với camera.',
  'Bật Chế độ Hub ở đây. Máy hiện một thông báo thường trực "Mắt Nhà Hub".',
  'Hub theo dõi sự kiện của mọi camera 24/7, chụp ảnh 5 phút một lần cho lưới và widget.',
  'Chia sẻ địa điểm cho gia đình: khi mở Mắt Nhà, máy của mọi người thấy sự kiện do Hub gửi, kể cả khi không ở nhà.',
  'Ở ngoài nhà, mở camera của địa điểm đã chia sẻ: video trực tiếp tự đi qua Hub.',
];

/** Chế độ Hub: máy cũ ở nhà làm trạm theo dõi. */
export default function Hub() {
  const { c } = useTheme();
  const hubOn = useMN((s) => s.hubOn);
  const setHubOn = useMN((s) => s.setHubOn);
  const count = useMN((s) => s.cameras.length);
  const sharedSites = useMN((s) => s.sites.filter((x) => x.shared).length);
  const [linked, setLinked] = useState(0);
  useEffect(() => {
    if (!hubOn || !hasRelay()) return;
    const tick = () => void camkit.hubTunnelStatus().then(setLinked, () => setLinked(0));
    tick();
    const t = setInterval(tick, 5000);
    return () => clearInterval(t);
  }, [hubOn]);
  const remote = !hasRelay()
    ? 'Chưa có máy chủ chuyển tiếp: xem từ xa chưa bật trong bản này.'
    : !hubOn
      ? 'Bật Hub để người nhà xem video trực tiếp khi ở ngoài.'
      : !sharedSites
        ? 'Chia sẻ một địa điểm để người nhà xem từ xa.'
        : `Đã nối ${linked}/${sharedSites} địa điểm cho người nhà xem từ xa.`;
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
            <Icon name="globe" color={linked ? c.positive : c.inkMuted} />
            <View style={{ flex: 1 }}>
              <T weight="semibold">Xem từ xa</T>
              <T v="caption" muted>
                {remote} Video đi qua máy chủ chuyển tiếp nhưng không lưu lại; tài khoản camera vẫn cần để xem.
              </T>
            </View>
          </Row>
        </Card>
        <Card>
          <Row>
            <Icon name="battery-charging" color={c.warning} />
            <T v="caption" muted style={{ flex: 1 }}>
              Để Hub chạy ổn định, vào Cài đặt pin của máy và cho Mắt Nhà “Không giới hạn”.
            </T>
          </Row>
        </Card>
      </Screen>
      <BottomAd />
    </View>
  );
}
