import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppBar, Card, Chip, Chips, Icon, Row, Screen, SectionHeader, T, useTheme } from '@nam/ui';
import { BRANDS } from '../../src/brands';
import { goBack } from '../../src/hooks';
import { camerasLeft, useMN } from '../../src/store';
import { HeroCard, IconTile, KitRow, ListCard, Pill, useTones } from '../../src/ui/kit';

const WAYS = [
  {
    icon: 'maximize',
    title: 'Quét mã QR trên camera',
    sub: 'Như app hãng: đọc S/N và mã bảo vệ, tự tìm trong Wi‑Fi',
    to: '/add/qr',
  },
  { icon: 'link', title: 'Nhập RTSP / ONVIF', sub: 'IP, cổng, mật khẩu hoặc dán đường dẫn', to: '/add/manual' },
  { icon: 'hard-drive', title: 'Đầu ghi NVR / DVR', sub: 'Thêm mọi kênh một lần', to: '/add/manual?nvr=1' },
  { icon: 'cloud', title: 'Tài khoản hãng', sub: 'Ezviz, Imou, Tuya / Smart Life', to: '/add/cloud' },
  { icon: 'users', title: 'Mã chia sẻ gia đình', sub: 'Người nhà gửi cho bạn', to: '/add/join', free: true },
] as const;

/** Thêm camera: quét tự động (màn Quét camera) hoặc cách khác. */
export default function AddCamera() {
  const { c } = useTheme();
  const t = useTones();
  const left = useMN(camerasLeft);
  const blocked = left <= 0;

  return (
    <Screen scroll>
      <AppBar onBack={() => goBack()} title="Thêm camera" />
      {blocked ? (
        <Card variant="outlineAccent" onPress={() => router.push('/pro')}>
          <T v="headline">Đã đủ số camera của bản miễn phí</T>
          <T v="caption" muted>
            Nâng cấp Pro để thêm tới 32 camera.
          </T>
        </Card>
      ) : null}

      <HeroCard onPress={() => router.push('/add/scan')} label="Quét tự động">
        <IconTile icon="wifi" solid size={48} />
        <View style={{ gap: 4 }}>
          <T v="title" style={{ fontSize: 20 }}>
            Quét tự động
          </T>
          <T v="caption" style={{ color: t.heroSub, fontSize: 13, lineHeight: 19 }}>
            Tìm mọi camera trong Wi‑Fi nhà, kể cả camera mới mua chưa cài, qua Wi‑Fi và Bluetooth.
          </T>
        </View>
        <Row style={{ flexWrap: 'wrap', gap: 6 }}>
          {['ONVIF', 'Hikvision SADP', 'Dahua', 'XMeye', 'UPnP'].map((x) => (
            <Pill key={x} label={x} />
          ))}
        </Row>
        <View
          style={{
            minHeight: 48,
            borderRadius: 14,
            backgroundColor: c.ink,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <T weight="bold" style={{ color: c.bg }}>
            Bắt đầu quét
          </T>
        </View>
      </HeroCard>

      <SectionHeader title="Hoặc thêm theo cách khác" />
      <ListCard>
        {WAYS.map((w) => (
          <KitRow
            key={w.title}
            left={<IconTile icon={w.icon} />}
            title={w.title}
            sub={w.sub}
            right={<Icon name="chevron-right" size={18} color={c.inkMuted} />}
            onPress={blocked && !('free' in w) ? () => router.push('/pro') : () => router.push(w.to)}
          />
        ))}
      </ListCard>

      <SectionHeader title="Hãng được hỗ trợ" />
      <T v="caption" muted>
        Mọi camera có ONVIF hoặc RTSP đều xem được. Chạm vào hãng để xem cách bật.
      </T>
      <Chips>
        {BRANDS.filter((b) => b.id !== 'generic').map((b) => (
          <Chip
            key={b.id}
            label={b.tier === 3 ? `${b.name} (chưa hỗ trợ)` : b.name}
            onPress={() => router.push({ pathname: '/add/manual', params: { brand: b.id } })}
          />
        ))}
      </Chips>
      <Row style={{ alignItems: 'center', gap: 6 }}>
        <Icon name="lock" color={c.inkMuted} size={14} />
        <T v="caption" muted style={{ flex: 1 }}>
          Ảnh và video chỉ đi giữa camera và máy bạn. Mật khẩu camera lưu trong vùng bảo mật của điện thoại.
        </T>
      </Row>
    </Screen>
  );
}
