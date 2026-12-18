import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { showPrivacyOptions, usePrivacyOptionsRequired } from '@nam/ads';
import { AppBar, Card, ListItem, Screen, Segmented, T, useTheme, type ThemePref } from '@nam/ui';
import type { ExportHeight } from '../src/editor/model';
import { useSettings } from '../src/store/projects';
import { BottomAd } from '../src/ui/adSlots';
import { t } from '../src/i18n';
import appJson from '../app.json';

/** Cài đặt: giao diện, chất lượng xuất mặc định, quyền riêng tư, giấy phép. Banner cố định ở đáy (màn không có thanh menu dưới). */
export default function Settings() {
  const { c } = useTheme();
  const theme = useSettings((s) => s.theme);
  const setTheme = useSettings((s) => s.setTheme);
  const exportHeight = useSettings((s) => s.exportHeight);
  const setExportHeight = useSettings((s) => s.setExportHeight);
  const privacyOptions = usePrivacyOptionsRequired();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen scroll>
        <AppBar onBack={back} title={t.settings.title} />
        <Card>
          <T v="headline">{t.settings.theme}</T>
          <Segmented<ThemePref>
            options={[
              { key: 'system', label: t.settings.themeSystem },
              { key: 'light', label: t.settings.themeLight },
              { key: 'dark', label: t.settings.themeDark },
            ]}
            value={theme}
            onChange={setTheme}
          />
        </Card>
        <Card>
          <T v="headline">{t.settings.exportDefault}</T>
          <Segmented<'720' | '1080'>
            options={[
              { key: '720', label: '720p' },
              { key: '1080', label: '1080p' },
            ]}
            value={String(exportHeight) as '720' | '1080'}
            onChange={(k) => setExportHeight(Number(k) as ExportHeight)}
          />
        </Card>
        <Card>
          {privacyOptions ? (
            <ListItem title={t.settings.privacyOptions} chevron onPress={() => void showPrivacyOptions()} />
          ) : null}
          <ListItem title={t.settings.privacy} chevron onPress={() => router.push('/privacy')} />
          <ListItem title={t.settings.licenses} chevron onPress={() => router.push('/licenses')} />
          <ListItem title={t.settings.version} divider={false} right={<T muted>{appJson.expo.version}</T>} />
        </Card>
        <T v="caption" muted>
          {t.settings.storage}
        </T>
      </Screen>
      <BottomAd />
    </View>
  );
}
