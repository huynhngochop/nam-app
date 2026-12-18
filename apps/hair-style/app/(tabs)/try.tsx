import React from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { Banner, Card, Icon, Row, Screen, T, useTheme } from '@nam/ui';
import { useHair } from '../../src/store';
import { SHAPE_NAMES } from '../../src/lib/face';
import { openCapture, openLive, pickFromLibrary } from '../../src/pick';
import { visionReady } from '../../src/vision';

function BigAction({
  icon,
  title,
  body,
  onPress,
  primary,
}: {
  icon: 'camera' | 'image' | 'video';
  title: string;
  body: string;
  onPress: () => void;
  primary?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Card variant={primary ? 'accent' : 'default'} onPress={onPress} accessibilityLabel={title}>
      <Row gap={14}>
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: 26,
            backgroundColor: primary ? 'rgba(255,255,255,0.18)' : c.at,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={icon} size={24} color={primary ? c.onAccent : c.a} />
        </View>
        <View style={{ flex: 1 }}>
          <T v="title">{title}</T>
          <T v="caption" muted={!primary}>
            {body}
          </T>
        </View>
        <Icon name="chevron-right" size={20} color={primary ? c.onAccent : c.inkMuted} />
      </Row>
    </Card>
  );
}

/** Tab đầu: 3 cách bắt đầu, ảnh đang dùng và các kiểu đã lưu gần đây. */
export default function TryTab() {
  const { c } = useTheme();
  const portrait = useHair((s) => s.portrait);
  const face = useHair((s) => s.face);
  const looks = useHair((s) => s.looks);
  return (
    <Screen scroll>
      <View style={{ paddingTop: 16, gap: 4 }}>
        <T v="display" accessibilityRole="header">
          Thử tóc
        </T>
        <T v="body" muted>
          Ảnh xử lý ngay trên máy, không cần mạng.
        </T>
      </View>
      {!visionReady ? (
        <Banner tone="warning" icon="alert-triangle" text="Bản này chưa có bộ xử lý ảnh. Cài bản APK để thử tóc." />
      ) : null}
      <BigAction primary icon="camera" title="Chụp ảnh" body="Có khung canh mặt, nhắc ánh sáng" onPress={openCapture} />
      <BigAction
        icon="image"
        title="Chọn ảnh từ máy"
        body="Ảnh chân dung nhìn thẳng"
        onPress={() => void pickFromLibrary()}
      />
      <BigAction icon="video" title="Thử trực tiếp" body="Đổi màu tóc ngay trên camera" onPress={openLive} />
      {portrait ? (
        <Card onPress={() => router.push('/studio')} accessibilityLabel="Tiếp tục thử với ảnh gần nhất">
          <Row gap={12}>
            <Image source={{ uri: portrait.photo }} style={{ width: 64, height: 64, borderRadius: 12 }} />
            <View style={{ flex: 1 }}>
              <T v="headline">Tiếp tục với ảnh gần nhất</T>
              <T v="caption" muted>
                {face ? `Mặt ${SHAPE_NAMES[face.shape].toLowerCase()}` : 'Chưa rõ dáng mặt'}
              </T>
            </View>
            <Icon name="chevron-right" size={20} color={c.inkMuted} />
          </Row>
        </Card>
      ) : null}
      {looks.length ? (
        <View style={{ gap: 8 }}>
          <Row between>
            <T v="headline">Đã lưu gần đây</T>
            <Pressable onPress={() => router.push('/(tabs)/saved')} accessibilityRole="link">
              <T v="caption" accent weight="semibold">
                Xem tất cả
              </T>
            </Pressable>
          </Row>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {looks.slice(0, 10).map((l) => (
              <Pressable
                key={l.id}
                onPress={() => router.push({ pathname: '/look/[id]', params: { id: l.id } })}
                accessibilityLabel="Mở ảnh đã lưu"
              >
                <Image source={{ uri: l.uri }} style={{ width: 96, height: 120, borderRadius: 12 }} />
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
      <T v="caption" muted>
        Mẹo: chụp nơi đủ sáng, vén tóc khỏi trán, nhìn thẳng vào máy để app đo dáng mặt chính xác hơn.
      </T>
    </Screen>
  );
}
