import React from 'react';
import { Tabs } from 'expo-router';
import { Icon, useAdaptiveTabOptions } from '@nam/ui';
import { useHen } from '../../src/store';
import { TabBarWithAd } from '../../src/adBar';

/** Nhân viên chỉ thấy Lịch và Khách. Quảng cáo cố định trên thanh menu, ẩn khi tiệm đã trả phí. */
export default function TabsLayout() {
  const opts = useAdaptiveTabOptions();
  const isStaff = useHen((s) => s.auth?.role === 'staff');
  const paid = useHen((s) => s.plan.code !== 'trial');
  return (
    <Tabs screenOptions={opts} tabBar={(p) => <TabBarWithAd {...p} hidden={paid} />}>
      <Tabs.Screen
        name="calendar"
        options={{ title: 'Lịch', tabBarIcon: ({ color }) => <Icon name="calendar" color={color} size={22} /> }}
      />
      <Tabs.Screen
        name="customers"
        options={{ title: 'Khách', tabBarIcon: ({ color }) => <Icon name="users" color={color} size={22} /> }}
      />
      <Tabs.Screen
        name="revenue"
        options={{
          title: 'Doanh thu',
          href: isStaff ? null : undefined,
          tabBarIcon: ({ color }) => <Icon name="bar-chart-2" color={color} size={22} />,
        }}
      />
      <Tabs.Screen
        name="shop"
        options={{
          title: 'Tiệm',
          href: isStaff ? null : undefined,
          tabBarIcon: ({ color }) => <Icon name="shopping-bag" color={color} size={22} />,
        }}
      />
    </Tabs>
  );
}
