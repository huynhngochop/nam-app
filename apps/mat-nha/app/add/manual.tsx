import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  AppBar,
  Banner,
  Button,
  Card,
  Chip,
  Chips,
  Row,
  Screen,
  Segmented,
  Stepper,
  T,
  TextField,
  Toggle,
  useToast,
} from '@nam/ui';
import { uid } from '@nam/core';
import { BRANDS, brandOf } from '../../src/brands';
import { deviceUrl, probeOnvif, rtspDraft, urlDraft, type CameraDraft } from '../../src/connectors/onvif';
import { goBack } from '../../src/hooks';
import { credentialsIn } from '../../src/lib/net';
import { takePrefill } from '../../src/prefill';
import { setCredential } from '../../src/secure';
import { camerasLeft, useMN } from '../../src/store';
import type { BrandId } from '../../src/types';
import { ReusePassword } from '../../src/ui/ReusePassword';

type Mode = 'brand' | 'url';

/** Thêm tay: theo hãng (IP, cổng, tài khoản, số kênh đầu ghi) hoặc dán đường dẫn RTSP/HLS. */
export default function AddManual() {
  const p = useLocalSearchParams<{
    host?: string;
    brand?: BrandId;
    nvr?: string;
    port?: string;
    http?: string;
    url?: string;
  }>();
  const toast = useToast();
  const left = useMN(camerasLeft);
  const [mode, setMode] = useState<Mode>(p.url ? 'url' : 'brand');
  const [brand, setBrand] = useState<BrandId>((p.brand as BrandId) || 'generic');
  const b = brandOf(brand);
  const [host, setHost] = useState(p.host ?? '');
  const [rtspPort, setRtspPort] = useState(p.port || String(b.rtspPort));
  const [httpPort, setHttpPort] = useState(p.http || String(b.onvifPort ?? 80));
  const [user, setUser] = useState(b.defaultUser ?? 'admin');
  const [pass, setPass] = useState('');
  const [name, setName] = useState('');
  const [channels, setChannels] = useState(p.nvr ? 4 : 1);
  const [tryOnvif, setTryOnvif] = useState(true);
  const [tcp, setTcp] = useState(false);
  const [url, setUrl] = useState(p.url ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fromLabel, setFromLabel] = useState(false);
  const took = useRef(false);

  // Mật khẩu đọc từ mã QR trên nhãn (màn Quét mã) chờ ở bộ nhớ: điền sẵn một lần.
  useEffect(() => {
    if (took.current) return;
    took.current = true;
    const c = takePrefill(p.host || 'manual');
    if (!c) return;
    if (c.user) setUser(c.user);
    setPass(c.pass);
    setFromLabel(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickBrand = (id: BrandId) => {
    setBrand(id);
    const nb = brandOf(id);
    setRtspPort(String(nb.rtspPort));
    if (!p.http) setHttpPort(String(nb.onvifPort ?? 80));
    if (nb.defaultUser) setUser(nb.defaultUser);
  };

  const add = async (drafts: CameraDraft[], cred: { user: string; pass: string } | null) => {
    const st = useMN.getState();
    const items = drafts.slice(0, left).map((d) => ({ ...d, id: uid(), siteId: st.siteId, tcp: tcp || undefined }));
    for (const it of items) await setCredential(it.id, cred);
    st.addCameras(items);
    toast(`Đã thêm ${items.length} camera`, { tone: 'success' });
    router.replace(items.length === 1 ? `/camera/${items[0].id}` : '/(tabs)/live');
  };

  const submit = async () => {
    setErr(null);
    if (mode === 'url') {
      if (!/^(rtsp|rtsps|https?):\/\//i.test(url.trim())) {
        setErr('Đường dẫn phải bắt đầu bằng rtsp:// hoặc http(s)://');
        return;
      }
      const cred = credentialsIn(url.trim());
      await add([urlDraft(url, name || 'Camera', brand)], cred);
      return;
    }
    const h = host.trim();
    if (!/^[\w.-]+$|^\[?[0-9a-f:]+\]?$/i.test(h)) {
      setErr('Nhập địa chỉ IP hoặc tên miền của camera, ví dụ 192.168.1.64');
      return;
    }
    if (b.tier === 3) {
      setErr(b.hint ?? 'Hãng này chưa được hỗ trợ.');
      return;
    }
    setBusy(true);
    const cred = { user, pass };
    try {
      if (tryOnvif) {
        try {
          const drafts = await probeOnvif(deviceUrl(h, Number(httpPort) || 80), cred, {
            name: name || undefined,
            brand,
          });
          await add(drafts, cred);
          return;
        } catch (e) {
          if ((e as { code?: string })?.code === 'AUTH') {
            setErr('Camera báo sai tên đăng nhập hoặc mật khẩu.');
            return;
          }
          // Không có ONVIF: dùng đường dẫn RTSP mặc định của hãng.
        }
      }
      const drafts = rtspDraft({
        brand,
        host: h,
        port: Number(rtspPort) || b.rtspPort,
        channels,
        name: name || undefined,
      });
      if (!drafts.length) {
        setErr(
          'Hãng này không có đường dẫn RTSP mặc định. Chọn "Dán đường dẫn" và nhập đường dẫn trong hướng dẫn của camera.',
        );
        return;
      }
      await add(drafts, cred);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll footer={<Button title="Thêm camera" full loading={busy} disabled={left <= 0} onPress={submit} />}>
      <AppBar onBack={() => goBack('/add')} title={p.nvr ? 'Thêm đầu ghi' : 'Thêm bằng tay'} />
      <Segmented<Mode>
        options={[
          { key: 'brand', label: 'Theo hãng' },
          { key: 'url', label: 'Dán đường dẫn' },
        ]}
        value={mode}
        onChange={setMode}
      />
      {err ? <Banner tone="negative" text={err} /> : null}
      <Card>
        <T v="caption" muted weight="semibold">
          Hãng
        </T>
        <Chips scroll>
          {BRANDS.map((x) => (
            <Chip key={x.id} label={x.name} selected={x.id === brand} onPress={() => pickBrand(x.id)} />
          ))}
        </Chips>
        {b.hint ? (
          <T v="caption" muted>
            {b.hint}
          </T>
        ) : null}
      </Card>
      {mode === 'url' ? (
        <Card>
          <TextField
            label="Đường dẫn"
            value={url}
            onChangeText={setUrl}
            placeholder="rtsp://admin:matkhau@192.168.1.64:554/..."
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TextField label="Tên camera" value={name} onChangeText={setName} placeholder="Cổng trước" />
          <T v="caption" muted>
            Mật khẩu trong đường dẫn được tách ra và lưu riêng trong vùng bảo mật của máy.
          </T>
        </Card>
      ) : (
        <Card>
          <TextField
            label="Địa chỉ IP"
            value={host}
            onChangeText={setHost}
            placeholder="192.168.1.64"
            keyboardType="numbers-and-punctuation"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Row>
            <View style={{ flex: 1 }}>
              <TextField label="Cổng RTSP" value={rtspPort} onChangeText={setRtspPort} keyboardType="number-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <TextField
                label="Cổng ONVIF/HTTP"
                value={httpPort}
                onChangeText={setHttpPort}
                keyboardType="number-pad"
              />
            </View>
          </Row>
          <TextField
            label="Tên đăng nhập"
            value={user}
            onChangeText={setUser}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TextField
            label={b.passwordLabel ?? 'Mật khẩu'}
            value={pass}
            onChangeText={setPass}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
          {fromLabel ? (
            <T v="caption" muted>
              Đã điền mật khẩu từ mã QR trên nhãn camera.
            </T>
          ) : (
            <ReusePassword
              brand={brand}
              onPick={(c) => {
                if (c.user) setUser(c.user);
                setPass(c.pass);
              }}
            />
          )}
          <TextField
            label="Tên camera"
            value={name}
            onChangeText={setName}
            placeholder={p.nvr ? 'Đầu ghi cửa hàng' : 'Cổng trước'}
          />
          <Row between>
            <T v="headline">Số kênh (đầu ghi)</T>
            <Stepper value={channels} onChange={setChannels} min={1} max={64} />
          </Row>
          <Row between>
            <View style={{ flex: 1 }}>
              <T v="headline">Hỏi camera qua ONVIF trước</T>
              <T v="caption" muted>
                Tự lấy đúng đường dẫn, xoay PTZ, sự kiện
              </T>
            </View>
            <Toggle value={tryOnvif} onChange={setTryOnvif} label="Hỏi qua ONVIF" />
          </Row>
        </Card>
      )}
      <Card>
        <Row between>
          <View style={{ flex: 1 }}>
            <T v="headline">Ép dùng TCP</T>
            <T v="caption" muted>
              Bật nếu hình bị vỡ hoặc không lên khi xem qua 4G, VPN
            </T>
          </View>
          <Toggle value={tcp} onChange={setTcp} label="Ép dùng TCP" />
        </Row>
      </Card>
    </Screen>
  );
}
