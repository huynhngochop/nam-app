import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { router } from 'expo-router';
import { AppBar, Button, ProgressBar, Row, Screen, SectionHeader, Sheet, T, useTheme } from '@nam/ui';
import { brandOf } from '../../src/brands';
import { goBack } from '../../src/hooks';
import { playStoreUrl, type NearbyCam } from '../../src/lib/nearby';
import type { ScanDevice } from '../../src/lib/scan';
import { camkitAvailable } from '../../src/native/camkit';
import { scanNearby, scanNetwork, STEP_LABEL, type ScanStep } from '../../src/scan';
import { camerasLeft, useMN } from '../../src/store';
import { HeroCard, IconTile, KitRow, ListCard, Pill, PillButton, useTones, type Tone } from '../../src/ui/kit';

const STEPS: ScanStep[] = ['onvif', 'brands', 'upnp', 'ports', 'web'];
const SHORT: Record<ScanStep, string> = {
  onvif: 'ONVIF',
  brands: 'Hãng',
  upnp: 'UPnP',
  ports: 'RTSP',
  web: 'Nhận diện',
};

const MARK: Partial<Record<string, { text: string; tone: Tone }>> = {
  hikvision: { text: 'HIK', tone: 'danger' },
  ezviz: { text: 'EZ', tone: 'danger' },
  dahua: { text: 'DH', tone: 'info' },
  kbvision: { text: 'KB', tone: 'info' },
  imou: { text: 'IM', tone: 'info' },
  tapo: { text: 'TP', tone: 'ok' },
  reolink: { text: 'RL', tone: 'info' },
  uniview: { text: 'UV', tone: 'info' },
  yoosee: { text: 'YS', tone: 'ok' },
  tuya: { text: 'SL', tone: 'warn' },
  xiaomi: { text: 'MI', tone: 'warn' },
};
const markOf = (brand: string) => MARK[brand] ?? { text: 'IP', tone: 'muted' as Tone };

