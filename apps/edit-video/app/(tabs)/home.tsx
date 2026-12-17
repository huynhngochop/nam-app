import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import {
  AppBar,
  Card,
  Icon,
  IconButton,
  IconName,
  Screen,
  SectionHeader,
  T,
  radius,
  useTheme,
  useToast,
} from '@nam/ui';
import { selectProjectList, useProjects } from '../../src/store/projects';
import { featuredCards, warmTemplatesLater } from '../../src/ui/templateSource';
import { ProjectCard, TemplateTile } from '../../src/ui/components';
import { pickMedia } from '../../src/ui/media';
import { createProjectFromMedia } from '../../src/editor/create';
import { t } from '../../src/i18n';

function Action({ icon, title, sub, onPress }: { icon: IconName; title: string; sub: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      style={({ pressed }) => ({
        flex: 1,
        backgroundColor: c.surface,
        borderColor: c.line,
        borderWidth: 1,
        borderRadius: radius.md,
        padding: 14,
        gap: 8,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <Icon name={icon} size={22} color={c.a} />
      <T v="headline">{title}</T>
      <T v="caption" muted numberOfLines={2}>
        {sub}
      </T>
    </Pressable>
  );
}

export default function Home() {
  const { c } = useTheme();
  const toast = useToast();
  const projects = useProjects(selectProjectList);
  const [busy, setBusy] = useState(false);
  const featured = useMemo(() => featuredCards(10), []);
  // Dựng chỉ mục tìm mẫu sau khi màn đầu đã hiện, để màn Mẫu lọc nhanh.
  useEffect(() => warmTemplatesLater(), []);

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

  return (
    <Screen scroll>
      <AppBar
        title={t.app.name}
        large
        right={<IconButton icon="settings" label={t.home.settings} onPress={() => router.push('/settings')} />}
      />
      <T muted>{t.home.hello}</T>

      <Card variant="accent" onPress={newProject} accessibilityLabel={`${t.home.newProject}. ${t.home.newProjectSub}`}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 6 }}>
          <View
            style={{
              width: 52,
              height: 52,
              borderRadius: radius.md,
              backgroundColor: 'rgba(255,255,255,0.2)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {busy ? <ActivityIndicator color={c.onAccent} /> : <Icon name="plus" size={28} color={c.onAccent} />}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <T v="title">{t.home.newProject}</T>
            <T v="caption">{t.home.newProjectSub}</T>
          </View>
        </View>
      </Card>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Action
          icon="image"
          title={t.home.photoToVideo}
          sub={t.home.photoToVideoSub}
          onPress={() => router.push('/photo-video')}
        />
        <Action
          icon="layers"
          title={t.home.templates}
          sub={t.home.templatesSub}
          onPress={() => router.push('/templates')}
        />
      </View>

      {projects.length ? (
        <>
          <SectionHeader title={t.home.recent} action={t.home.seeAll} onAction={() => router.push('/projects')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {projects.slice(0, 8).map((p) => (
              <ProjectCard key={p.id} p={p} onPress={open} width={104} />
            ))}
          </ScrollView>
        </>
      ) : null}

      <SectionHeader title={t.home.featured} action={t.home.seeAll} onAction={() => router.push('/templates')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
        {featured.map((x) => (
          <TemplateTile key={x.id} item={x} width={120} onPress={openTemplate} />
        ))}
      </ScrollView>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8 }}>
        <Icon name="wifi-off" size={16} color={c.inkMuted} />
        <T v="caption" muted>
          {t.home.offline}
        </T>
      </View>
    </Screen>
  );
}
