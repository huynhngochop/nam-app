import React from 'react';
import { Redirect, Tabs } from 'expo-router';
import { Icon, useAdaptiveTabOptions } from '@nam/ui';
import { TabBarWithAd } from '../../src/adSlots';
import { hasConsent, useKL } from '../../src/store';

/** Tab dưới; banner quảng cáo cố định ngay trên thanh menu (quy tắc chung của các app). */
export default function TabsLayout() {
  const opts = useAdaptiveTabOptions();
  const agreed = useKL(hasConsent);
  if (!agreed) return <Redirect href="/consent" />;
  const icon = (name: React.ComponentProps<typeof Icon>['name']) =>
    function TabIcon({ color }: { color: string }) {
      return <Icon name={name} color={color} size={22} />;
    };
  return (
    <Tabs screenOptions={opts} backBehavior="history" tabBar={(p) => <TabBarWithAd {...p} />}>
      <Tabs.Screen name="today" options={{ title: 'Hôm nay', tabBarIcon: icon('home') }} />
      <Tabs.Screen name="body" options={{ title: 'Vùng đau', tabBarIcon: icon('user') }} />
      <Tabs.Screen name="library" options={{ title: 'Thư viện', tabBarIcon: icon('grid') }} />
      <Tabs.Screen name="progress" options={{ title: 'Tiến độ', tabBarIcon: icon('bar-chart-2') }} />
    </Tabs>
  );
}
