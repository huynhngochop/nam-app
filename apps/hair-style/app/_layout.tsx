import React from 'react';
import { router, Stack } from 'expo-router';
import { AppShell } from '@nam/ui';
import { useHair } from '../src/store';
import { useAppAds } from '../src/ads';

function Routes() {
  const onboarded = useHair((s) => s.onboarded);
  useAppAds(onboarded);
  const modal = { presentation: 'modal' as const, animation: 'slide_from_bottom' as const };
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="live" options={{ animation: 'fade' }} />
      <Stack.Screen name="analyze" options={{ animation: 'fade', gestureEnabled: false }} />
      <Stack.Screen name="ai-consent" options={modal} />
      <Stack.Screen name="privacy" options={modal} />
      <Stack.Screen name="credits" options={modal} />
    </Stack>
  );
}

export default function RootLayout() {
  const hydrated = useHair((s) => s.hydrated);
  const theme = useHair((s) => s.theme);
  return (
    <AppShell app="hs" pref={theme} ready={hydrated} canGoBack={router.canGoBack}>
      <Routes />
    </AppShell>
  );
}

export { ErrorBoundary } from '@nam/ui';
