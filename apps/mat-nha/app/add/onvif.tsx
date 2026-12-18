import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { AppBar, Banner, Button, Card, Check, EmptyState, ListItem, Screen, T, TextField, useToast } from '@nam/ui';
import { uid } from '@nam/core';
import { brandOf } from '../../src/brands';
import { probeOnvif, type CameraDraft } from '../../src/connectors/onvif';
import { goBack } from '../../src/hooks';
import { setCredential } from '../../src/secure';
import { camerasLeft, useMN } from '../../src/store';
import type { BrandId } from '../../src/types';

/** Thêm camera ONVIF đã quét thấy: nhập tài khoản → app hỏi camera các kênh, luồng, PTZ, sự kiện. */
export default function AddOnvif() {
  const p = useLocalSearchParams<{ xaddr?: string; name?: string; brand?: BrandId }>();
  const toast = useToast();
  const brand = brandOf((p.brand as BrandId) || 'generic');
  const left = useMN(camerasLeft);
  const [user, setUser] = useState(brand.defaultUser ?? 'admin');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<CameraDraft[]>([]);
  const [pick, setPick] = useState<Set<number>>(new Set());

  if (!p.xaddr) {
    return (
      <Screen>
        <AppBar onBack={() => goBack('/add')} title="Thêm camera ONVIF" />
        <EmptyState
          icon="search"
          title="Chưa chọn camera"
          body="Quét Wi‑Fi để tìm camera trước."
          action="Quét lại"
          onAction={() => router.replace('/add')}
        />
      </Screen>
    );
  }

  const probe = async () => {
    setBusy(true);
    setErr(null);
    try {
      const list = await probeOnvif(p.xaddr!, { user, pass }, { name: p.name || undefined, brand: p.brand as BrandId });
      setDrafts(list);
      setPick(new Set(list.map((_, i) => i).slice(0, left)));
    } catch (e) {
      const code = (e as { code?: string })?.code;
      setErr(code === 'AUTH' ? 'Sai tên đăng nhập hoặc mật khẩu.' : (e as Error).message || 'Không hỏi được camera.');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const st = useMN.getState();
    const chosen = drafts.filter((_, i) => pick.has(i)).slice(0, left);
    const items = chosen.map((d) => ({ ...d, id: uid(), siteId: st.siteId }));
    for (const it of items) await setCredential(it.id, { user, pass });
    st.addCameras(items);
    toast(`Đã thêm ${items.length} camera`, { tone: 'success' });
    router.replace(items.length === 1 ? `/camera/${items[0].id}` : '/(tabs)/live');
  };

  return (
    <Screen
      scroll
      footer={
        drafts.length ? (
          <Button title={`Thêm ${pick.size} camera`} full disabled={!pick.size} onPress={save} />
        ) : (
          <Button title="Kết nối" full loading={busy} onPress={probe} />
        )
      }
    >
      <AppBar onBack={() => goBack('/add')} title={p.name || brand.name} />
      {err ? <Banner tone="negative" text={err} /> : null}
      {!drafts.length ? (
        <Card>
          <T v="caption" muted>
            {p.xaddr}
          </T>
          <TextField
            label="Tên đăng nhập"
            value={user}
            onChangeText={setUser}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TextField
            label={brand.passwordLabel ?? 'Mật khẩu'}
            value={pass}
            onChangeText={setPass}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
          {brand.hint ? (
            <T v="caption" muted>
              {brand.hint}
            </T>
          ) : null}
        </Card>
      ) : (
        <Card>
          <T v="headline">{drafts.length > 1 ? `Đầu ghi có ${drafts.length} kênh` : 'Đã kết nối'}</T>
          {drafts.map((d, i) => (
            <ListItem
              key={i}
              title={d.name}
              subtitle={[
                d.caps.ptz ? 'Xoay được' : null,
                d.caps.events === 'onvif' ? 'Có sự kiện' : null,
                d.streams.sub ? 'Có luồng phụ' : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              left={<Check on={pick.has(i)} />}
              onPress={() => {
                const n = new Set(pick);
                if (n.has(i)) n.delete(i);
                else if (n.size < left) n.add(i);
                setPick(n);
              }}
            />
          ))}
          {drafts.length > left ? (
            <T v="caption" muted>
              Bản miễn phí còn thêm được {left} camera.
            </T>
          ) : null}
        </Card>
      )}
    </Screen>
  );
}
