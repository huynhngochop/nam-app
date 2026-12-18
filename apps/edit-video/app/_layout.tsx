import React from 'react';
import { router, Stack } from 'expo-router';
import { AppShell } from '@nam/ui';
import { useProjects, useSettings } from '../src/store/projects';
import { useAppAds } from '../src/ui/ads';

function Routes() {
  useAppAds(true);
  const modal = { presentation: 'modal' as const, animation: 'slide_from_bottom' as const };
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(tabs)" />
      {/* Màn chỉnh sửa: vuốt cạnh dễ nhầm với kéo timeline, nên tắt cử chỉ quay lại bằng vuốt. */}
      <Stack.Screen name="editor/[id]" options={{ animation: 'fade', gestureEnabled: false }} />
      <Stack.Screen name="export/[id]" options={{ ...modal, gestureEnabled: false }} />
      <Stack.Screen name="licenses" options={modal} />
      <Stack.Screen name="privacy" options={modal} />
    </Stack>
  );
}

export default function RootLayout() {
  const projectsReady = useProjects((s) => s.hydrated);
  const settingsReady = useSettings((s) => s.hydrated);
  const ready = projectsReady && settingsReady;
  const theme = useSettings((s) => s.theme);
  return (
    <AppShell app="ev" pref={theme} ready={ready} canGoBack={router.canGoBack}>
      <Routes />
    </AppShell>
  );
}

export { ErrorBoundary } from '@nam/ui';
