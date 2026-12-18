import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppBar, Card, Screen, T, useTheme } from '@nam/ui';
import { PRIVACY_SECTIONS, PRIVACY_TITLE, PRIVACY_UPDATED } from '../src/legal/privacy';

/** Chính sách quyền riêng tư, đọc được cả khi không có mạng. Bản đăng web: legal/privacy-policy.md (cùng nguồn). */
export default function Privacy() {
  const { c } = useTheme();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/settings'));
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen scroll>
        <AppBar onBack={back} title={PRIVACY_TITLE} />
        <T v="caption" muted>
          Cập nhật {PRIVACY_UPDATED}
        </T>
        {PRIVACY_SECTIONS.map((s) => (
          <Card key={s.title}>
            <View style={{ gap: 8 }}>
              <T v="headline">{s.title}</T>
              {s.body.map((p) => (
                <T key={p} selectable>
                  {p}
                </T>
              ))}
            </View>
          </Card>
        ))}
      </Screen>
    </View>
  );
}
