import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppBar, Card, ListItem, Screen, T, useTheme } from '@nam/ui';
import { BottomAd } from '../src/ui/adSlots';
import { t } from '../src/i18n';

/** Phần mềm và phông chữ mã nguồn mở app dùng, kèm giấy phép. */
const ITEMS: { name: string; license: string }[] = [
  { name: 'Be Vietnam Pro (phông chữ)', license: 'SIL Open Font License 1.1' },
  { name: 'Feather Icons', license: 'MIT' },
  { name: 'React Native, Expo', license: 'MIT' },
  { name: 'AndroidX Media3 (xem trước và xuất video)', license: 'Apache 2.0' },
  { name: 'Zustand', license: 'MIT' },
  { name: 'FlashList', license: 'MIT' },
];

export default function Licenses() {
  const { c } = useTheme();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/settings'));
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen scroll>
        <AppBar onBack={back} title={t.licenses.title} />
        <T muted>{t.licenses.intro}</T>
        <Card>
          {ITEMS.map((x, i) => (
            <ListItem key={x.name} title={x.name} subtitle={x.license} divider={i < ITEMS.length - 1} />
          ))}
        </Card>
      </Screen>
      <BottomAd />
    </View>
  );
}
