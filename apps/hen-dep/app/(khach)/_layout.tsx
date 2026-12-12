import React, { useEffect } from 'react';
import { Tabs } from 'expo-router';
import { Icon, useAdaptiveTabOptions } from '@nam/ui';
import { TabBarWithAd } from '../../src/adBar';
import { refreshAll } from '../../src/khach/api';
import { checkTodayAlerts } from '../../src/khach/notify';
import { purgeOldPhotos } from '../../src/khach/journal';

/** Giao diện khách: Lịch hẹn, Tiệm, Thẻ thành viên, Sổ làm đẹp. Quảng cáo cố định ngay trên thanh menu. */
export default function KhachTabs() {
  const opts = useAdaptiveTabOptions();
  useEffect(() => {
    refreshAll()
      .then(() => checkTodayAlerts())
      .catch(() => {});
    purgeOldPhotos();
  }, []);
  return (
    <Tabs screenOptions={opts} tabBar={(p) => <TabBarWithAd {...p} />}>
      <Tabs.Screen
        name="hen"
        options={{ title: 'Lịch hẹn', tabBarIcon: ({ color }) => <Icon name="calendar" color={color} size={22} /> }}
      />
      <Tabs.Screen
        name="tiem"
        options={{ title: 'Tiệm', tabBarIcon: ({ color }) => <Icon name="map-pin" color={color} size={22} /> }}
      />
      <Tabs.Screen
        name="the"
        options={{ title: 'Thẻ', tabBarIcon: ({ color }) => <Icon name="award" color={color} size={22} /> }}
      />
      <Tabs.Screen
        name="so"
        options={{ title: 'Sổ đẹp', tabBarIcon: ({ color }) => <Icon name="book-open" color={color} size={22} /> }}
      />
    </Tabs>
  );
}
