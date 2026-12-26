import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import {
  AppBar,
  IconButton,
  Chip,
  Chips,
  EmptyState,
  Screen,
  SearchField,
  Segmented,
  T,
  useLayout,
  useToast,
} from '@nam/ui';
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
import { TemplateTile, useLiveScope } from '../../src/ui/components';
import { useTemplatePrefs } from '../../src/store/projects';
import { t } from '../../src/i18n';
import { home2 } from '../../src/i18n/home2';
import { editor3 as e3 } from '../../src/i18n/editor3';

const GAP = 12;
type Aspect = NonNullable<TemplateQuery['aspect']>;
type Tab = 'explore' | 'fav' | 'recent';

const TABS: { key: Tab; label: string }[] = [
  { key: 'explore', label: home2.templates.explore },
  { key: 'fav', label: home2.templates.favourites },
  { key: 'recent', label: home2.templates.recent },
];

/**
 * Tab Mẫu: hơn 200 nghìn mẫu tải theo trang 40 mã; chip chủ đề, khung, phong cách; tìm bằng chỉ mục dựng sau màn
 * đầu; Yêu thích và Mới dùng lưu trên máy. Ô xem trước chỉ chạy hoạt ảnh khi đang nhìn thấy (tối đa vài ô).
 */
export default function Templates() {
  const layout = useLayout();
  const toast = useToast();
  const params = useLocalSearchParams<{ theme?: string }>();
  const [tab, setTab] = useState<Tab>('explore');
  const [text, setText] = useState('');
  const [aspect, setAspect] = useState<Aspect | null>(null);
  const [theme, setTheme] = useState<string | null>(null);
  const [mood, setMood] = useState<string | null>(null);
  const [ids, setIds] = useState<string[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const favourites = useTemplatePrefs((s) => s.favourites);
  const recent = useTemplatePrefs((s) => s.recent);
  const toggleFavourite = useTemplatePrefs((s) => s.toggleFavourite);
  const favSet = useMemo(() => new Set(favourites), [favourites]);
  const live = useLiveScope('templates');
  const q = useDeferredValue(text).trim();
  const key = JSON.stringify({
    text: q || undefined,
    aspect: aspect ?? undefined,
    theme: theme ?? undefined,
    mood: mood ?? undefined,
  });
  const req = useRef(0);

  useEffect(() => warmTemplatesLater(), []);

  // Mở từ chip "Xu hướng" ở trang chủ: chọn sẵn chủ đề.
  useEffect(() => {
    const th = params.theme;
    if (th && THEME_CHOICES.some((x) => x.id === th)) {
      setTab('explore');
      setTheme(th);
    }
  }, [params.theme]);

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
    if (tab !== 'explore' || loading || total === null || ids.length >= total) return;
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
  }, [tab, loading, total, ids.length, key]);

  const fav = useCallback(
    (id: string) => {
      const had = useTemplatePrefs.getState().favourites.includes(id);
      toggleFavourite(id);
      toast(had ? home2.templates.favRemoved : home2.templates.favAdded);
    },
    [toggleFavourite, toast],
  );

  const cols = layout.columns(2);
  const width = Math.min(layout.width, layout.readableWidth) - layout.gutter * 2;
  const tileW = Math.floor((width - GAP * (cols - 1)) / cols);
  const open = useCallback((id: string) => router.push({ pathname: '/template/[id]', params: { id } }), []);
  const render = useCallback(
    ({ item }: { item: string }) => {
      const card = cardOf(item);
      return card ? (
        <View style={{ paddingBottom: 16 }}>
          <TemplateTile
            item={card}
            width={tileW}
            onPress={open}
            onLongPress={fav}
            scope="templates"
            fav={favSet.has(item)}
          />
        </View>
      ) : null;
    },
    [tileW, open, fav, favSet],
  );

  // Yêu thích / Mới dùng: lọc theo chữ tìm (tên, chủ đề) nếu có, không cần chỉ mục.
  const local = useMemo(() => {
    if (tab === 'explore') return null;
    const list = tab === 'fav' ? favourites : recent;
    if (!q) return list.filter((id) => !!cardOf(id));
    const needle = q.toLocaleLowerCase('vi-VN');
    return list.filter((id) => {
      const c = cardOf(id);
      return !!c && `${c.name} ${c.themeName} ${c.moodName}`.toLocaleLowerCase('vi-VN').includes(needle);
    });
  }, [tab, favourites, recent, q]);

  const data = local ?? ids;
  const unfiltered = !aspect && !theme && !mood && !q;
  const shown = local ? local.length : unfiltered ? totalTemplates() : (total ?? 0);
  const empty =
    tab === 'fav'
      ? { icon: 'heart' as const, title: home2.templates.favEmpty, body: home2.templates.favEmptyBody }
      : tab === 'recent'
        ? { icon: 'clock' as const, title: home2.templates.recentEmpty, body: home2.templates.recentEmptyBody }
        : { icon: 'search' as const, title: t.templates.empty, body: t.templates.emptyBody };

  return (
    <Screen>
      <AppBar
        title={t.templates.title}
        large
        right={<IconButton icon="layout" label={e3.userTemplates.mine} onPress={() => router.push('/template/mine')} />}
      />
      <SearchField value={text} onChangeText={setText} placeholder={t.templates.search} />
      <Segmented
        options={TABS.map((x) => ({
          key: x.key,
          label:
            x.key === 'fav' && favourites.length
              ? `${x.label} (${favourites.length})`
              : x.key === 'recent' && recent.length
                ? `${x.label} (${recent.length})`
                : x.label,
        }))}
        value={tab}
        onChange={setTab}
      />
      {tab === 'explore' ? (
        <>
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
        </>
      ) : null}
      <T v="caption" muted>
        {t.templates.count(shown.toLocaleString('vi-VN'))}
      </T>
      <View style={{ flex: 1 }}>
        <FlashList
          key={tab}
          data={data}
          numColumns={cols}
          keyExtractor={(x) => x}
          renderItem={render}
          extraData={favSet}
          onEndReached={more}
          onEndReachedThreshold={0.6}
          keyboardShouldPersistTaps="handled"
          onViewableItemsChanged={live.onViewableItemsChanged}
          viewabilityConfig={live.viewabilityConfig}
          ListFooterComponent={tab === 'explore' && loading ? <ActivityIndicator style={{ padding: 16 }} /> : null}
          ListEmptyComponent={
            tab === 'explore' && loading ? null : <EmptyState icon={empty.icon} title={empty.title} body={empty.body} />
          }
        />
      </View>
    </Screen>
  );
}
