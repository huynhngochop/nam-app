import React, { useState } from 'react';
import { Linking } from 'react-native';
import { router } from 'expo-router';
import {
  AppBar,
  Banner,
  Button,
  Card,
  Check,
  Chip,
  Chips,
  ListItem,
  Screen,
  Segmented,
  T,
  TextField,
  useToast,
} from '@nam/ui';
import { uid } from '@nam/core';
import { capsFor } from '../../src/brands';
import { DRIVERS } from '../../src/connectors';
import type { CloudDevice } from '../../src/connectors/cloud/common';
import { goBack } from '../../src/hooks';
import { setCloudSecret, setCredential } from '../../src/secure';
import { camerasLeft, useMN } from '../../src/store';
import type { CloudAccount, CloudBrand } from '../../src/types';

const INFO: Record<
  CloudBrand,
  { name: string; key: string; secret: string; regions: { key: string; label: string }[]; help: string; url: string }
> = {
  ezviz: {
    name: 'Ezviz',
    key: 'AppKey',
    secret: 'AppSecret',
    regions: [{ key: 'global', label: 'Toàn cầu' }],
    help: 'Đăng ký tài khoản nhà phát triển Ezviz bằng chính tài khoản app Ezviz, tạo ứng dụng và chép AppKey, AppSecret.',
    url: 'https://open.ezvizlife.com',
  },
  imou: {
    name: 'Imou',
    key: 'App ID',
    secret: 'App Secret',
    regions: [
      { key: 'sg', label: 'Singapore' },
      { key: 'eu', label: 'Châu Âu' },
      { key: 'us', label: 'Mỹ' },
    ],
    help: 'Vào open.imou.com bằng tài khoản Imou Life, mở Bảng điều khiển › Thông tin ứng dụng, chép App ID và App Secret. Camera phải có trong tài khoản Imou Life đó.',
    url: 'https://open.imou.com',
  },
  tuya: {
    name: 'Tuya / Smart Life',
    key: 'Access ID',
    secret: 'Access Secret',
    regions: [
      { key: 'sg', label: 'Singapore' },
      { key: 'us', label: 'Mỹ' },
      { key: 'eu', label: 'Châu Âu' },
      { key: 'in', label: 'Ấn Độ' },
    ],
    help: 'Tạo dự án Cloud trên iot.tuya.com, liên kết tài khoản app Smart Life (Devices › Link App Account), chép Access ID/Secret và UID của tài khoản.',
    url: 'https://iot.tuya.com',
  },
};

