import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppBar, Button, Card, ListItem, Screen, T, useTheme } from '@nam/ui';
import { BottomAd } from '../src/ui/adSlots';
import { t } from '../src/i18n';
import { OFL_TEXT } from '../src/legal/ofl';
import licenses from '../assets/templates/licenses.json';
import { NEW_FONT_LICENSES } from '../src/resources/fonts';

/** Phần mềm mã nguồn mở app dùng (giao diện, bộ máy video). Phông chữ liệt kê riêng từ licenses.json. */
const SOFTWARE: { name: string; license: string }[] = [
  { name: 'React Native, Expo', license: 'MIT' },
  { name: 'AndroidX Media3 (xem trước và xuất video)', license: 'Apache 2.0' },
  { name: 'Google Mobile Ads SDK, react-native-google-mobile-ads', license: 'Apache 2.0' },
  { name: 'Zustand', license: 'MIT' },
  { name: 'FlashList', license: 'MIT' },
  { name: 'Feather Icons', license: 'MIT' },
  { name: 'whisper.cpp, ggml (phụ đề tự động)', license: 'MIT' },
  { name: 'Mô hình nhận giọng Whisper (OpenAI, gộp trong app)', license: 'MIT' },
  { name: 'TensorFlow Lite, ML Kit', license: 'Apache 2.0' },
  { name: 'MediaPipe Selfie Segmentation (tách người trong video)', license: 'Apache 2.0' },
  { name: 'MediaPipe BlazeFace (tìm mặt khi không có mạng)', license: 'Apache 2.0' },
  { name: 'Magenta Arbitrary Image Stylization (phong cách tranh)', license: 'Apache 2.0' },
  { name: 'Real-ESRGAN (làm nét ảnh), © Xintao Wang', license: 'BSD 3-Clause' },
];

/** Phông giao diện (Be Vietnam Pro) cũng là một phông của mẫu nên chỉ cần một dòng. */
const FONTS: { family: string; copyright: string }[] = [...licenses.fonts, ...NEW_FONT_LICENSES].map((f) => ({
  family: f.family,
  copyright: f.copyright,
}));

/**
 * Giấy phép và ghi công. SIL OFL 1.1 yêu cầu kèm thông báo bản quyền và toàn văn giấy phép khi phân phối phông, nên mỗi
 * phông có dòng bản quyền riêng và toàn văn OFL mở được ngay trong app (không cần mạng).
 */
export default function Licenses() {
  const { c } = useTheme();
  const [showOfl, setShowOfl] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/settings'));
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen scroll>
        <AppBar onBack={back} title={t.licenses.title} />
        <T muted>{t.licenses.intro}</T>
        <T v="headline">{t.licenses.fonts}</T>
        <Card>
          {FONTS.map((f, i) => (
            <ListItem
              key={f.family}
              title={f.family}
              subtitle={`${f.copyright}. SIL Open Font License 1.1`}
              divider={i < FONTS.length - 1}
            />
          ))}
        </Card>
        <Button
          title={showOfl ? t.licenses.hideOfl : t.licenses.showOfl}
          icon="file-text"
          variant="secondary"
          onPress={() => setShowOfl((v) => !v)}
        />
        {showOfl ? (
          <Card>
            <T v="caption" selectable>
              {OFL_TEXT}
            </T>
          </Card>
        ) : null}
        <T v="headline">{t.licenses.software}</T>
        <Card>
          {SOFTWARE.map((x, i) => (
            <ListItem key={x.name} title={x.name} subtitle={x.license} divider={i < SOFTWARE.length - 1} />
          ))}
        </Card>
      </Screen>
      <BottomAd />
    </View>
  );
}
