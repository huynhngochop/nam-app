import React, { useState } from 'react';
import { router } from 'expo-router';
import {
  AppBar,
  Badge,
  Banner,
  Button,
  Card,
  Dialog,
  ListItem,
  Row,
  Screen,
  SectionHeader,
  T,
  TextField,
  useToast,
} from '@nam/ui';
import { CloudOffError, hasCloud } from '@nam/core';
import { goBack } from '../src/hooks';
import { siteLimit, useMN } from '../src/store';
import { setCloudSecret, setCredential } from '../src/secure';
import { shareSite, stopSharing } from '../src/sync';
import type { Site } from '../src/types';

/** Địa điểm (nhà, cửa hàng, kho) và chia sẻ cho gia đình. */
/**
 * Xoá địa điểm: gỡ gói chia sẻ trên máy chủ nếu mình là chủ (gói chứa mật khẩu camera đã mã hoá),
 * xoá mật khẩu camera và mã chia sẻ trong SecureStore. Địa điểm người khác chia sẻ thì chỉ xoá trên máy này.
 */
async function removeSiteFully(site: Site) {
  const st = useMN.getState();
  if (st.sites.length <= 1) return;
  if (site.shared && !site.ownerName) await stopSharing(site).catch(() => undefined);
  await setCloudSecret(`share_${site.id}`, null);
  const cams = st.cameras.filter((c) => c.siteId === site.id);
  useMN.getState().removeSite(site.id);
  for (const c of cams) await setCredential(c.id, null);
}

export default function Sites() {
  const toast = useToast();
  const sites = useMN((s) => s.sites);
  const cams = useMN((s) => s.cameras);
  const pro = useMN((s) => s.pro);
  const [name, setName] = useState('');
  const [code, setCode] = useState<{ site: Site; code: string } | null>(null);
  const [rename, setRename] = useState<Site | null>(null);
  const [del, setDel] = useState<Site | null>(null);
  const canAdd = sites.length < siteLimit(pro);

  const share = async (s: Site) => {
    try {
      const c = await shareSite(s, 'Chủ nhà');
      setCode({ site: s, code: c });
    } catch (e) {
      toast(e instanceof CloudOffError ? 'Bản này chưa nối máy chủ chia sẻ' : (e as Error).message, { tone: 'error' });
    }
  };

  return (
    <Screen scroll>
      <AppBar onBack={() => goBack('/(tabs)/settings')} title="Địa điểm và chia sẻ" />
      {!hasCloud() ? <Banner text="Chia sẻ gia đình cần kết nối máy chủ, bản này chưa bật." /> : null}
      {sites.map((s) => {
        const n = cams.filter((c) => c.siteId === s.id).length;
        return (
          <Card key={s.id}>
            <Row between>
              <T v="headline">{s.name}</T>
              {s.ownerName ? (
                <Badge label={`Của ${s.ownerName}`} />
              ) : s.shared ? (
                <Badge label="Đang chia sẻ" tone="accent" />
              ) : null}
            </Row>
            <T v="caption" muted>
              {n} camera
            </T>
            <Row wrap>
              <Button title="Đổi tên" size="sm" variant="secondary" onPress={() => setRename(s)} />
              {!s.ownerName ? (
                <Button
                  title={s.shared ? 'Xem mã chia sẻ' : 'Chia sẻ cho gia đình'}
                  size="sm"
                  variant="secondary"
                  icon="users"
                  onPress={() => share(s)}
                />
              ) : null}
              {s.shared && !s.ownerName ? (
                <Button
                  title="Dừng chia sẻ"
                  size="sm"
                  variant="text"
                  onPress={() => void stopSharing(s).then(() => toast('Đã dừng chia sẻ'))}
                />
              ) : null}
              {sites.length > 1 ? <Button title="Xoá" size="sm" variant="text" onPress={() => setDel(s)} /> : null}
            </Row>
          </Card>
        );
      })}
      <SectionHeader title="Thêm địa điểm" />
      {canAdd ? (
        <Card>
          <TextField label="Tên" value={name} onChangeText={setName} placeholder="Cửa hàng, nhà bố mẹ, kho…" />
          <Button
            title="Thêm"
            disabled={!name.trim()}
            onPress={() => {
              const id = useMN.getState().addSite(name);
              useMN.getState().setSite(id);
              setName('');
            }}
          />
        </Card>
      ) : (
        <Card onPress={() => router.push('/pro')}>
          <T v="headline">Nhiều địa điểm cần gói Pro</T>
          <T v="caption" muted>
            Theo dõi nhà, cửa hàng, kho trong một app.
          </T>
        </Card>
      )}
      <ListItem title="Nhập mã chia sẻ của người nhà" chevron onPress={() => router.push('/add/join')} />

      <Dialog
        visible={!!code}
        title="Mã chia sẻ"
        body={
          code
            ? `${code.code.replace(/(.{4})(.{4})(.{2})/, '$1-$2-$3')}\n\nGửi mã này cho người nhà. Họ vào Thêm camera › Mã chia sẻ. Ai có mã đều xem được camera của "${code.site.name}", hãy chỉ gửi cho người tin cậy.`
            : ''
        }
        confirm="Xong"
        onConfirm={() => setCode(null)}
      />
      <Dialog
        visible={!!rename}
        title="Đổi tên địa điểm"
        confirm="Lưu"
        cancel="Huỷ"
        onCancel={() => setRename(null)}
        onConfirm={() => {
          if (rename) useMN.getState().renameSite(rename.id, name || rename.name);
          setRename(null);
          setName('');
        }}
      >
        <TextField value={name} onChangeText={setName} placeholder={rename?.name} />
      </Dialog>
      <Dialog
        visible={!!del}
        title="Xoá địa điểm?"
        body="Xoá địa điểm cùng mọi camera trong đó khỏi máy này."
        confirm="Xoá"
        cancel="Huỷ"
        destructive
        onCancel={() => setDel(null)}
        onConfirm={() => {
          if (del) void removeSiteFully(del);
          setDel(null);
        }}
      />
    </Screen>
  );
}
