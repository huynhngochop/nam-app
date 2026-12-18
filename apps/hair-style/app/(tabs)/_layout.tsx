import React from 'react';
import { Tabs } from 'expo-router';
import { Icon, useAdaptiveTabOptions } from '@nam/ui';
import { TabBarWithAd } from '../../src/adSlots';

/** 4 tab dưới theo thiết kế; banner quảng cáo cố định ngay trên thanh tab. */
export default function TabsLayout() {
  const opts = useAdaptiveTabOptions();
  const icon = (name: React.ComponentProps<typeof Icon>['name']) =>
    function TabIcon({ color }: { color: string }) {
      return <Icon name={name} color={color} size={22} />;
    };
  return (
    <Tabs screenOptions={opts} backBehavior="history" tabBar={(p) => <TabBarWithAd {...p} />}>
      <Tabs.Screen name="try" options={{ title: 'Thử tóc', tabBarIcon: icon('camera') }} />
      <Tabs.Screen name="suggest" options={{ title: 'Gợi ý', tabBarIcon: icon('star') }} />
      <Tabs.Screen name="saved" options={{ title: 'Đã lưu', tabBarIcon: icon('image') }} />
      <Tabs.Screen name="me" options={{ title: 'Cài đặt', tabBarIcon: icon('settings') }} />
    </Tabs>
  );
}
