/**
 * Quảng cáo theo quy tắc chung: một banner cố định, không cuộn theo nội dung, không chèn giữa danh sách.
 * - Màn có thanh menu dưới: ngay trên thanh menu (tải một lần cho cả cụm tab).
 * - Màn không có thanh menu dưới: dưới cùng màn hình.
 * Phía khách luôn hiện. Phía tiệm hiện khi chưa trả phí.
 */
import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
// expo-router dựng thanh tab bằng thư viện này (luôn có sẵn cùng expo-router)
import { BottomTabBar, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { AdBanner, useTheme } from '@nam/ui';

export function TabBarWithAd({ hidden, ...props }: BottomTabBarProps & { hidden?: boolean }) {
  const { c } = useTheme();
  const route = props.state.routes[props.state.index];
  const pos = props.descriptors[route.key]?.options.tabBarPosition;
  // Tablet / máy gập mở ngang: thanh tab dọc bên trái, không chèn banner để khỏi che nội dung
  if (hidden || pos === 'left' || pos === 'right') return <BottomTabBar {...props} />;
  return (
    <View style={{ backgroundColor: c.surface }}>
      <AdBanner />
      <BottomTabBar {...props} />
    </View>
  );
}

/** Banner dưới cùng cho màn không có thanh menu dưới. Đặt ngoài vùng cuộn. */
export function BottomAd({ hidden }: { hidden?: boolean }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  if (hidden) return null;
  return (
    <View style={{ backgroundColor: c.surface, paddingBottom: insets.bottom }}>
      <AdBanner />
    </View>
  );
}
