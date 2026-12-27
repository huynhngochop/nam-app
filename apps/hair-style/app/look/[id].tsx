import React, { useState } from 'react';
import { Image, Pressable, Share, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { AppBar, Badge, Button, Card, Dialog, EmptyState, Row, Screen, T, useTheme } from '@nam/ui';
import { useHair } from '../../src/store';
import { salonCard } from '../../src/salon';
import { ActionBar } from '../../src/components/ActionBar';
import { BottomAd } from '../../src/adSlots';
import { goBack } from '../../src/nav';

/** Một ảnh đã lưu và thẻ đưa thợ (tên kiểu, độ dài, mã màu). */
export default function LookDetail() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { c } = useTheme();
  const look = useHair((s) => s.looks.find((l) => l.id === id));
  const removeLooks = useHair((s) => s.removeLooks);
  const setTry = useHair((s) => s.setTry);
  const portrait = useHair((s) => s.portrait);
  const [ask, setAsk] = useState(false);
  const [holding, setHolding] = useState(false);

  if (!look) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <Screen>
          <AppBar onBack={goBack} title="Ảnh đã lưu" />
          <EmptyState
            icon="image"
            title="Không tìm thấy ảnh"
            body="Ảnh này có thể đã bị xoá."
            action="Mở Đã lưu"
            onAction={() => router.replace('/(tabs)/saved')}
          />
        </Screen>
        <BottomAd />
      </View>
    );
  }
  const card = salonCard(look);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen scroll>
        <AppBar onBack={goBack} title="Ảnh đã lưu" />
        <Pressable
          disabled={!look.before}
          onPressIn={() => setHolding(true)}
          onPressOut={() => setHolding(false)}
          accessibilityLabel={look.before ? 'Giữ để xem ảnh gốc' : 'Ảnh đã lưu'}
        >
          <Image
            source={{ uri: holding && look.before ? look.before : look.uri }}
            style={{ width: '100%', aspectRatio: look.ratio ?? (look.before ? 1 : 0.8), borderRadius: 20 }}
            resizeMode="contain"
          />
          {look.before ? (
            <View style={{ position: 'absolute', top: 10, left: 10 }}>
              <Badge label={holding ? 'Ảnh gốc' : 'Giữ để so với ảnh gốc'} />
            </View>
          ) : null}
        </Pressable>
        <Card variant="tint">
          <Row between>
            <T v="headline">Thẻ đưa thợ</T>
            {look.ai ? <Badge label="Ảnh như thật (AI)" tone="accent" /> : null}
          </Row>
          {card.map((x) => (
            <T key={x} v="body">
              {x}
            </T>
          ))}
          <T v="caption" muted>
            Mã màu là gợi ý gần đúng, thợ sẽ xem tóc thật để pha thuốc.
          </T>
        </Card>
        <Button
          title="Chia sẻ thẻ cho thợ"
          icon="message-circle"
          variant="secondary"
          full
          onPress={() => void Share.share({ message: ['Tóc mình muốn làm:', ...card].join('\n') })}
        />
        {portrait ? (
          <Button
            title="Thử lại trên ảnh"
            icon="edit-2"
            variant="text"
            full
            onPress={() => {
              setTry({ styleId: look.styleId, colorId: look.colorId, strength: look.strength });
              router.push('/studio');
            }}
          />
        ) : null}
        <Button
          title="Xoá ảnh"
          icon="trash-2"
          variant="text"
          textColor={c.negative}
          full
          onPress={() => setAsk(true)}
        />
      </Screen>
      <ActionBar>
        <Button
          title="Chia sẻ ảnh"
          icon="share-2"
          full
          onPress={() =>
            void Sharing.isAvailableAsync().then(async (ok: boolean) => {
              if (ok) await Sharing.shareAsync(look.uri, { mimeType: 'image/jpeg' });
            })
          }
        />
      </ActionBar>
      <BottomAd />
      <Dialog
        visible={ask}
        title="Xoá ảnh này?"
        body="Ảnh sẽ bị xoá khỏi máy, không lấy lại được."
        confirm="Xoá"
        cancel="Giữ lại"
        destructive
        onConfirm={() => {
          removeLooks([look.id]);
          setAsk(false);
          goBack('/(tabs)/saved');
        }}
        onCancel={() => setAsk(false)}
      />
    </View>
  );
}
