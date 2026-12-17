import React from 'react';
import { Linking, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { AppBar, Button, Screen, T, useTheme } from '@nam/ui';
import { exerciseById } from '../../src/data/exercises';
import { SOURCES } from '../../src/data/sources';
import { ReviewerLine, SourceCard } from '../../src/components';
import { goBack } from '../../src/nav';
import { BottomAd } from '../../src/adSlots';

/** Điền địa chỉ thật trước khi phát hành; còn để trống thì ẩn nút báo sai. */
const REPORT_EMAIL = '';

/** Nguồn của một bài (id bài) hoặc mọi nguồn (id = all / không tìm thấy). */
export default function Sources() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const ex = exerciseById(String(id));
  const ids = ex ? ex.sources : SOURCES.map((s) => s.id);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen scroll>
        <AppBar onBack={goBack} title={ex ? 'Nguồn của bài này' : 'Nguồn & bản quyền'} />
        {ex ? (
          <T v="caption" muted>
            {ex.name}
          </T>
        ) : null}
        <T v="body">
          Khỏe Lại sưu tầm bài tập từ các nguồn y khoa, viết lại bằng lời của mình, tự vẽ lại hình minh họa và ghi rõ
          nguồn. Video chỉ mở bằng trình phát YouTube chính thức, không tải về.
        </T>
        {ids.map((sid) => (
          <SourceCard key={sid} id={sid} />
        ))}
        <ReviewerLine />
        {REPORT_EMAIL ? (
          <Button
            title="Báo sai nội dung / yêu cầu gỡ"
            variant="secondary"
            onPress={() =>
              Linking.openURL(
                `mailto:${REPORT_EMAIL}?subject=${encodeURIComponent(`Khỏe Lại: ${ex?.name ?? 'nguồn'}`)}`,
              ).catch(() => {})
            }
          />
        ) : null}
      </Screen>
      <BottomAd />
    </View>
  );
}
