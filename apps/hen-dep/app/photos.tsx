import React, { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import {
  AppBar,
  Avatar,
  Button,
  Card,
  Dialog,
  Icon,
  Row,
  Screen,
  SectionHeader,
  T,
  TextField,
  useTheme,
  useToast,
} from '@nam/ui';
import { useHen } from '../src/store';
import { cloudOn } from '../src/cloudSync';
import { deleteShopPhoto, pickPhoto, uploadShopPhoto } from '../src/photos';

const MAX = 12;

/** Ảnh tiệm và giới thiệu thợ: khách xem trong app trước khi đặt. Ảnh nén còn dưới 300 KB. */
export default function Photos() {
  const { c } = useTheme();
  const toast = useToast();
  const shop = useHen((s) => s.shop);
  const staff = useHen((s) => s.staff);
  const groupId = useHen((s) => s.cloud?.groupId);
  const [busy, setBusy] = useState<string | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const photos = shop.photos ?? [];
  const online = cloudOn() && !!groupId;

  const upload = async (key: string, width: number) => {
    if (!online || !groupId) {
      toast('Bật đồng bộ trước để tải ảnh lên.', { tone: 'error' });
      return null;
    }
    const uri = await pickPhoto('library', width, 0.7);
    if (!uri) return null;
    setBusy(key);
    try {
      return await uploadShopPhoto(groupId, uri);
    } catch {
      toast('Chưa tải được ảnh. Kiểm tra mạng rồi thử lại.', { tone: 'error' });
      return null;
    } finally {
      setBusy(null);
    }
  };

  const addShopPhoto = async () => {
    const url = await upload('shop', 1080);
    if (url) useHen.getState().setShop({ photos: [...(useHen.getState().shop.photos ?? []), url].slice(0, MAX) });
  };

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <AppBar title="Ảnh tiệm và thợ" onBack={() => router.back()} />
      {!online ? (
        <Card variant="tint">
          <T v="caption">Bật đồng bộ (Tiệm → Đồng bộ nhiều máy) để tải ảnh lên cho khách xem.</T>
        </Card>
      ) : null}

      <SectionHeader title={`Ảnh tiệm (${photos.length}/${MAX})`} />
      <Row gap={8} wrap>
        {photos.map((u) => (
          <Pressable key={u} onLongPress={() => setDel(u)} accessibilityLabel="Ảnh tiệm, giữ để xóa">
            <Image
              source={{ uri: u }}
              style={{ width: 104, height: 104, borderRadius: 10, backgroundColor: c.surface2 }}
            />
          </Pressable>
        ))}
        {photos.length < MAX ? (
          <Pressable
            onPress={addShopPhoto}
            accessibilityLabel="Thêm ảnh tiệm"
            style={{
              width: 104,
              height: 104,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: c.line,
              borderStyle: 'dashed',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {busy === 'shop' ? <T v="caption">Đang tải…</T> : <Icon name="plus" color={c.inkMuted} />}
          </Pressable>
        ) : null}
      </Row>
      <T v="caption" muted>
        Giữ vào ảnh để xóa. Nên có mặt tiền, không gian và vài mẫu đẹp nhất.
      </T>

      <SectionHeader title="Giới thiệu thợ" />
      {staff.map((s) => (
        <Card key={s.id}>
          <Row gap={12}>
            {s.photo ? (
              <Image source={{ uri: s.photo }} style={{ width: 56, height: 56, borderRadius: 28 }} />
            ) : (
              <Avatar name={s.name} size={56} soft />
            )}
            <View style={{ flex: 1 }}>
              <T v="headline">{s.name}</T>
              <Button
                title={s.photo ? 'Đổi ảnh' : 'Thêm ảnh'}
                size="sm"
                variant="text"
                loading={busy === s.id}
                onPress={async () => {
                  const url = await upload(s.id, 480);
                  if (url) {
                    if (s.photo) deleteShopPhoto(s.photo);
                    useHen.getState().upsertStaff({ ...s, photo: url });
                  }
                }}
              />
            </View>
          </Row>
          <TextField
            label="Giới thiệu ngắn (khách thấy)"
            value={s.bio ?? ''}
            maxLength={200}
            multiline
            placeholder="8 năm uốn nhuộm, giỏi tóc Hàn"
            onChangeText={(bio) => useHen.getState().upsertStaff({ ...s, bio })}
          />
        </Card>
      ))}
      <Dialog
        visible={!!del}
        title="Xóa ảnh này?"
        confirm="Xóa"
        cancel="Giữ"
        destructive
        onConfirm={() => {
          const u = del!;
          setDel(null);
          useHen.getState().setShop({ photos: (useHen.getState().shop.photos ?? []).filter((x) => x !== u) });
          deleteShopPhoto(u);
        }}
        onCancel={() => setDel(null)}
      />
    </Screen>
  );
}
