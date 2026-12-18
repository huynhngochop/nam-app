import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  InteractionManager,
  Pressable,
  ScrollView,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { router } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import {
  AppBar,
  Chip,
  Chips,
  Icon,
  IconButton,
  IconName,
  Screen,
  SectionHeader,
  T,
  radius,
  useLayout,
  useTheme,
  useToast,
} from '@nam/ui';
import { selectProjectList, useProjects, useTemplatePrefs } from '../../src/store/projects';
import {
  featuredCards,
  totalTemplates,
  trendingCards,
  trendingThemeChips,
  warmTemplatesLater,
  type TemplateCard,
} from '../../src/ui/templateSource';
import { ProjectCard, QuickTool, TemplateTile, useLiveScope } from '../../src/ui/components';
import { pickMedia } from '../../src/ui/media';
import { createProjectFromMedia } from '../../src/editor/create';
import { t } from '../../src/i18n';
import { home2 } from '../../src/i18n/home2';

type Tool = { key: string; icon: IconName; label: string; color: string; badge?: string; go: () => void };

/** Các màn AI do luồng AI làm (`app/ai/*`); đường dẫn chưa có trong kiểu route nên ép kiểu. */
const goAi = (path: string) => () => router.push(path as never);

const TOOLS: Tool[] = [
  {
    key: 'photo',
    icon: 'image',
    label: home2.tools.photoVideo,
    color: '#7a5cff',
    go: () => router.push('/photo-video'),
  },
  {
    key: 'templates',
    icon: 'layers',
    label: home2.tools.templates,
    color: '#ff7a45',
    go: () => router.push('/templates'),
  },
  {
    key: 'face',
    icon: 'smile',
    label: home2.tools.faceSwap,
    color: '#ff4d8d',
    badge: home2.home.ai,
    go: goAi('/ai/face-swap'),
  },
  {
    key: 'costume',
    icon: 'user',
    label: home2.tools.costume,
    color: '#b04dff',
    badge: home2.home.ai,
    go: goAi('/ai/costume'),
  },
  {
    key: 'bg',
    icon: 'scissors',
    label: home2.tools.removeBg,
    color: '#18a9c4',
    badge: home2.home.ai,
    go: goAi('/ai/remove-bg'),
  },
  {
    key: '3d',
    icon: 'box',
    label: home2.tools.photo3d,
    color: '#3f6dff',
    badge: home2.home.ai,
    go: goAi('/ai/photo-3d'),
  },
  {
    key: 'cartoon',
    icon: 'feather',
    label: home2.tools.cartoon,
    color: '#f2a20c',
    badge: home2.home.ai,
    go: goAi('/ai/cartoon'),
  },
  {
    key: 'style',
    icon: 'aperture',
    label: home2.tools.style,
    color: '#d94dff',
    badge: home2.home.ai,
    go: goAi('/ai/style'),
  },
  {
    key: 'enhance',
    icon: 'maximize',
    label: home2.tools.enhance,
    color: '#2fb3a1',
    badge: home2.home.ai,
    go: goAi('/ai/enhance'),
  },
  {
    key: 'beat',
    icon: 'music',
    label: home2.tools.beat,
    color: '#25b36a',
    badge: home2.home.new,
    go: () => router.push({ pathname: '/photo-video', params: { beat: '1' } }),
  },
];

const FEATURED_W = 128;
const FEATURED_H = Math.round(FEATURED_W * 1.6);
const GRID_GAP = 12;

