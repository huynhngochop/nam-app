import React, { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Dialog, Screen, T } from '@nam/ui';
import { useKhach, useMode } from '../../src/khach/store';
import { errText, parseLink, refreshShop } from '../../src/khach/api';

/** Mở link tiệm gửi (hendep://k/link?s=…&t=…&ref=…): lưu tiệm, link riêng, mã giới thiệu rồi mở trang tiệm. */
export default function KLink() {
  const params = useLocalSearchParams<{ s?: string; t?: string; ref?: string }>();
  const { mode, ready } = useMode();
  const [err, setErr] = useState('');
  const [ask, setAsk] = useState(false);
  const p = parseLink(
    `?${new URLSearchParams({ s: params.s ?? '', t: params.t ?? '', ref: params.ref ?? '' }).toString()}`,
  );

  useEffect(() => {
    if (!ready || !p) return;
    const st = useKhach.getState();
    const had = st.shops.find((x) => x.slug === p.slug);
    st.addShop(p.slug, {
      ...(p.token ? { token: p.token } : {}),
      ...(p.ref && !had?.referredBy ? { referredBy: p.ref } : {}),
    });
    if (mode === 'tiem') {
      setAsk(true);
      return;
    }
    if (!mode) st.setMode('khach');
    refreshShop(p.slug)
      .then(() => router.replace({ pathname: '/k/shop', params: { s: p.slug } } as never))
      .catch((e) => setErr(errText(e)));
    // Chỉ chạy một lần khi sẵn sàng.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  return (
    <Screen>
      <T v="title" style={{ paddingTop: 24 }}>
        {p ? 'Đang mở tiệm…' : 'Link chưa đúng'}
      </T>
      {err || !p ? (
        <>
          <T muted>{err || 'Nhờ tiệm gửi lại link nhé.'}</T>
          <Button title="Về trang chính" onPress={() => router.replace('/' as never)} />
        </>
      ) : null}
      <Dialog
        visible={ask}
        title="Mở bằng giao diện khách?"
        body="Máy này đang ở giao diện tiệm. Đã lưu tiệm vào phần khách, bạn có muốn chuyển sang không?"
        confirm="Chuyển sang khách"
        cancel="Ở lại tiệm"
        onConfirm={() => {
          setAsk(false);
          useKhach.getState().setMode('khach');
          router.replace({ pathname: '/k/shop', params: { s: p!.slug } } as never);
        }}
        onCancel={() => {
          setAsk(false);
          router.replace('/' as never);
        }}
      />
    </Screen>
  );
}
