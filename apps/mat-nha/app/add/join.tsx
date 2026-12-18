import React, { useState } from 'react';
import { router } from 'expo-router';
import { AppBar, Banner, Button, Card, Screen, T, TextField, useToast } from '@nam/ui';
import { CloudOffError, hasCloud } from '@nam/core';
import { goBack } from '../../src/hooks';
import { useMN } from '../../src/store';
import { joinShare } from '../../src/sync';

/** Nhập mã chia sẻ người nhà gửi: thêm địa điểm của họ (camera, mật khẩu đã giải mã trên máy). */
export default function Join() {
  const toast = useToast();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const join = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await joinShare(code);
      useMN.getState().setSite(r.siteId);
      toast(`Đã thêm ${r.cameras} camera`, { tone: 'success' });
      router.replace('/(tabs)/live');
    } catch (e) {
      setErr(e instanceof CloudOffError ? 'Bản này chưa nối máy chủ chia sẻ.' : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen
      scroll
      footer={<Button title="Thêm" full loading={busy} disabled={code.replace(/\W/g, '').length < 10} onPress={join} />}
    >
      <AppBar onBack={() => goBack('/add')} title="Mã chia sẻ" />
      {!hasCloud() ? <Banner text="Chia sẻ gia đình cần kết nối máy chủ, bản này chưa bật." /> : null}
      {err ? <Banner tone="negative" text={err} /> : null}
      <Card>
        <TextField
          label="Mã 10 ký tự"
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="ABCD-EFGH-JK"
        />
        <T v="caption" muted>
          Người nhà tạo mã trong Cài đặt › Chia sẻ gia đình. Mã dùng để giải mã danh sách camera ngay trên máy bạn; máy
          chủ không đọc được.
        </T>
      </Card>
    </Screen>
  );
}
