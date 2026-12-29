import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import {
  Badge,
  Card,
  Chip,
  Chips,
  Dialog,
  ExitAppItem,
  Icon,
  ListItem,
  Row,
  Screen,
  Segmented,
  T,
  Toggle,
  useToast,
  type ThemePref,
} from '@nam/ui';
import { canLock } from '../../src/ui/LockGate';
import { wipeAll } from '../../src/wipe';
import { KIND_LABEL } from '../../src/events';
import { HeroCard, useTones } from '../../src/ui/kit';
import { useMN, type DataSaver, type SecurityMode } from '../../src/store';
import type { EventKind } from '../../src/types';

const MODES: { key: SecurityMode; label: string }[] = [
  { key: 'home', label: 'Ở nhà' },
  { key: 'away', label: 'Vắng nhà' },
  { key: 'sleep', label: 'Đi ngủ' },
];
const MODE_HINT: Record<SecurityMode, string> = {
  home: 'Chỉ báo người lạ, gói hàng, camera bị che hoặc mất kết nối.',
  away: 'Báo mọi chuyển động, người, xe, tiếng động.',
  sleep: 'Báo người, xe, vượt vùng cảnh báo; im lặng với chuyển động nhỏ.',
};
const KINDS: EventKind[] = ['person', 'vehicle', 'package', 'animal', 'motion', 'sound', 'line', 'tamper', 'offline'];

