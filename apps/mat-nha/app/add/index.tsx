import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import {
  AppBar,
  Badge,
  Button,
  Card,
  Chip,
  Chips,
  Grid,
  Icon,
  ListItem,
  Row,
  Screen,
  SectionHeader,
  T,
  useTheme,
} from '@nam/ui';
import { BRANDS, brandOf } from '../../src/brands';
import { goBack } from '../../src/hooks';
import { camkit, camkitAvailable } from '../../src/native/camkit';
import { mergeFound, parseProbeMatch, subnetHosts, type Found } from '../../src/onvif/discovery';
import { camerasLeft, useMN } from '../../src/store';

/** Thêm camera: quét Wi‑Fi (ONVIF + cổng RTSP), hoặc chọn cách khác. */
export default function AddCamera() {
  const { c } = useTheme();
  const left = useMN(camerasLeft);
  const have = useMN((s) => s.cameras);
  const [scanning, setScanning] = useState(false);
  const [found, setFound] = useState<Found[]>([]);
  const [rtspOnly, setRtspOnly] = useState<string[]>([]);
  const [done, setDone] = useState(false);

  const scan = useCallback(async () => {
    if (!camkitAvailable) {
      setDone(true);
      return;
    }
    setScanning(true);
    setDone(false);
    try {
      const replies = await camkit.discover(3500);
      const list = mergeFound(replies.map((r) => parseProbeMatch(r.ip, r.xml)).filter((x): x is Found => !!x));
      setFound(list);
      // Camera không trả lời ONVIF nhưng mở cổng RTSP 554 (Yoosee, Tapo chưa bật ONVIF…)
      const net = await camkit.localNetwork();
      const hosts = subnetHosts(net.ip, net.prefix).filter((h) => !list.some((f) => f.ip === h));
      const open = await camkit.scanPorts(hosts, [554], 350);
      setRtspOnly([...new Set(open.map((o) => o.host))]);
    } catch {
      // không quét được (không có Wi‑Fi): vẫn cho thêm tay
    } finally {
      setScanning(false);
      setDone(true);
    }
  }, []);

  useEffect(() => {
    void scan();
  }, [scan]);

  const added = (ip: string) => have.some((x) => x.host === ip);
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
      <Card>
        <Row between>
          <T v="headline">Tìm thấy trong Wi‑Fi nhà bạn</T>
          {scanning ? (
            <Badge label="Đang quét" tone="positive" />
          ) : (
            <Button title="Quét lại" size="sm" variant="text" onPress={scan} />
          )}
        </Row>
        <T v="caption" muted>
          Tự nhận hãng, cổng RTSP và chuẩn ONVIF.
        </T>
        {!camkitAvailable ? (
          <T v="caption" muted>
            Quét mạng cần bản cài Android của Mắt Nhà. Bạn vẫn thêm tay được bên dưới.
          </T>
        ) : null}
        {found.map((f) => (
          <ListItem
            key={f.ip}
            title={f.name || brandOf(f.brand).name}
            subtitle={`${f.ip} · ONVIF${f.hardware ? ` · ${f.hardware}` : ''}`}
            right={
              added(f.ip) ? (
                <Badge label="Đã thêm" />
              ) : (
                <Button
                  title="Thêm"
                  size="sm"
                  disabled={blocked}
                  onPress={() =>
                    router.push({
                      pathname: '/add/onvif',
                      params: { xaddr: f.xaddr, name: f.name ?? '', brand: f.brand },
                    })
                  }
                />
              )
            }
          />
        ))}
        {rtspOnly.map((ip) => (
          <ListItem
            key={ip}
            title="Camera chưa rõ hãng"
            subtitle={`${ip} · có cổng RTSP 554`}
            right={
              added(ip) ? (
                <Badge label="Đã thêm" />
              ) : (
                <Button
                  title="Thử"
                  size="sm"
                  variant="secondary"
                  disabled={blocked}
                  onPress={() => router.push({ pathname: '/add/manual', params: { host: ip } })}
                />
              )
            }
          />
        ))}
        {done && !scanning && !found.length && !rtspOnly.length ? (
          <T v="caption" muted>
            Không thấy camera nào. Kiểm tra điện thoại và camera cùng một mạng Wi‑Fi, hoặc thêm bằng cách khác.
          </T>
        ) : null}
      </Card>

      <SectionHeader title="Cách khác" />
      <Grid min={2}>
        <Method
          icon="link"
          title="Nhập RTSP/ONVIF"
          body="IP, cổng, mật khẩu, hoặc dán đường dẫn"
          onPress={() => router.push('/add/manual')}
          disabled={blocked}
        />
        <Method
          icon="hard-drive"
          title="Đầu ghi NVR/DVR"
          body="Thêm mọi kênh một lần"
          onPress={() => router.push({ pathname: '/add/manual', params: { nvr: '1' } })}
          disabled={blocked}
        />
        <Method
          icon="cloud"
          title="Tài khoản hãng"
          body="Ezviz, Imou, Tuya/Smart Life"
          onPress={() => router.push('/add/cloud')}
          disabled={blocked}
        />
        <Method icon="users" title="Mã chia sẻ" body="Người nhà gửi cho bạn" onPress={() => router.push('/add/join')} />
      </Grid>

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
      <View style={{ height: 8 }} />
      <T v="caption" muted>
        Ảnh và video chỉ đi giữa camera và máy bạn. Mật khẩu camera lưu trong vùng bảo mật của điện thoại.
      </T>
      <Icon name="lock" color={c.inkMuted} size={14} />
    </Screen>
  );
}

function Method({
  icon,
  title,
  body,
  onPress,
  disabled,
}: {
  icon: React.ComponentProps<typeof Icon>['name'];
  title: string;
  body: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Card
      onPress={disabled ? undefined : onPress}
      accessibilityLabel={title}
      style={disabled ? { opacity: 0.5 } : undefined}
    >
      <Icon name={icon} color={c.a} />
      <T v="headline">{title}</T>
      <T v="caption" muted>
        {body}
      </T>
    </Card>
  );
}
