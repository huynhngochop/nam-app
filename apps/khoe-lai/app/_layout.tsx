import React from 'react';
import { router, Stack } from 'expo-router';
import { AppShell } from '@nam/ui';
import { hasConsent, useKL } from '../src/store';
import { useAppAds } from '../src/ads';
import { useReminder } from '../src/notify';
import { useSerif } from '../src/look';

function Routes() {
  const agreed = useKL(hasConsent);
  useAppAds(agreed);
  useReminder();
  useSerif();
  const modal = { presentation: 'modal' as const, animation: 'slide_from_bottom' as const };
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="consent" options={{ gestureEnabled: false }} />
      <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="terms" options={modal} />
      <Stack.Screen
        name="session/[id]"
        options={{ presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  const hydrated = useKL((s) => s.hydrated);
  const theme = useKL((s) => s.theme);
  return (
    <AppShell app="kl" pref={theme} ready={hydrated} canGoBack={router.canGoBack}>
      <Routes />
    </AppShell>
  );
}

export { ErrorBoundary } from '@nam/ui';
