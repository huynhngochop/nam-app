import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppBar, Banner, Button, Card, ProgressBar, Row, Screen, SectionHeader, T, TextField } from '@nam/ui';
import { openAdd, openVendorApp } from '../../src/addRoute';
import { brandOf } from '../../src/brands';
import { goBack } from '../../src/hooks';
import { VENDOR_APPS } from '../../src/lib/nearby';
import { parseLabelQr, pickForLabel, type LabelInfo } from '../../src/lib/qr';
import type { ScanDevice } from '../../src/lib/scan';
import { camkit, camkitAvailable } from '../../src/native/camkit';
import { setPrefill } from '../../src/prefill';
import { scanNetwork } from '../../src/scan';
import { camerasLeft, useMN } from '../../src/store';
import { HeroCard, IconTile, KitRow, ListCard, Pill, PillButton, useTones } from '../../src/ui/kit';

type Phase = 'idle' | 'reading' | 'searching' | 'found' | 'missing' | 'unknown';

/** Hãng có thêm qua tài khoản cloud (xem được cả khi ở ngoài). */
const CLOUD = new Set(['ezviz', 'imou', 'tuya']);

/**
 * Quét mã QR trên nhãn camera, như bước đầu của app chính hãng. Mã cho biết hãng, số serial và mã bảo vệ;
 * app tìm đúng camera đó trong Wi‑Fi nhà, điền sẵn mật khẩu và mở màn kết nối.
 */