/** Thêm camera qua cloud của hãng (xem được cả khi không ở nhà). */
export default function AddCloud() {
  const toast = useToast();
  const left = useMN(camerasLeft);
  const [brand, setBrand] = useState<CloudBrand>('ezviz');
  const info = INFO[brand];
  const [region, setRegion] = useState(info.regions[0].key);
  const [appKey, setAppKey] = useState('');
  const [secret, setSecret] = useState('');
  const [uidStr, setUid] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [devices, setDevices] = useState<CloudDevice[]>([]);
  const [pick, setPick] = useState<Set<number>>(new Set());
  const [code, setCode] = useState('');

  const pickBrand = (b: CloudBrand) => {
    setBrand(b);
    setRegion(INFO[b].regions[0].key);
    setDevices([]);
    setErr(null);
  };

  const account = (): CloudAccount => ({
    id: 'probe',
    brand,
    name: info.name,
    region,
    appKey: appKey.trim(),
    uid: uidStr.trim() || undefined,
    createdAt: Date.now(),
  });

  const connect = async () => {
    setBusy(true);
    setErr(null);
    try {
      const list = await DRIVERS[brand].list(account(), secret.trim());
      setDevices(list);
      setPick(new Set(list.map((_, i) => i).slice(0, left)));
      if (!list.length) setErr('Tài khoản chưa có camera nào.');
    } catch (e) {
      setErr((e as Error).message || 'Không kết nối được tài khoản');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const st = useMN.getState();
    const accId = st.addAccount({
      brand,
      name: info.name,
      region,
      appKey: appKey.trim(),
      uid: uidStr.trim() || undefined,
    });
    await setCloudSecret(accId, secret.trim());
    const chosen = devices.filter((_, i) => pick.has(i)).slice(0, left);
    const items = chosen.map((d) => ({
      id: uid(),
      siteId: st.siteId,
      name: d.name,
      brand,
      connector: brand,
      channel: d.channel,
      streams: {},
      cloud: { account: accId, deviceId: d.deviceId, channel: d.channel },
      caps: capsFor(brand, brand, { ptz: d.ptz }),
      model: d.model,
    }));
    // Ezviz mã hoá hình: lưu mã xác minh như "mật khẩu" của camera.
    for (const it of items) if (code.trim()) await setCredential(it.id, { user: '', pass: code.trim() });
    st.addCameras(items);
    toast(`Đã thêm ${items.length} camera`, { tone: 'success' });
    router.replace('/(tabs)/live');
  };

  const anyEncrypted = devices.some((d, i) => pick.has(i) && d.encrypted);

  return (
    <Screen
      scroll
      footer={
        devices.length ? (
          <Button
            title={`Thêm ${pick.size} camera`}
            full
            disabled={!pick.size || (anyEncrypted && !code.trim())}
            onPress={save}
          />
        ) : (
          <Button
            title="Kết nối tài khoản"
            full
            loading={busy}
            disabled={!appKey.trim() || !secret.trim()}
            onPress={connect}
          />
        )
      }
    >
      <AppBar onBack={() => goBack('/add')} title="Tài khoản hãng" />
      <Chips scroll>
        {(Object.keys(INFO) as CloudBrand[]).map((b) => (
          <Chip key={b} label={INFO[b].name} selected={b === brand} onPress={() => pickBrand(b)} />
        ))}
      </Chips>
      {err ? <Banner tone="negative" text={err} /> : null}
      {!devices.length ? (
        <Card>
          <T v="caption" muted>
            {info.help}
          </T>
          <Button
            title={`Mở ${info.url.replace('https://', '')}`}
            variant="text"
            size="sm"
            icon="external-link"
            onPress={() => void Linking.openURL(info.url)}
          />
          {info.regions.length > 1 ? <Segmented options={info.regions} value={region} onChange={setRegion} /> : null}
          <TextField
            label={info.key}
            value={appKey}
            onChangeText={setAppKey}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TextField
            label={info.secret}
            value={secret}
            onChangeText={setSecret}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
          {brand === 'tuya' ? (
            <TextField label="UID tài khoản Smart Life" value={uidStr} onChangeText={setUid} autoCapitalize="none" />
          ) : null}
          <T v="caption" muted>
            Khoá bí mật chỉ lưu trong vùng bảo mật của máy này và chỉ gửi tới máy chủ của {info.name}.
          </T>
        </Card>
      ) : (
        <Card>
          <T v="headline">{devices.length} camera trong tài khoản</T>
          {devices.map((d, i) => (
            <ListItem
              key={`${d.deviceId}-${d.channel}`}
              title={d.name}
              subtitle={`${d.online ? 'Đang trực tuyến' : 'Ngoại tuyến'}${d.encrypted ? ' · đã mã hoá hình' : ''}${d.model ? ` · ${d.model}` : ''}`}
              left={<Check on={pick.has(i)} />}
              onPress={() => {
                const n = new Set(pick);
                if (n.has(i)) n.delete(i);
                else if (n.size < left) n.add(i);
                setPick(n);
              }}
            />
          ))}
          {anyEncrypted ? (
            <TextField
              label="Mã xác minh (6 chữ trên nhãn camera)"
              value={code}
              onChangeText={setCode}
              autoCapitalize="characters"
              secureTextEntry
            />
          ) : null}
        </Card>
      )}
    </Screen>
  );
}