export default function Home() {
  const { c } = useTheme();
  const toast = useToast();
  const layout = useLayout();
  const projects = useProjects(selectProjectList);
  const favourites = useTemplatePrefs((s) => s.favourites);
  const toggleFavourite = useTemplatePrefs((s) => s.toggleFavourite);
  const [busy, setBusy] = useState(false);
  // Mẫu tay đọc ngay (nhẹ); mẫu xu hướng và chỉ mục tìm kiếm dựng sau khi màn đầu đã hiện.
  const featured = useMemo(() => featuredCards(10), []);
  const [trending, setTrending] = useState<TemplateCard[]>([]);
  const chips = useMemo(() => trendingThemeChips(6), []);
  const favSet = useMemo(() => new Set(favourites), [favourites]);
  useEffect(() => {
    warmTemplatesLater();
    const task = InteractionManager.runAfterInteractions(() => setTrending(trendingCards(6)));
    return () => task.cancel();
  }, []);

  const featuredLive = useLiveScope('home-featured');
  const { setVisible: setTrendingVisible } = useLiveScope('home-trending');

  const newProject = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const media = await pickMedia();
      if (media.length) router.push({ pathname: '/editor/[id]', params: { id: createProjectFromMedia(media) } });
    } catch {
      toast(t.editor.importFail, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  }, [busy, toast]);

  const open = useCallback((id: string) => router.push({ pathname: '/editor/[id]', params: { id } }), []);
  const openTemplate = useCallback((id: string) => router.push({ pathname: '/template/[id]', params: { id } }), []);
  const fav = useCallback(
    (id: string) => {
      const had = useTemplatePrefs.getState().favourites.includes(id);
      toggleFavourite(id);
      toast(had ? home2.templates.favRemoved : home2.templates.favAdded);
    },
    [toggleFavourite, toast],
  );

  const contentW = Math.min(layout.width, layout.readableWidth) - layout.gutter * 2;
  const cols = layout.columns(4);
  const toolW = Math.floor(contentW / cols);
  const gridCols = layout.columns(2);
  const tileW = Math.floor((contentW - GRID_GAP * (gridCols - 1)) / gridCols);

  // Mục Xu hướng nằm trong trang cuộn dọc: tự tính hàng nào đang nhìn thấy để chỉ những ô đó chạy hoạt ảnh.
  const gridY = useRef(0);
  const rowH = useRef(0);
  const scrollY = useRef(0);
  const updateTrendingLive = useCallback(() => {
    if (!trending.length || !rowH.current) return;
    const top = scrollY.current + 80;
    const bottom = scrollY.current + layout.height - 160;
    const ids: string[] = [];
    trending.forEach((x, i) => {
      const y = gridY.current + Math.floor(i / gridCols) * (rowH.current + GRID_GAP);
      if (y + rowH.current * 0.6 > top && y + rowH.current * 0.4 < bottom) ids.push(x.id);
    });
    setTrendingVisible(ids);
  }, [trending, gridCols, layout.height, setTrendingVisible]);
  useEffect(updateTrendingLive, [updateTrendingLive]);
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollY.current = e.nativeEvent.contentOffset.y;
      updateTrendingLive();
    },
    [updateTrendingLive],
  );
  const onGridLayout = useCallback(
    (e: LayoutChangeEvent) => {
      gridY.current = e.nativeEvent.layout.y;
      updateTrendingLive();
    },
    [updateTrendingLive],
  );
  const onRowLayout = useCallback(
    (e: LayoutChangeEvent) => {
      rowH.current = e.nativeEvent.layout.height;
      updateTrendingLive();
    },
    [updateTrendingLive],
  );

  const renderFeatured = useCallback(
    ({ item }: { item: TemplateCard }) => (
      <View style={{ marginRight: 12 }}>
        <TemplateTile
          item={item}
          width={FEATURED_W}
          onPress={openTemplate}
          onLongPress={fav}
          scope="home-featured"
          fav={favSet.has(item.id)}
        />
      </View>
    ),
    [openTemplate, fav, favSet],
  );

  const rows: TemplateCard[][] = [];
  for (let i = 0; i < trending.length; i += gridCols) rows.push(trending.slice(i, i + gridCols));

  return (
    <Screen scroll scrollProps={{ onScroll, scrollEventThrottle: 200 }}>
      <AppBar
        title={t.app.name}
        large
        right={<IconButton icon="settings" label={t.home.settings} onPress={() => router.push('/settings')} />}
      />
      <T muted>{home2.home.hello}</T>

      <Pressable
        onPress={newProject}
        accessibilityRole="button"
        accessibilityLabel={`${home2.home.newProject}. ${home2.home.newProjectSub}`}
        style={({ pressed }) => ({
          backgroundColor: c.a,
          borderRadius: radius.lg,
          paddingVertical: 22,
          paddingHorizontal: 18,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 16,
          overflow: 'hidden',
          opacity: pressed ? 0.85 : 1,
        })}
      >
        {/* Vòng trang trí, không ảnh: không tốn dung lượng. */}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            right: -40,
            top: -50,
            width: 170,
            height: 170,
            borderRadius: 85,
            backgroundColor: 'rgba(255,255,255,0.12)',
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            right: 50,
            bottom: -60,
            width: 110,
            height: 110,
            borderRadius: 55,
            backgroundColor: 'rgba(255,255,255,0.08)',
          }}
        />
        <View
          style={{
            width: 60,
            height: 60,
            borderRadius: 20,
            backgroundColor: 'rgba(255,255,255,0.22)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {busy ? <ActivityIndicator color={c.onAccent} /> : <Icon name="plus" size={32} color={c.onAccent} />}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T v="title" color={c.onAccent} style={{ fontSize: 22, lineHeight: 28 }}>
            {home2.home.newProject}
          </T>
          <T v="caption" color={c.onAccent} style={{ opacity: 0.85 }}>
            {home2.home.newProjectSub}
          </T>
        </View>
      </Pressable>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 16, paddingTop: 4 }}>
        {TOOLS.map((x) => (
          <QuickTool
            key={x.key}
            icon={x.icon}
            label={x.label}
            color={x.color}
            badge={x.badge}
            onPress={x.go}
            width={toolW}
          />
        ))}
      </View>

      {projects.length ? (
        <>
          <SectionHeader
            title={home2.home.recent}
            action={home2.home.seeAll}
            onAction={() => router.push('/projects')}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {projects.slice(0, 8).map((p) => (
              <ProjectCard key={p.id} p={p} onPress={open} width={104} />
            ))}
          </ScrollView>
        </>
      ) : null}

      <SectionHeader
        title={home2.home.featured}
        action={home2.home.seeAll}
        onAction={() => router.push('/templates')}
      />
      <View style={{ height: FEATURED_H + 48 }}>
        <FlashList
          horizontal
          data={featured}
          keyExtractor={(x) => x.id}
          renderItem={renderFeatured}
          extraData={favSet}
          showsHorizontalScrollIndicator={false}
          onViewableItemsChanged={featuredLive.onViewableItemsChanged}
          viewabilityConfig={featuredLive.viewabilityConfig}
        />
      </View>

      <SectionHeader
        title={home2.home.trending}
        action={home2.home.seeAll}
        onAction={() => router.push('/templates')}
      />
      <T v="caption" muted>
        {home2.home.trendingSub}
      </T>
      <Chips scroll>
        {chips.map((x) => (
          <Chip
            key={x.id}
            label={`#${x.name}`}
            onPress={() => router.push({ pathname: '/templates', params: { theme: x.id } })}
          />
        ))}
      </Chips>
      {trending.length ? (
        <View onLayout={onGridLayout} style={{ gap: GRID_GAP }}>
          {rows.map((row, r) => (
            <View key={r} onLayout={r === 0 ? onRowLayout : undefined} style={{ flexDirection: 'row', gap: GRID_GAP }}>
              {row.map((x) => (
                <TemplateTile
                  key={x.id}
                  item={x}
                  width={tileW}
                  onPress={openTemplate}
                  onLongPress={fav}
                  scope="home-trending"
                  fav={favSet.has(x.id)}
                  maxHeightRatio={1.4}
                />
              ))}
            </View>
          ))}
        </View>
      ) : (
        <ActivityIndicator style={{ padding: 24 }} />
      )}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8 }}>
        <Icon name="wifi-off" size={16} color={c.inkMuted} />
        <T v="caption" muted>
          {home2.home.templatesCount(totalTemplates().toLocaleString('vi-VN'))}
        </T>
      </View>
    </Screen>
  );
}
