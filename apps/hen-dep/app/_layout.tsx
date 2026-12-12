import React, { useEffect } from 'react';
import { router, Stack, useSegments } from 'expo-router';
import { AppShell } from '@nam/ui';
import { useHen } from '../src/store';
import { redirectFor } from '../src/access';
import { onReminderTap, watchReminders } from '../src/reminders';
import { useMode } from '../src/khach/store';
import { onKhachTap, watchKhachNotifications } from '../src/khach/notify';

/** Nhắc lịch trên máy: đặt lại khi lịch hẹn đổi; bấm thông báo mở lịch hẹn. Chỉ chạy ở giao diện tiệm khi đã đăng nhập. */
function Reminders() {
  const { mode } = useMode();
  const signedIn = useHen((s) => !!s.auth && s.hydrated) && mode === 'tiem';
  useEffect(() => {
    if (!signedIn) return;
    const stop = watchReminders();
    const off = onReminderTap((id) => router.push(`/booking/${id}` as never));
    return () => {
      stop();
      off();
    };
  }, [signedIn]);
  return null;
}

/** Thông báo phía khách: nhắc lịch, tới lúc làm lại. Bấm thông báo mở đúng tiệm / lịch. */
function KhachReminders() {
  const { mode, ready } = useMode();
  const on = ready && mode === 'khach';
  useEffect(() => {
    if (!on) return;
    const stop = watchKhachNotifications();
    const off = onKhachTap((d) => {
      if (d.bookingId) router.push({ pathname: '/k/booking', params: { s: d.slug, id: d.bookingId } } as never);
      else if (d.rebook || d.book)
        router.push({
          pathname: '/k/book',
          params: { s: d.slug, svc: d.rebook ?? '', staff: d.staffId ?? '' },
        } as never);
      else router.push({ pathname: '/k/shop', params: { s: d.slug } } as never);
    });
    return () => {
      stop();
      off();
    };
  }, [on]);
  return null;
}

/** Chặn route theo vai trò: chưa chọn → màn chào; khách chỉ vào phần khách; tiệm chưa đăng nhập → đăng nhập; nhân viên → không vào màn của chủ tiệm. */
function RouteGuard() {
  const segments = useSegments();
  const role = useHen((s) => s.auth?.role ?? null);
  const { mode, ready } = useMode();
  const target = ready ? redirectFor(segments, role, mode) : null;
  useEffect(() => {
    if (target) router.replace(target as never);
  }, [target]);
  return null;
}

export default function RootLayout() {
  const { ready: hydrated } = useMode();
  const theme = useHen((s) => s.theme);
  return (
    <AppShell app="hen" pref={theme} ready={hydrated} canGoBack={router.canGoBack}>
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="booking/new" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="campaign" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="scan" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
        <Stack.Screen name="(khach)" />
        <Stack.Screen name="k/book" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      </Stack>
      {/* Sau Stack: effect chạy khi navigator đã mount, tránh lỗi điều hướng trước khi root layout sẵn sàng. */}
      <RouteGuard />
      <Reminders />
      <KhachReminders />
    </AppShell>
  );
}

export { ErrorBoundary } from '@nam/ui';
