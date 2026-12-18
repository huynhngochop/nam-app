import React from 'react';
import { Tabs } from 'expo-router';
import { Icon, useAdaptiveTabOptions } from '@nam/ui';
import { TabBarWithAd } from '../../src/ui/adSlots';
import { t } from '../../src/i18n';
import { ai } from '../../src/i18n/ai';

/** Bốn tab dưới; banner quảng cáo cố định ngay trên thanh menu (quy tắc chung của các app). */
export default function TabsLayout() {
  const opts = useAdaptiveTabOptions();
  const icon = (name: React.ComponentProps<typeof Icon>['name']) =>
    function TabIcon({ color }: { color: string }) {
      return <Icon name={name} color={color} size={22} />;
    };
  return (
    <Tabs screenOptions={opts} backBehavior="history" tabBar={(p) => <TabBarWithAd {...p} />}>
      <Tabs.Screen name="home" options={{ title: t.tabs.home, tabBarIcon: icon('home') }} />
      <Tabs.Screen name="templates" options={{ title: t.tabs.templates, tabBarIcon: icon('layers') }} />
      <Tabs.Screen name="ai" options={{ title: ai.tab, tabBarIcon: icon('zap') }} />
      <Tabs.Screen name="projects" options={{ title: t.tabs.projects, tabBarIcon: icon('folder') }} />
    </Tabs>
  );
}