export default function AddByQr() {
  const t = useTones();
  const left = useMN(camerasLeft);
  const have = useMN((s) => s.cameras);
  const [phase, setPhase] = useState<Phase>('idle');
  const [info, setInfo] = useState<LabelInfo | null>(null);
  const [found, setFound] = useState<{ device: ScanDevice; sure: boolean } | null>(null);
  const [progress, setProgress] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [typing, setTyping] = useState(!camkitAvailable);
  const [serial, setSerial] = useState('');
  const [code, setCode] = useState('');
  const run = useRef(0);
  const blocked = left <= 0;

  const added = useCallback((ip: string) => have.some((x) => x.host === ip), [have]);

  const search = useCallback(
    async (label: LabelInfo) => {
      const id = ++run.current;
      setInfo(label);
      setFound(null);
      setErr(null);
      if (label.url) {
        router.replace({ pathname: '/add/manual', params: { url: label.url, brand: label.brand } });
        return;
      }
      setPhase('searching');
      setProgress(0.1);
      let hit: { device: ScanDevice; sure: boolean } | null = null;
      try {
        await scanNetwork((devices, steps) => {
          if (run.current !== id) return;
          setProgress(Math.min(0.95, 0.1 + steps.length * 0.17));
          const r = pickForLabel(devices, label, added);
          // Khớp serial thì dừng chờ ngay; đoán theo hãng thì chờ quét xong cho chắc.
          if (r.device && (r.sure || steps.length >= 5)) {
            hit = { device: r.device, sure: r.sure };
            setFound(hit);
            setPhase('found');
          }
        });
      } catch {
        // không có Wi‑Fi: hiện các cách khác
      }
      if (run.current !== id) return;
      setProgress(1);
      if (!hit) setPhase('missing');
    },
    [added],
  );

  const readCode = useCallback(async () => {
    if (!camkitAvailable) {
      setTyping(true);
      return;
    }
    setPhase('reading');
    setErr(null);
    try {
      const raw = await camkit.scanCode();
      if (raw == null) {
        setPhase('idle');
        return;
      }
      const label = parseLabelQr(raw);
      if (!label) {
        setPhase('unknown');
        return;
      }
      await search(label);
    } catch {
      setPhase('idle');
      setTyping(true);
      setErr('Máy chưa mở được trình quét mã của Google. Bạn nhập số serial và mã trên nhãn ở dưới.');
    }
  }, [search]);

  useEffect(() => {
    if (camkitAvailable) void readCode();
    return () => {
      run.current++;
    };
    // Chỉ mở trình quét một lần khi vào màn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submitTyped = () => {
    const s = serial.trim().toUpperCase();
    const c = code.trim();
    if (!s && !c) {
      setErr('Nhập số serial (S/N) hoặc mã trên nhãn camera.');
      return;
    }
    const label = parseLabelQr(c ? `${s}\n${c}` : s) ?? { brand: 'generic' as const };
    void search({ ...label, serial: s || label.serial, code: c || label.code });
  };

  const brand = info ? brandOf(info.brand) : null;
  const app = info ? VENDOR_APPS[info.brand] : undefined;
  const title = brand && info?.brand !== 'generic' ? `${brand.name}${info?.model ? ` ${info.model}` : ''}` : 'Camera';

  const connect = () => {
    if (!found) return;
    openAdd(found.device, info?.code);
  };

  const manualWithLabel = () => {
    if (info?.code) setPrefill('manual', { user: brand?.defaultUser ?? 'admin', pass: info.code });
    router.push({ pathname: '/add/manual', params: { brand: info?.brand ?? 'generic' } });
  };

  return (
    <Screen scroll>
      <AppBar onBack={() => goBack('/add')} title="Quét mã trên camera" />
      {err ? <Banner tone="negative" text={err} /> : null}

      {phase === 'idle' || phase === 'reading' ? (
        <HeroCard>
          <Row style={{ alignItems: 'center', gap: 14 }}>
            <IconTile icon="maximize" solid size={48} />
            <View style={{ flex: 1, gap: 4 }}>
              <T v="headline">Quét mã QR trên thân camera</T>
              <T v="caption" style={{ color: t.heroSub }}>
                Mã thường in ở đáy hoặc sau lưng camera, cạnh số S/N. App đọc hãng, số serial và mã bảo vệ rồi tự tìm
                camera trong Wi‑Fi nhà.
              </T>
            </View>
          </Row>
          {camkitAvailable ? (
            <Button
              title={phase === 'reading' ? 'Đang mở máy ảnh…' : 'Mở máy ảnh quét mã'}
              loading={phase === 'reading'}
              onPress={() => void readCode()}
            />
          ) : null}
        </HeroCard>
      ) : null}

      {info && phase !== 'idle' && phase !== 'reading' ? (
        <Card>
          <Row style={{ alignItems: 'center', gap: 10 }}>
            <IconTile icon="tag" />
            <View style={{ flex: 1, gap: 2 }}>
              <T v="headline">{title}</T>
              <T v="caption" muted>
                {[info.serial ? `S/N ${info.serial}` : null, info.code ? 'đã đọc mã bảo vệ' : null]
                  .filter(Boolean)
                  .join(' · ') || 'Mã không có số serial'}
              </T>
            </View>
          </Row>
          {phase === 'searching' ? (
            <View style={{ gap: 6 }}>
              <ProgressBar value={progress} />
              <T v="caption" muted>
                Đang tìm camera này trong Wi‑Fi nhà…
              </T>
            </View>
          ) : null}
        </Card>
      ) : null}

      {phase === 'found' && found ? (
        <HeroCard>
          <KitRow
            left={<IconTile icon="check" tone="ok" />}
            title={
              found.sure
                ? 'Đã thấy đúng camera trên nhãn'
                : `Có 1 camera ${brandOf(found.device.brand).name} trong Wi‑Fi`
            }
            sub={
              <Row style={{ gap: 6, alignItems: 'center' }}>
                <T v="caption" muted>
                  {found.device.ip}
                </T>
                {found.device.activated === false ? <Pill label="Chưa kích hoạt" tone="warn" /> : null}
              </Row>
            }
            right={
              added(found.device.ip) ? (
                <Pill label="Đã thêm" tone="muted" />
              ) : (
                <PillButton title="Kết nối" kind="primary" disabled={blocked} onPress={connect} />
              )
            }
          />
          {!found.sure ? (
            <T v="caption" style={{ color: t.heroSub }}>
              Camera này không báo số serial nên app chưa chắc là đúng máy trên nhãn. Nếu sai mật khẩu, bạn nhập lại ở
              bước sau.
            </T>
          ) : null}
          {found.device.activated === false ? (
            <T v="caption" style={{ color: t.heroSub }}>
              Camera mới chưa đặt mật khẩu: vào màn Quét camera, bấm Kích hoạt để đặt mật khẩu trước.
            </T>
          ) : null}
        </HeroCard>
      ) : null}

      {phase === 'missing' ? (
        <>
          <SectionHeader title="Chưa thấy camera này trong Wi‑Fi nhà" />
          <T v="caption" muted>
            Camera mới mua hoặc vừa reset chưa vào Wi‑Fi. Cài Wi‑Fi cho camera bằng app của hãng (mỗi hãng một cách
            riêng, gắn với tài khoản của hãng), xong quay lại đây quét lại là thấy.
          </T>
          <ListCard>
            {app ? (
              <KitRow
                left={<IconTile icon="wifi" tone="warn" />}
                title={`Cài Wi‑Fi bằng app ${app.name}`}
                sub="Mở app nếu đã cài, chưa có thì mở Google Play"
                right={<PillButton title="Mở" kind="warn" onPress={() => void openVendorApp(app.android)} />}
              />
            ) : null}
            {info && CLOUD.has(info.brand) ? (
              <KitRow
                left={<IconTile icon="cloud" />}
                title={`Thêm qua tài khoản ${brandOf(info.brand).name}`}
                sub="Xem được cả khi không ở nhà"
                right={<PillButton title="Mở" kind="ghost" onPress={() => router.push('/add/cloud')} />}
              />
            ) : null}
            <KitRow
              left={<IconTile icon="refresh-cw" />}
              title="Quét lại Wi‑Fi"
              sub="Khi camera đã vào cùng Wi‑Fi với điện thoại"
              right={<PillButton title="Quét" kind="ghost" onPress={() => info && void search(info)} />}
            />
            <KitRow
              left={<IconTile icon="edit-3" />}
              title="Nhập IP bằng tay"
              sub={info?.code ? 'Mật khẩu trên nhãn được điền sẵn' : 'Khi biết địa chỉ của camera'}
              right={<PillButton title="Nhập" kind="ghost" disabled={blocked} onPress={manualWithLabel} />}
            />
          </ListCard>
        </>
      ) : null}

      {phase === 'unknown' ? (
        <Banner
          tone="negative"
          text="Mã này không có thông tin camera. Thử mã QR khác trên nhãn (gần dòng S/N), hoặc nhập số serial và mã bên dưới."
        />
      ) : null}

      {typing || phase === 'unknown' || phase === 'missing' ? (
        <Card>
          <T v="headline">Nhập mã trên nhãn</T>
          <TextField
            label="Số serial (S/N)"
            value={serial}
            onChangeText={setSerial}
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder="E12345678"
          />
          <TextField
            label="Mã xác minh / mã an toàn"
            value={code}
            onChangeText={setCode}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
          />
          <Button title="Tìm camera" variant="secondary" onPress={submitTyped} />
        </Card>
      ) : phase === 'idle' ? (
        <Button title="Không quét được? Nhập mã bằng tay" variant="text" onPress={() => setTyping(true)} />
      ) : null}

      <T v="caption" muted center>
        Mã bảo vệ chỉ dùng để kết nối camera, lưu trong vùng bảo mật của máy, không gửi đi đâu.
      </T>
    </Screen>
  );
}
