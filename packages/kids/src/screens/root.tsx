import React, { useEffect } from 'react';
import { AppState, InteractionManager, Pressable, View } from 'react-native';
import { Redirect, Stack, Tabs, router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { AppShell, AdBanner, setAdAudience } from '@nam/ui';
import { restorePurchases } from '@nam/core';
import { KidsContext, useKids, type KidsConfig } from '../config';
import { minutesLeftToday, useKid } from '../store';
import { installBilling } from '../billing';
import { KText } from '../ui/kit';

// App dành cho trẻ em: quảng cáo gắn cờ trẻ em, nội dung mức G, không cá nhân hoá (Google Play Families).
setAdAudience('child');

/** Đếm giờ chơi mỗi phút khi app đang mở; hết giờ bố mẹ đặt thì chuyển sang màn "Hết giờ chơi". */
function usePlayClock() {
  const path = usePathname();
  const hydrated = useKid((s) => s.hydrated);
  useEffect(() => {
    if (!hydrated) return;
    const tick = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      const st = useKid.getState();
      st.addPlay(60_000);
      if (minutesLeftToday(useKid.getState()) <= 0 && !/time-up|settings|pro/.test(path)) router.push('/time-up');
    }, 60_000);
    return () => clearInterval(tick);
  }, [hydrated, path]);
}

function Clock() {
  usePlayClock();
  return null;
}

export function KidsRoot({ config }: { config: KidsConfig }) {
  const hydrated = useKid((s) => s.hydrated);
  useEffect(() => {
    if (!hydrated) return;
    // Nối cửa hàng sau khi màn đầu hiện ra; đã mua Pro trên máy này thì mở lại (Play nhớ giao dịch, chạy cả khi offline).
    const task = InteractionManager.runAfterInteractions(async () => {
      installBilling();
      const owned = await restorePurchases();
      if (owned.includes(config.proProductId)) useKid.getState().set({ isPro: true });
    });
    return () => task.cancel();
  }, [hydrated, config.proProductId]);
  return (
    <KidsContext.Provider value={config}>
      <AppShell app={config.app} pref="light" ready={hydrated} canGoBack={router.canGoBack}>
        <Clock />
        <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
          <Stack.Screen name="time-up" options={{ animation: 'fade', gestureEnabled: false }} />
          <Stack.Screen name="pro" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        </Stack>
      </AppShell>
    </KidsContext.Provider>
  );
}

export function KidsIndex() {
  const onboarded = useKid((s) => s.onboarded);
  return <Redirect href={onboarded ? '/(tabs)' : '/welcome'} />;
}

type TabBarProps = {
  state: { index: number; routes: { key: string; name: string }[] };
  navigation: { navigate: (name: string) => void };
};

const TAB_META: Record<string, { label: string; icon: React.ComponentProps<typeof Feather>['name'] }> = {
  index: { label: 'Khám phá', icon: 'map' },
  stories: { label: 'Truyện', icon: 'book-open' },
  mic: { label: 'Bé nói', icon: 'mic' },
  kana: { label: 'Tập viết', icon: 'edit-2' },
  stickers: { label: 'Sticker', icon: 'star' },
};

/** Menu dưới; banner quảng cáo cố định ngay phía trên menu, cách 12 px để bé không bấm nhầm. */
function KidsTabBar({ state, navigation }: TabBarProps) {
  const { c } = useKids();
  const isPro = useKid((s) => s.isPro);
  const insets = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: c.bg }}>
      <View style={{ paddingBottom: isPro ? 0 : 12 }}>
        <AdBanner hidden={isPro} />
      </View>
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: c.card,
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          paddingTop: 10,
          paddingBottom: Math.max(insets.bottom, 12),
          paddingHorizontal: 8,
        }}
      >
        {state.routes.map((r, i) => {
          const meta = TAB_META[r.name] ?? { label: r.name, icon: 'circle' as const };
          const on = state.index === i;
          return (
            <Pressable
              key={r.key}
              onPress={() => navigation.navigate(r.name)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={meta.label}
              style={{ flex: 1, alignItems: 'center', gap: 3 }}
            >
              <View
                style={{
                  width: 60,
                  height: 44,
                  borderRadius: 16,
                  backgroundColor: on ? (c.accent === '#C2386B' ? '#F48FB1' : c.sun) : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Feather name={meta.icon} size={26} color={on ? c.ink : c.muted} />
              </View>
              <KText v="tiny" color={on ? c.ink : c.muted}>
                {meta.label}
              </KText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function KidsTabs() {
  const { thirdTab } = useKids();
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(p) => <KidsTabBar {...(p as unknown as TabBarProps)} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="stories" />
      <Tabs.Screen name={thirdTab} />
      <Tabs.Screen name="stickers" />
    </Tabs>
  );
}
