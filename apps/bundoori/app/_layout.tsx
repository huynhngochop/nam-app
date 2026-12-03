import React from 'react';
import { Stack, router } from 'expo-router';
import { AppShell } from '@nam/ui';
import { useBun } from '../src/store';

export default function RootLayout() {
  const hydrated = useBun((s) => s.hydrated);
  const theme = useBun((s) => s.theme);
  return (
    <AppShell app="bundoori" pref={theme} ready={hydrated} canGoBack={router.canGoBack}>
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
        <Stack.Screen name="recall" options={{ animation: 'fade', gestureEnabled: false }} />
      </Stack>
    </AppShell>
  );
}

export { ErrorBoundary } from '@nam/ui';
