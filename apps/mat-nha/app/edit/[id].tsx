import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  AppBar,
  Button,
  Card,
  Chip,
  Chips,
  Dialog,
  EmptyState,
  Row,
  Screen,
  T,
  TextField,
  Toggle,
  useToast,
} from '@nam/ui';
import { brandOf } from '../../src/brands';
import { forgetStreamUrl } from '../../src/connectors';
import { useEvents } from '../../src/events';
import { goBack } from '../../src/hooks';
import { stripCredentials } from '../../src/lib/net';
import { getCredential, setCredential } from '../../src/secure';
import { groupsOf, useMN } from '../../src/store';

const GROUPS = ['Trong nhà', 'Sân & cổng', 'Cửa hàng', 'Kho'];

/** Cài đặt một camera: tên, nhóm, tài khoản, đường dẫn, TCP, tắt báo, ghim widget, thứ tự, xoá. */
export default function EditCamera() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const cam = useMN((s) => s.cameras.find((c) => c.id === id));
  const all = useMN((s) => s.cameras);
  const update = useMN((s) => s.updateCamera);
  const [name, setName] = useState(cam?.name ?? '');
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [main, setMain] = useState(cam?.streams.main ?? '');
  const [sub, setSub] = useState(cam?.streams.sub ?? '');
  const [del, setDel] = useState(false);

  useEffect(() => {
    if (!cam) return;
    getCredential(cam.id).then((c) => {
      setUser(c?.user ?? '');
      setPass(c?.pass ?? '');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cam?.id]);

  if (!cam) {
    return (
      <Screen>
        <AppBar onBack={() => goBack()} title="Camera" />
        <EmptyState icon="video-off" title="Không tìm thấy camera" action="Về lưới camera" onAction={() => goBack()} />
      </Screen>
    );
  }

  const local = cam.connector === 'onvif' || cam.connector === 'rtsp';
  const groups = [...new Set([...GROUPS, ...groupsOf(all).map((g) => g.name)])];

  const save = async () => {
    update(cam.id, {
      name: name.trim() || cam.name,
      ...(local
        ? {
            streams: {
              main: stripCredentials(main.trim()) || undefined,
              sub: stripCredentials(sub.trim()) || undefined,
            },
          }
        : {}),
    });
    if (local || cam.connector === 'ezviz') await setCredential(cam.id, { user, pass });
    forgetStreamUrl(cam.id);
    toast('Đã lưu', { tone: 'success' });
    goBack();
  };

  return (
    <Screen scroll footer={<Button title="Lưu" full onPress={save} />}>
      <AppBar onBack={() => goBack()} title="Cài đặt camera" />
      <Card>
        <TextField label="Tên" value={name} onChangeText={setName} />
        <T v="caption" muted>
          {brandOf(cam.brand).name} · {cam.model ?? ''} {cam.host ? `· ${cam.host}` : ''}
        </T>
        <T v="caption" muted weight="semibold">
          Nhóm
        </T>
        <Chips>
          {groups.map((g) => (
            <Chip
              key={g}
              label={g}
              selected={cam.group === g}
              onPress={() => update(cam.id, { group: cam.group === g ? undefined : g })}
            />
          ))}
        </Chips>
      </Card>
      {local || cam.connector === 'ezviz' ? (
        <Card>
          {local ? (
            <TextField
              label="Tên đăng nhập"
              value={user}
              onChangeText={setUser}
              autoCapitalize="none"
              autoCorrect={false}
            />
          ) : null}
          <TextField
            label={
              cam.connector === 'ezviz'
                ? 'Mã xác minh (nếu camera mã hoá hình)'
                : (brandOf(cam.brand).passwordLabel ?? 'Mật khẩu')
            }
            value={pass}
            onChangeText={setPass}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
          {local ? (
            <>
              <TextField
                label="Luồng chính (HD)"
                value={main}
                onChangeText={setMain}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TextField
                label="Luồng phụ (cho lưới)"
                value={sub}
                onChangeText={setSub}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="Để trống: dùng luồng chính"
              />
            </>
          ) : null}
        </Card>
      ) : null}
      <Card>
        <Row between>
          <View style={{ flex: 1 }}>
            <T v="headline">Ép dùng TCP</T>
            <T v="caption" muted>
              Bật nếu hình vỡ hoặc không lên khi xem qua 4G
            </T>
          </View>
          <Toggle value={!!cam.tcp} onChange={(v) => update(cam.id, { tcp: v || undefined })} label="Ép dùng TCP" />
        </Row>
        <Row between>
          <T v="headline" style={{ flex: 1 }}>
            Tắt thông báo của camera này
          </T>
          <Toggle
            value={!!cam.muteAlerts}
            onChange={(v) => update(cam.id, { muteAlerts: v || undefined })}
            label="Tắt thông báo"
          />
        </Row>
        <Row between>
          <View style={{ flex: 1 }}>
            <T v="headline">Ghim lên widget</T>
            <T v="caption" muted>
              Widget màn hình chính hiện tối đa 4 camera ghim
            </T>
          </View>
          <Toggle
            value={!!cam.pinned}
            onChange={(v) => update(cam.id, { pinned: v || undefined })}
            label="Ghim lên widget"
          />
        </Row>
        <Row>
          <Button
            title="Lên trước"
            icon="arrow-up"
            size="sm"
            variant="secondary"
            onPress={() => useMN.getState().moveCamera(cam.id, -1)}
          />
          <Button
            title="Xuống sau"
            icon="arrow-down"
            size="sm"
            variant="secondary"
            onPress={() => useMN.getState().moveCamera(cam.id, 1)}
          />
        </Row>
      </Card>
      <Button title="Xoá camera" variant="danger" full onPress={() => setDel(true)} />
      <Dialog
        visible={del}
        title="Xoá camera này?"
        body="Xoá khỏi Mắt Nhà, cùng sự kiện và mật khẩu đã lưu. Camera thật không bị ảnh hưởng."
        confirm="Xoá"
        cancel="Huỷ"
        destructive
        onCancel={() => setDel(false)}
        onConfirm={() => {
          setDel(false);
          useMN.getState().removeCamera(cam.id);
          useEvents.getState().forgetCamera(cam.id);
          void setCredential(cam.id, null);
          router.replace('/(tabs)/live');
        }}
      />
    </Screen>
  );
}
