import React from 'react';
import { Tabs } from 'expo-router';
import { Icon, TabBarWithAd, useAdaptiveTabOptions } from '@nam/ui';
import { useNhip } from '../../src/store';

export default function TabsLayout() {
  const opts = useAdaptiveTabOptions();
  const noAds = useNhip((s) => s.isPro);
  return (
    <Tabs screenOptions={opts} tabBar={(p) => <TabBarWithAd {...p} hidden={noAds} />}>
      <Tabs.Screen
        name="timer"
        options={{ title: 'Hẹn giờ', tabBarIcon: ({ color }) => <Icon name="clock" color={color} size={22} /> }}
      />
      <Tabs.Screen
        name="sounds"
        options={{ title: 'Âm thanh', tabBarIcon: ({ color }) => <Icon name="headphones" color={color} size={22} /> }}
      />
      <Tabs.Screen
        name="stats"
        options={{ title: 'Thống kê', tabBarIcon: ({ color }) => <Icon name="bar-chart-2" color={color} size={22} /> }}
      />
      <Tabs.Screen
        name="me"
        options={{ title: 'Tôi', tabBarIcon: ({ color }) => <Icon name="user" color={color} size={22} /> }}
      />
    </Tabs>
  );
}
