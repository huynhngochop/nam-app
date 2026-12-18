import React, { useEffect } from 'react';
import { router, Stack } from 'expo-router';
import { setAdsHidden } from '@nam/ads';
import { AppShell } from '@nam/ui';
import { useAppAds } from '../src/ads';
import { useNotificationRouting } from '../src/notify';
import { useMN } from '../src/store';
import { LockGate } from '../src/ui/LockGate';
import { startWatching } from '../src/watch';
import { useWidgetSync } from '../src/widget';
import { useHubKeeper } from '../src/hub';
import { useRelayKeeper } from '../src/remote';

function Routes() {
  const onboarded = useMN((s) => s.onboarded);
  const pro = useMN((s) => s.pro);
  useAppAds(onboarded && !pro);
  useEffect(() => setAdsHidden(pro), [pro]);
  useNotificationRouting();
  useWidgetSync();
  useHubKeeper();
  useRelayKeeper();
  useEffect(() => {
    if (onboarded) startWatching();
  }, [onboarded]);
  const modal = { presentation: 'modal' as const, animation: 'slide_from_bottom' as const };
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="camera/[id]" options={{ animation: 'fade' }} />
      <Stack.Screen name="pro" options={modal} />
    </Stack>
  );
}

export default function RootLayout() {
  const hydrated = useMN((s) => s.hydrated);
  const theme = useMN((s) => s.theme);
  return (
    <AppShell app="mn" pref={theme} ready={hydrated} canGoBack={router.canGoBack}>
      <LockGate>
        <Routes />
      </LockGate>
    </AppShell>
  );
}

export { ErrorBoundary } from '@nam/ui';
