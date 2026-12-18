import React from 'react';
import { Redirect, Tabs } from 'expo-router';
import { Icon, useAdaptiveTabOptions } from '@nam/ui';
import { unseenCount, useEvents } from '../../src/events';
import { useMN } from '../../src/store';
import { TabBarWithAd } from '../../src/ui/adSlots';

/** Tab dưới; banner quảng cáo cố định ngay trên thanh menu (quy tắc chung của các app). */
export default function TabsLayout() {
  const opts = useAdaptiveTabOptions();
  const onboarded = useMN((s) => s.onboarded);
  const unseen = useEvents(unseenCount);
  if (!onboarded) return <Redirect href="/onboarding" />;
  const icon = (name: React.ComponentProps<typeof Icon>['name']) =>
    function TabIcon({ color }: { color: string }) {
      return <Icon name={name} color={color} size={22} />;
    };
  return (
    <Tabs screenOptions={opts} backBehavior="history" tabBar={(p) => <TabBarWithAd {...p} />}>
      <Tabs.Screen name="live" options={{ title: 'Trực tiếp', tabBarIcon: icon('grid') }} />
      <Tabs.Screen name="playback" options={{ title: 'Phát lại', tabBarIcon: icon('play-circle') }} />
      <Tabs.Screen name="ai" options={{ title: 'Trợ lý AI', tabBarIcon: icon('zap') }} />
      <Tabs.Screen
        name="alerts"
        options={{
          title: 'Thông báo',
          tabBarIcon: icon('bell'),
          tabBarBadge: unseen ? (unseen > 99 ? '99+' : unseen) : undefined,
        }}
      />
      <Tabs.Screen name="settings" options={{ title: 'Cài đặt', tabBarIcon: icon('sliders') }} />
    </Tabs>
  );
}
