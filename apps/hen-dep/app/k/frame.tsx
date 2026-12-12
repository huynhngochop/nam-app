import React, { useRef, useState } from 'react';
import { Image, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';
import QRCode from 'react-native-qrcode-svg';
import { AppBar, Button, Screen, T, useTheme, useToast } from '@nam/ui';
import { useKhach } from '../../src/khach/store';
import { inviteUrl } from '../../src/khach/view';

/**
 * Khung ảnh để khoe lên Zalo / Facebook: ảnh "sau" mới nhất trong sổ làm đẹp, tên tiệm, mã giới thiệu và mã QR
 * đặt lịch. Bạn bè quét mã là được ưu đãi bạn giới thiệu. Ảnh tạo ngay trên máy.
 */
export default function ShareFrame() {
  const { c } = useTheme();
  const toast = useToast();
  const { s } = useLocalSearchParams<{ s: string }>();
  const shop = useKhach((st) => st.shops.find((x) => x.slug === s));
  const photo = useKhach((st) => st.journal.find((j) => j.slug === s && j.after)?.after);
  const ref = useRef<View>(null);
  const [busy, setBusy] = useState(false);
  if (!shop) return null;
  const code = shop.me?.ref ?? shop.ref;
  const url = inviteUrl(shop.slug, code);
  const pct = shop.page?.extras.referralPct;

  const share = async () => {
    setBusy(true);
    try {
      const uri = await captureRef(ref, { format: 'jpg', quality: 0.85 });
      await Clipboard.setStringAsync(url);
      toast('Đã chép link đặt lịch, dán kèm khi đăng nhé.');
      await Sharing.shareAsync(uri, { mimeType: 'image/jpeg', dialogTitle: 'Chia sẻ khung ảnh' });
    } catch {
      toast('Chưa tạo được ảnh. Thử lại nhé.', { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll footer={<Button title="Chia sẻ" icon="share-2" full loading={busy} onPress={share} />}>
      <AppBar onBack={() => router.back()} title="Khung ảnh" />
      <View ref={ref} collapsable={false} style={{ backgroundColor: c.a, borderRadius: 20, padding: 16, gap: 12 }}>
        {photo ? (
          <Image source={{ uri: photo }} style={{ width: '100%', aspectRatio: 4 / 5, borderRadius: 14 }} />
        ) : (
          <View
            style={{
              width: '100%',
              aspectRatio: 4 / 3,
              borderRadius: 14,
              backgroundColor: c.at,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <T v="display" color={c.a}>
              ✨
            </T>
          </View>
        )}
        <T v="title" color={c.onAccent}>{`Vừa làm đẹp ở ${shop.name}`}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ backgroundColor: '#ffffff', padding: 6, borderRadius: 8 }}>
            <QRCode value={url} size={84} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <T v="headline" color={c.onAccent}>
              {pct ? `Quét để đặt, giảm ${pct}% lần đầu` : 'Quét để đặt lịch'}
            </T>
            {code ? <T v="caption" color={c.onAccent}>{`Mã giới thiệu: ${code}`}</T> : null}
            <T v="micro" color={c.onAccent}>
              Hẹn Đẹp
            </T>
          </View>
        </View>
      </View>
      {!photo ? (
        <T v="caption" muted>
          Thêm ảnh &quot;sau&quot; trong Sổ làm đẹp để khung có ảnh của bạn.
        </T>
      ) : null}
    </Screen>
  );
}
