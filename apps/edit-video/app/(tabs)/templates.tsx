import React, { useCallback, useDeferredValue, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { AppBar, Chip, Chips, EmptyState, Screen, SearchField, T, useLayout } from '@nam/ui';
import { ASPECTS } from '../../src/editor/model';
import {
  cardOf,
  MOOD_CHOICES,
  searchPage,
  THEME_CHOICES,
  totalTemplates,
  warmTemplatesLater,
  type TemplateQuery,
} from '../../src/ui/templateSource';
import { TemplateTile } from '../../src/ui/components';
import { t } from '../../src/i18n';

const GAP = 12;
type Aspect = NonNullable<TemplateQuery['aspect']>;

/** Lưới mẫu: hơn 200 nghìn mẫu, tải theo trang 40 mã, ô xem trước vẽ từ màu và chữ của mẫu (không dựng video). */
export default function Templates() {
  const layout = useLayout();
  const [text, setText] = useState('');
  const [aspect, setAspect] = useState<Aspect | null>(null);
  const [theme, setTheme] = useState<string | null>(null);
  const [mood, setMood] = useState<string | null>(null);
  const [ids, setIds] = useState<string[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const q = useDeferredValue(text).trim();
  const key = JSON.stringify({
    text: q || undefined,
    aspect: aspect ?? undefined,
    theme: theme ?? undefined,
    mood: mood ?? undefined,
  });
  const req = useRef(0);

  useEffect(() => warmTemplatesLater(), []);

  // Trang đầu khi đổi bộ lọc; yêu cầu cũ về muộn thì bỏ.
  useEffect(() => {
    const n = ++req.current;
    setLoading(true);
    searchPage(JSON.parse(key) as TemplateQuery, 0)
      .then((page) => {
        if (n !== req.current) return;
        setIds(page.ids);
        setTotal(page.total);
      })
      .catch(() => {
        if (n !== req.current) return;
        setIds([]);
        setTotal(0);
      })
      .finally(() => {
        if (n === req.current) setLoading(false);
      });
  }, [key]);

  const more = useCallback(() => {
    if (loading || total === null || ids.length >= total) return;
    const n = req.current;
    setLoading(true);
    searchPage(JSON.parse(key) as TemplateQuery, ids.length)
      .then((page) => {
        if (n === req.current) setIds((old) => [...old, ...page.ids]);
      })
      .catch(() => undefined)
      .finally(() => {
        if (n === req.current) setLoading(false);
      });
  }, [loading, total, ids.length, key]);

  const cols = layout.columns(2);
  const width = Math.min(layout.width, layout.readableWidth) - layout.gutter * 2;
  const tileW = Math.floor((width - GAP * (cols - 1)) / cols);
  const open = useCallback((id: string) => router.push({ pathname: '/template/[id]', params: { id } }), []);
  const render = useCallback(
    ({ item }: { item: string }) => {
      const card = cardOf(item);
      return card ? (
        <View style={{ paddingBottom: 16 }}>
          <TemplateTile item={card} width={tileW} onPress={open} />
        </View>
      ) : null;
    },
    [tileW, open],
  );

  const unfiltered = !aspect && !theme && !mood && !q;
  const shown = unfiltered ? totalTemplates() : (total ?? 0);
  return (
    <Screen>
      <AppBar title={t.templates.title} large />
      <SearchField value={text} onChangeText={setText} placeholder={t.templates.search} />
      <Chips scroll>
        <Chip label={t.templates.all} selected={!theme} onPress={() => setTheme(null)} />
        {THEME_CHOICES.map((x) => (
          <Chip
            key={x.id}
            label={x.name}
            selected={theme === x.id}
            onPress={() => setTheme(theme === x.id ? null : x.id)}
          />
        ))}
      </Chips>
      <Chips scroll>
        {ASPECTS.map((a) => (
          <Chip
            key={a}
            label={a}
            selected={aspect === a}
            onPress={() => setAspect(aspect === a ? null : (a as Aspect))}
          />
        ))}
        {MOOD_CHOICES.map((x) => (
          <Chip
            key={x.id}
            label={x.name}
            selected={mood === x.id}
            onPress={() => setMood(mood === x.id ? null : x.id)}
          />
        ))}
      </Chips>
      <T v="caption" muted>
        {t.templates.count(shown.toLocaleString('vi-VN'))}
      </T>
      <View style={{ flex: 1 }}>
        <FlashList
          data={ids}
          numColumns={cols}
          keyExtractor={(x) => x}
          renderItem={render}
          onEndReached={more}
          onEndReachedThreshold={0.6}
          keyboardShouldPersistTaps="handled"
          ListFooterComponent={loading ? <ActivityIndicator style={{ padding: 16 }} /> : null}
          ListEmptyComponent={
            loading ? null : <EmptyState icon="search" title={t.templates.empty} body={t.templates.emptyBody} />
          }
        />
      </View>
    </Screen>
  );
}
