import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppBar, Badge, Button, EmptyState, IconButton, Screen, SectionHeader, T, useLayout, useTheme } from '@nam/ui';
import { formatMs } from '../../src/editor/ops';
import { useTemplatePrefs } from '../../src/store/projects';
import { BottomAd } from '../../src/ui/adSlots';
import { ASPECT_RATIO, TemplatePreview, TemplateTile } from '../../src/ui/components';
import { cardOf, cardsOf, searchPage, templateById, type TemplateCard } from '../../src/ui/templateSource';
import { t } from '../../src/i18n';
import { home2 } from '../../src/i18n/home2';
import { isPremiumTemplate } from '../../src/monetize';
import { UnlockSheet, perksNow } from '../../src/ui/perks';

const SIMILAR_W = 112;

/**
 * Chi tiết một mẫu: xem trước động cỡ lớn, nhịp các ô (mỗi ô một ảnh/video), thông tin, mẫu cùng chủ đề.
 * "Dùng mẫu" mở dải ô để chọn đúng số file cần (`/template/use/[id]`).
 */
export default function TemplateDetail() {
  const { c } = useTheme();
  const layout = useLayout();
  const { id } = useLocalSearchParams<{ id: string }>();
  const tpl = useMemo(() => templateById(String(id)), [id]);
  const card = useMemo(() => cardOf(String(id)), [id]);
  const isFav = useTemplatePrefs((s) => s.favourites.includes(String(id)));
  const toggleFavourite = useTemplatePrefs((s) => s.toggleFavourite);
  const [askUnlock, setAskUnlock] = useState(false);
  const [similar, setSimilar] = useState<TemplateCard[]>([]);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/templates'));

  // Mẫu cùng chủ đề và khung: tìm sau khi màn đã hiện (dùng chỉ mục tìm kiếm).
  useEffect(() => {
    if (!tpl) return;
    let alive = true;
    searchPage({ theme: tpl.theme, aspect: tpl.aspect }, 0)
      .then((page) => {
        if (alive) setSimilar(cardsOf(page.ids.filter((x) => x !== tpl.id).slice(0, 10)));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [tpl]);

  const go = useCallback(() => {
    if (!tpl) return;
    router.push({ pathname: '/template/use/[id]', params: { id: tpl.id } });
  }, [tpl]);
  const openOther = useCallback((x: string) => router.push({ pathname: '/template/[id]', params: { id: x } }), []);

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
  const use = () => {
    if (premium && !perksNow()) {
      setAskUnlock(true);
      return;
    }
    go();
  };

  // Xem trước lớn: vừa bề ngang và không quá 55% chiều cao màn.
  const maxW = Math.min(layout.readableWidth - layout.gutter * 2, 320);
  const ratio = ASPECT_RATIO[tpl.aspect];
  const maxH = layout.height * 0.55;
  const pw = Math.round(Math.min(maxW, maxH * ratio));
  const ph = Math.round(pw / ratio);
  const total = tpl.slots.reduce((s, x) => s + x.durationMs, 0);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen
        scroll
        footer={
          <Button
            title={`${home2.templates.useTemplate} · ${home2.templates.needMedia(slots)}`}
            icon="image"
            onPress={use}
          />
        }
      >
        <AppBar
          onBack={back}
          title={tpl.name}
          right={
            <IconButton
              icon="heart"
              label={isFav ? home2.templates.unfavourite : home2.templates.favourite}
              onPress={() => toggleFavourite(tpl.id)}
              color={isFav ? '#ff4d6d' : undefined}
            />
          }
        />
        <View style={{ alignItems: 'center' }}>
          <TemplatePreview
            id={tpl.id}
            colors={card.colors}
            title={card.title}
            width={pw}
            height={ph}
            live
            radiusPx={18}
          />
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
          <Badge label={formatMs(tpl.durationMs)} tone="accent" />
          <Badge label={home2.templates.needMedia(slots)} />
          <Badge label={tpl.aspect} />
          <Badge label={card.themeName} />
          <Badge label={card.moodName} />
          {premium ? <Badge label={t.templates.premium} tone="pro" /> : null}
        </View>

        {/* Nhịp các ô: mỗi khối là một ảnh/video, dài theo thời lượng ô. */}
        <View style={{ flexDirection: 'row', gap: 3, height: 30 }} accessibilityLabel={t.templates.pickHint(slots)}>
          {tpl.slots.map((s, i) => (
            <View
              key={i}
              style={{
                flex: Math.max(0.4, s.durationMs / Math.max(1, total)) * slots,
                backgroundColor: i % 2 ? card.colors.accent : c.surface2,
                borderRadius: 6,
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
              }}
            >
              {slots <= 12 ? (
                <T v="micro" color={i % 2 ? card.colors.fg : c.inkMuted} numberOfLines={1}>
                  {(s.durationMs / 1000).toFixed(1).replace('.', ',')}
                </T>
              ) : null}
            </View>
          ))}
        </View>
        <T v="caption" muted>
          {premium ? `${t.templates.premiumHint} ${t.templates.pickHint(slots)}` : t.templates.pickHint(slots)}
        </T>

        {similar.length ? (
          <>
            <SectionHeader title={card.themeName} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
              {similar.map((x) => (
                <TemplateTile key={x.id} item={x} width={SIMILAR_W} onPress={openOther} />
              ))}
            </ScrollView>
          </>
        ) : null}
      </Screen>
      <BottomAd />
      <UnlockSheet
        visible={askUnlock}
        what={t.templates.premiumWhat}
        onClose={() => setAskUnlock(false)}
        onUnlocked={go}
      />
    </View>
  );
}
