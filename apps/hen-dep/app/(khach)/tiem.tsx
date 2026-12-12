import React, { useState } from 'react';
import { router } from 'expo-router';
import { Button, Card, ListItem, Screen, SectionHeader, T, TextField, Thumb, useTheme, useToast } from '@nam/ui';
import { useKhach } from '../../src/khach/store';
import { errText, parseLink, refreshShop } from '../../src/khach/api';

/** Tab Tiệm: tiệm quen của khách. Thêm bằng link tiệm gửi (có link riêng thì xem được lịch, tem) hoặc mã tiệm. */
export default function KhachShops() {
  const { c } = useTheme();
  const toast = useToast();
  const shops = useKhach((s) => s.shops);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const add = async () => {
    const p = parseLink(text);
    if (!p) return toast('Dán link tiệm gửi hoặc nhập mã tiệm (ví dụ: toc-xinh).', { tone: 'error' });
    setBusy(true);
    try {
      const st = useKhach.getState();
      const had = st.shops.find((x) => x.slug === p.slug);
      st.addShop(p.slug, {
        ...(p.token ? { token: p.token } : {}),
        ...(p.ref && !had?.referredBy ? { referredBy: p.ref } : {}),
      });
      const { page } = await refreshShop(p.slug);
      setText('');
      toast(`Đã thêm ${page.shop.name}`, { tone: 'success' });
    } catch (e) {
      if (!useKhach.getState().shops.find((x) => x.slug === p.slug)?.page) useKhach.getState().removeShop(p.slug);
      toast(errText(e), { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll>
      <T v="display" accessibilityRole="header" style={{ paddingTop: 8 }}>
        Tiệm của tôi
      </T>
      <Card>
        <TextField
          label="Link tiệm gửi hoặc mã tiệm"
          value={text}
          onChangeText={setText}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="https://…?s=toc-xinh hoặc toc-xinh"
          onSubmitEditing={add}
        />
        <Button title="Thêm tiệm" icon="plus" loading={busy} onPress={add} />
        <T v="caption" muted>
          Link riêng tiệm gửi qua tin nhắn giúp bạn xem lịch của mình, tem đã tích và tự đổi giờ.
        </T>
      </Card>
      {shops.length ? <SectionHeader title="Đã thêm" /> : null}
      {shops.length ? (
        <Card>
          {shops.map((s, i) => (
            <ListItem
              key={s.slug}
              left={<Thumb icon={s.favStaff.length ? 'star' : 'map-pin'} color={c.a} bg={c.at} />}
              title={s.name}
              subtitle={[
                s.page?.shop.address,
                s.me ? `${s.me.visits} lần` : s.token ? null : 'Chưa có link riêng',
                s.page?.extras.reviews.count ? `★ ${s.page.extras.reviews.avg}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              chevron
              divider={i < shops.length - 1}
              onPress={() => router.push({ pathname: '/k/shop', params: { s: s.slug } } as never)}
            />
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