export default function Settings() {
  const s = useMN();
  const [wipe, setWipe] = useState(false);
  const toast = useToast();
  const setLock = async (v: boolean) => {
    if (v && !(await canLock())) {
      toast('Máy chưa đặt khoá màn hình (mã PIN, hình vẽ hoặc vân tay) nên chưa khoá app được.', { tone: 'error' });
      return;
    }
    s.setAppLock(v);
  };
  const tones = useTones();
  const site = s.sites.find((x) => x.id === s.siteId);
  return (
    <Screen scroll>
      <T v="title" accessibilityRole="header" style={{ paddingTop: 8 }}>
        Cài đặt
      </T>
      <HeroCard tone="warn" onPress={() => router.push('/pro')} label="Mắt Nhà Pro" style={{ padding: 14 }}>
        <Row style={{ alignItems: 'center', gap: 14 }}>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              backgroundColor: '#ffb547',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="award" color="#1a1205" size={22} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Row style={{ alignItems: 'center', gap: 8 }}>
              <T v="headline">{s.pro ? 'Mắt Nhà Pro' : 'Nâng cấp Mắt Nhà Pro'}</T>
              {s.pro ? <Badge label="Đang dùng" tone="pro" /> : null}
            </Row>
            <T v="caption" style={{ color: tones.warnSub }}>
              Không quảng cáo · 32 camera · nhiều địa điểm · AI lọc báo giả
            </T>
          </View>
          <Icon name="chevron-right" size={18} color={tones.warnSub} />
        </Row>
      </HeroCard>
      <Card>
        <T v="headline">Chế độ an ninh</T>
        <Segmented options={MODES} value={s.mode} onChange={s.setMode} />
        <T v="caption" muted>
          {MODE_HINT[s.mode]}
        </T>
        <T v="caption" muted weight="semibold">
          Báo những gì ở chế độ này
        </T>
        <Chips>
          {KINDS.map((k) => (
            <Chip
              key={k}
              label={KIND_LABEL[k]}
              selected={s.alertKinds[s.mode].includes(k)}
              onPress={() => s.toggleAlertKind(s.mode, k)}
            />
          ))}
        </Chips>
        <Row between>
          <View style={{ flex: 1 }}>
            <T v="headline">Giờ im lặng</T>
            <T v="caption" muted>
              {s.quiet.from}–{s.quiet.to}. Vẫn báo có người khi Vắng nhà hoặc Đi ngủ.
            </T>
          </View>
          <Toggle value={s.quiet.on} onChange={(on) => s.setQuiet({ on })} label="Giờ im lặng" />
        </Row>
      </Card>

      <Card>
        <ListItem
          title="Camera và địa điểm"
          subtitle={`${s.cameras.length} camera · ${site?.name ?? ''}`}
          chevron
          onPress={() => router.push('/sites')}
        />
        <ListItem title="Thêm camera" chevron onPress={() => router.push('/add')} />
        <ListItem
          title="Chia sẻ gia đình"
          subtitle="Mã hoá đầu-cuối, phân quyền theo địa điểm"
          chevron
          onPress={() => router.push('/sites')}
        />
        <ListItem
          title="Chế độ Hub"
          subtitle={s.hubOn ? 'Máy này đang là Hub' : 'Điện thoại cũ theo dõi camera 24/7'}
          chevron
          onPress={() => router.push('/hub')}
        />
        <ListItem title="Ảnh và video đã lưu" chevron onPress={() => router.push('/library')} />
        <ListItem title="Điểm an ninh" chevron onPress={() => router.push('/security')} divider={false} />
      </Card>

      <Card>
        <Row between>
          <View style={{ flex: 1 }}>
            <T v="headline">Khoá app bằng vân tay hoặc mã máy</T>
            <T v="caption" muted>
              Hỏi lại khi mở app sau 30 giây
            </T>
          </View>
          <Toggle value={s.appLock} onChange={(v) => void setLock(v)} label="Khoá app" />
        </Row>
        <T v="headline">Tiết kiệm dữ liệu</T>
        <Segmented<DataSaver>
          options={[
            { key: 'auto', label: 'Tự động (4G)' },
            { key: 'on', label: 'Luôn bật' },
            { key: 'off', label: 'Tắt' },
          ]}
          value={s.dataSaver}
          onChange={s.setDataSaver}
        />
        <T v="caption" muted>
          Lưới luôn dùng luồng phụ. Khi tiết kiệm, xem một camera cũng dùng luồng phụ.
        </T>
        <Row between>
          <View style={{ flex: 1 }}>
            <T v="headline">Tóm tắt buổi sáng</T>
            <T v="caption" muted>
              Một thông báo sau 7 giờ sáng
            </T>
          </View>
          <Toggle value={s.digestOn} onChange={s.setDigestOn} label="Tóm tắt buổi sáng" />
        </Row>
        <Row between>
          <View style={{ flex: 1 }}>
            <T v="headline">AI lọc báo động giả{s.pro ? '' : ' (Pro)'}</T>
            <T v="caption" muted>
              Gửi ảnh nhỏ của sự kiện lên máy chủ để nhận ra người, xe, shipper và bỏ qua lá cây, bóng đổ. Ảnh không
              được lưu lại.
            </T>
          </View>
          <Toggle
            value={s.aiLabels && s.pro}
            onChange={(v) => (s.pro ? s.setAiLabels(v) : router.push('/pro'))}
            label="AI lọc báo động giả"
          />
        </Row>
      </Card>

      <Card>
        <T v="headline">Giao diện</T>
        <Segmented<ThemePref>
          options={[
            { key: 'dark', label: 'Tối' },
            { key: 'light', label: 'Sáng' },
            { key: 'system', label: 'Theo máy' },
          ]}
          value={s.theme}
          onChange={s.setTheme}
        />
      </Card>

      <Card>
        <ListItem title="Quyền riêng tư và giấy phép" chevron onPress={() => router.push('/about')} />
        <ListItem
          title="Xoá toàn bộ dữ liệu trên máy"
          titleColor="#f87171"
          onPress={() => setWipe(true)}
          divider={false}
        />
        <ExitAppItem />
      </Card>

      <Dialog
        visible={wipe}
        title="Xoá toàn bộ dữ liệu?"
        body="Xoá danh sách camera, mật khẩu camera, tài khoản hãng, sự kiện, ảnh, video và cài đặt trên máy này. Người nhà không xem được qua mã chia sẻ của bạn nữa. Gói Pro giữ nguyên. Camera và đầu ghi không bị ảnh hưởng. Không hoàn tác được."
        confirm="Xoá"
        cancel="Huỷ"
        destructive
        onCancel={() => setWipe(false)}
        onConfirm={() => {
          setWipe(false);
          void wipeAll().then(() => toast('Đã xoá dữ liệu trên máy này'));
        }}
      />
    </Screen>
  );
}