/** Quét camera: mạng nội bộ (mọi giao thức) và camera chưa vào Wi‑Fi (Wi‑Fi do camera phát, Bluetooth). */
export default function Scan() {
  const { c } = useTheme();
  const t = useTones();
  const left = useMN(camerasLeft);
  const have = useMN((s) => s.cameras);
  const [devices, setDevices] = useState<ScanDevice[]>([]);
  const [done, setDone] = useState<ScanStep[]>([]);
  const [running, setRunning] = useState(false);
  const [nearby, setNearby] = useState<NearbyCam[] | null>(null);
  const [nearbyMsg, setNearbyMsg] = useState<string | null>(null);
  const [nearbyBusy, setNearbyBusy] = useState(false);
  const [activate, setActivate] = useState<ScanDevice | null>(null);
  const run = useRef(0);

  const scan = useCallback(async () => {
    const id = ++run.current;
    setRunning(true);
    setDone([]);
    setDevices([]);
    try {
      await scanNetwork((d, steps) => {
        if (run.current !== id) return;
        setDevices(d);
        setDone(steps);
      });
    } catch {
      // không có Wi‑Fi: vẫn cho thêm tay
    } finally {
      if (run.current === id) {
        setRunning(false);
        setDone(STEPS);
      }
    }
  }, []);

  useEffect(() => {
    void scan();
    return () => {
      run.current++;
    };
  }, [scan]);

  const findNearby = async () => {
    setNearbyBusy(true);
    setNearbyMsg(null);
    try {
      const r = await scanNearby();
      if (!r) {
        setNearbyMsg('Cần quyền "Thiết bị lân cận" để thấy camera chưa cài. Bạn bật lại trong Cài đặt của máy.');
        return;
      }
      setNearby(r.cams);
      if (!r.wifi && !r.bluetooth) setNearbyMsg('Bật Wi‑Fi hoặc Bluetooth rồi tìm lại.');
      else if (!r.bluetooth) setNearbyMsg('Bluetooth đang tắt: chỉ tìm qua Wi‑Fi do camera phát.');
    } finally {
      setNearbyBusy(false);
    }
  };

  const added = (ip: string) => have.some((x) => x.host === ip);
  const blocked = left <= 0;
  const progress = done.length / STEPS.length;
  const stepNow = STEPS.find((s) => !done.includes(s));

  const add = (d: ScanDevice) => {
    if (d.xaddr) {
      router.push({ pathname: '/add/onvif', params: { xaddr: d.xaddr, name: d.name ?? '', brand: d.brand } });
      return;
    }
    router.push({
      pathname: '/add/manual',
      params: {
        host: d.ip,
        brand: d.brand,
        ...(d.rtspPort && d.rtspPort !== 554 ? { port: String(d.rtspPort) } : {}),
        ...(d.httpPort && d.httpPort !== 80 ? { http: String(d.httpPort) } : {}),
      },
    });
  };

  return (
    <Screen scroll>
      <AppBar
        onBack={() => goBack('/add')}
        title="Quét camera"
        right={<Button title="Quét lại" size="sm" variant="secondary" disabled={running} onPress={scan} />}
      />

      <HeroCard>
        <Row style={{ alignItems: 'center', gap: 14 }}>
          <IconTile icon="wifi" solid size={48} />
          <View style={{ flex: 1, gap: 6 }}>
            <T v="headline">
              {!camkitAvailable
                ? 'Quét cần bản cài Android'
                : running
                  ? devices.length
                    ? `Đã thấy ${devices.length} thiết bị`
                    : 'Đang tìm trong Wi‑Fi nhà…'
                  : `Tìm thấy ${devices.length} thiết bị`}
            </T>
            <ProgressBar value={progress} />
            <T v="caption" style={{ color: t.heroSub }}>
              {running && stepNow
                ? `Đang dò: ${STEP_LABEL[stepNow]}`
                : 'Đã quét ONVIF, giao thức hãng, UPnP, cổng video'}
            </T>
          </View>
        </Row>
        <Row style={{ flexWrap: 'wrap', gap: 4 }}>
          {STEPS.map((s) => (
            <Pill
              key={s}
              label={done.includes(s) ? `${SHORT[s]} ✓` : `${SHORT[s]}…`}
              tone={done.includes(s) ? 'ok' : 'info'}
            />
          ))}
        </Row>
      </HeroCard>

      <SectionHeader title="Trong Wi‑Fi nhà bạn" />
      {devices.length ? (
        <ListCard>
          {devices.map((d) => {
            const m = markOf(d.brand);
            const inactive = d.activated === false;
            const name = d.name || (d.model ? `${brandOf(d.brand).name} ${d.model}` : brandOf(d.brand).name);
            const tag = inactive
              ? { label: 'Chưa kích hoạt', tone: 'warn' as Tone }
              : d.xaddr
                ? { label: 'ONVIF', tone: 'info' as Tone }
                : d.rtspPort
                  ? { label: `RTSP ${d.rtspPort}`, tone: 'info' as Tone }
                  : { label: 'Web', tone: 'muted' as Tone };
            return (
              <KitRow
                key={d.ip}
                left={<IconTile text={m.text} tone={m.tone} />}
                title={name}
                sub={
                  <Row style={{ gap: 6, alignItems: 'center' }}>
                    <T v="caption" muted>
                      {d.ip}
                    </T>
                    <Pill label={tag.label} tone={tag.tone} />
                  </Row>
                }
                right={
                  added(d.ip) ? (
                    <Pill label="Đã thêm" tone="muted" />
                  ) : inactive ? (
                    <PillButton title="Kích hoạt" kind="light" onPress={() => setActivate(d)} />
                  ) : (
                    <PillButton
                      title={d.xaddr || d.rtspPort ? 'Thêm' : 'Thử'}
                      kind={d.xaddr || d.rtspPort ? 'primary' : 'ghost'}
                      disabled={blocked}
                      onPress={() => add(d)}
                    />
                  )
                }
              />
            );
          })}
        </ListCard>
      ) : (
        <T v="caption" muted>
          {running
            ? 'Đang tìm…'
            : 'Không thấy camera nào. Kiểm tra điện thoại và camera cùng một mạng Wi‑Fi (không phải Wi‑Fi khách), hoặc thêm tay.'}
        </T>
      )}

      <SectionHeader title="Camera chưa vào Wi‑Fi" />
      <T v="caption" muted>
        Camera mới mua hoặc vừa reset tự phát Wi‑Fi hoặc Bluetooth. Cài Wi‑Fi bằng app của hãng, xong quay lại đây quét
        là thấy.
      </T>
      {nearby?.length ? (
        <View style={{ gap: 8 }}>
          {nearby.map((n) => (
            <HeroCard key={n.id} tone="warn" style={{ padding: 0, gap: 0 }}>
              <KitRow
                left={<IconTile text={n.via === 'wifi' ? 'WI‑FI' : 'BLE'} tone="warn" />}
                title={n.sure ? `${brandOf(n.brand).name} · ${n.label}` : n.label}
                sub={
                  <T v="caption" style={{ color: t.warnSub }}>
                    {n.via === 'wifi' ? 'Phát Wi‑Fi riêng' : 'Bluetooth, đang chờ cài'}
                    {n.sure ? '' : ' · có thể là camera'}
                    {(n.rssi ?? -100) > -60 ? ' · rất gần' : ''}
                  </T>
                }
                right={
                  n.app ? (
                    <PillButton
                      title={`Mở ${n.app.name}`}
                      kind="warn"
                      onPress={() => void Linking.openURL(playStoreUrl(n.app!.android))}
                    />
                  ) : undefined
                }
              />
            </HeroCard>
          ))}
        </View>
      ) : nearby ? (
        <T v="caption" muted>
          Không thấy camera nào đang chờ cài quanh đây.
        </T>
      ) : null}
      {nearbyMsg ? (
        <T v="caption" style={{ color: c.warning }}>
          {nearbyMsg}
        </T>
      ) : null}
      <Button
        title={nearby ? 'Tìm lại camera chưa cài' : 'Tìm camera chưa cài'}
        variant="secondary"
        loading={nearbyBusy}
        disabled={!camkitAvailable || nearbyBusy}
        onPress={findNearby}
      />
      <T v="caption" muted center>
        Chỉ đọc tín hiệu quanh máy, không định vị bạn. Video và mật khẩu không rời điện thoại.
      </T>

      <Sheet visible={!!activate} onClose={() => setActivate(null)} title="Kích hoạt camera">
        <T>
          Camera Hikvision mới cần đặt mật khẩu quản trị lần đầu. Mở trang của camera, đặt mật khẩu mạnh, rồi quay lại
          bấm Thêm.
        </T>
        <T v="caption" muted>
          {activate
            ? `Địa chỉ: http://${activate.ip}${activate.httpPort && activate.httpPort !== 80 ? `:${activate.httpPort}` : ''}`
            : ''}
        </T>
        <Button
          title="Mở trang camera"
          onPress={() => {
            if (!activate) return;
            const p = activate.httpPort && activate.httpPort !== 80 ? `:${activate.httpPort}` : '';
            void Linking.openURL(`http://${activate.ip}${p}`);
          }}
        />
        <Button
          title="Đã kích hoạt, thêm camera"
          variant="secondary"
          onPress={() => {
            const d = activate;
            setActivate(null);
            if (d) add({ ...d, activated: true });
          }}
        />
      </Sheet>
    </Screen>
  );
}
