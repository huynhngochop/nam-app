import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppBar, Button, Card, EmptyState, ListItem, Screen, T, useLayout, useTheme, useToast } from '@nam/ui';
import { createProjectFromMedia } from '../../src/editor/create';
import { formatMs } from '../../src/editor/ops';
import { BottomAd } from '../../src/ui/adSlots';
import { TemplateTile } from '../../src/ui/components';
import { pickMedia } from '../../src/ui/media';
import { templateById, templateCreateOptions } from '../../src/ui/templateSource';
import { t } from '../../src/i18n';

/** Chi tiết một mẫu: xem khung, số ô ảnh, độ dài; chọn ảnh/video để tạo dự án từ mẫu. */
export default function TemplateDetail() {
  const { c } = useTheme();
  const toast = useToast();
  const layout = useLayout();
  const { id } = useLocalSearchParams<{ id: string }>();
  const tpl = templateById(String(id));
  const [busy, setBusy] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/templates'));

  if (!tpl) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <Screen>
          <AppBar onBack={back} />
          <EmptyState
            icon="layout"
            title={t.templates.notFound}
            action={t.common.goHome}
            onAction={() => router.replace('/home')}
          />
        </Screen>
        <BottomAd />
      </View>
    );
  }

  const use = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const media = await pickMedia({ max: tpl.slots });
      if (!media.length) return;
      const pid = createProjectFromMedia(media, templateCreateOptions(tpl, media.length));
      router.replace({ pathname: '/editor/[id]', params: { id: pid } });
    } catch {
      toast(t.editor.importFail, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const tileW = Math.min(layout.readableWidth - layout.gutter * 2, 280);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen scroll footer={<Button title={t.templates.use} icon="image" onPress={use} loading={busy} />}>
        <AppBar onBack={back} title={tpl.name} />
        <View style={{ alignItems: 'center' }}>
          <TemplateTile item={tpl} width={tileW} onPress={use} />
        </View>
        <Card>
          <ListItem title="Tỉ lệ khung" right={<T>{tpl.aspect}</T>} />
          <ListItem title="Số ô ảnh" right={<T>{tpl.slots}</T>} />
          <ListItem title="Độ dài" right={<T>{formatMs(tpl.durationMs)}</T>} />
          <ListItem title="Phong cách" divider={false} right={<T>{tpl.mood}</T>} />
        </Card>
        <T v="caption" muted>
          {t.templates.pickHint(tpl.slots)}
        </T>
      </Screen>
      <BottomAd />
    </View>
  );
}
