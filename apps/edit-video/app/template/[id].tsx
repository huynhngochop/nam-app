import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { uid } from '@nam/core';
import { AppBar, Button, Card, EmptyState, ListItem, Screen, T, useLayout, useTheme, useToast } from '@nam/ui';
import { formatMs } from '../../src/editor/ops';
import { useProjects } from '../../src/store/projects';
import { BottomAd } from '../../src/ui/adSlots';
import { TemplateTile } from '../../src/ui/components';
import { persistProjectMedia, pickMedia } from '../../src/ui/media';
import { cardOf, projectFromTemplate, templateById } from '../../src/ui/templateSource';
import { t } from '../../src/i18n';
import { isPremiumTemplate } from '../../src/monetize';
import { UnlockSheet, perksNow } from '../../src/ui/perks';

/** Chi tiết một mẫu: khung, số ô ảnh, độ dài; chọn ảnh/video rồi áp mẫu (phần C) thành dự án mới. */
export default function TemplateDetail() {
  const { c } = useTheme();
  const toast = useToast();
  const layout = useLayout();
  const { id } = useLocalSearchParams<{ id: string }>();
  const tpl = useMemo(() => templateById(String(id)), [id]);
  const card = useMemo(() => cardOf(String(id)), [id]);
  const [busy, setBusy] = useState(false);
  const [askUnlock, setAskUnlock] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/templates'));

  if (!tpl || !card) {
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

  const slots = tpl.slots.length;
  const premium = isPremiumTemplate(card);
  const use = async () => {
    if (busy) return;
    if (premium && !perksNow()) {
      setAskUnlock(true);
      return;
    }
    setBusy(true);
    try {
      const media = await pickMedia({ max: slots });
      if (!media.length) return;
      const now = Date.now();
      const built = await projectFromTemplate(tpl, media, { projectId: uid(), name: tpl.name, now });
      const p = persistProjectMedia({ ...built, createdAt: now, updatedAt: now });
      useProjects.getState().put(p);
      router.replace({ pathname: '/editor/[id]', params: { id: p.id } });
    } catch {
      toast(t.templates.applyFail, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const tileW = Math.min(layout.readableWidth - layout.gutter * 2, 280);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen
        scroll
        footer={
          <Button title={busy ? t.templates.applying : t.templates.use} icon="image" onPress={use} loading={busy} />
        }
      >
        <AppBar onBack={back} title={tpl.name} />
        <View style={{ alignItems: 'center' }}>
          <TemplateTile item={card} width={tileW} onPress={use} />
        </View>
        <Card>
          <ListItem title={t.templates.theme} right={<T>{card.themeName}</T>} />
          <ListItem title={t.templates.mood} right={<T>{card.moodName}</T>} />
          <ListItem title={t.templates.aspect} right={<T>{tpl.aspect}</T>} />
          <ListItem title={t.templates.slotsLabel} right={<T>{slots}</T>} />
          <ListItem title={t.templates.length} divider={false} right={<T>{formatMs(tpl.durationMs)}</T>} />
        </Card>
        <T v="caption" muted>
          {premium ? `${t.templates.premiumHint} ${t.templates.pickHint(slots)}` : t.templates.pickHint(slots)}
        </T>
      </Screen>
      <BottomAd />
      <UnlockSheet
        visible={askUnlock}
        what={t.templates.premiumWhat}
        onClose={() => setAskUnlock(false)}
        onUnlocked={() => void use()}
      />
    </View>
  );
}
