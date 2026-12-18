import React from 'react';
import { Image, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppBar, EmptyState, Screen, T, useLayout, useTheme } from '@nam/ui';
import { useHair } from '../src/store';
import { styleById } from '../src/data/styles';
import { colorById } from '../src/data/colors';
import { BottomAd } from '../src/adSlots';
import { goBack } from '../src/nav';

/** So sánh 2 đến 4 ảnh đã lưu cạnh nhau. */
export default function Compare() {
  const { ids } = useLocalSearchParams<{ ids?: string }>();
  const { c } = useTheme();
  const layout = useLayout();
  const all = useHair((s) => s.looks);
  const want = (ids ?? '').split(',').filter(Boolean);
  const looks = all.filter((l) => want.includes(l.id)).slice(0, 4);
  const cols = looks.length <= 2 ? looks.length || 1 : 2;
  const w = (Math.min(layout.width, 900) - 32 - (cols - 1) * 8) / cols;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen scroll>
        <AppBar onBack={goBack} title="So sánh" />
        {looks.length < 2 ? (
          <EmptyState
            icon="columns"
            title="Chọn ít nhất 2 ảnh"
            body="Vào Đã lưu, giữ một ảnh để chọn rồi bấm So sánh."
            action="Mở Đã lưu"
            onAction={() => router.replace('/(tabs)/saved')}
          />
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {looks.map((l) => (
              <View key={l.id} style={{ width: w, gap: 4 }}>
                <Image source={{ uri: l.uri }} style={{ width: w, height: w * 1.25, borderRadius: 14 }} />
                <T v="caption" numberOfLines={1}>
                  {styleById(l.styleId)?.name ?? 'Kiểu hiện tại'}
                </T>
                <T v="micro" muted numberOfLines={1}>
                  {colorById(l.colorId)?.name ?? 'Màu gốc'}
                </T>
              </View>
            ))}
          </View>
        )}
      </Screen>
      <BottomAd />
    </View>
  );
}
