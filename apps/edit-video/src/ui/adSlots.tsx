/**
 * Vị trí quảng cáo theo quy tắc chung cho mọi app (29/11/2026): một banner, cố định, không cuộn theo nội dung,
 * không chèn vào giữa danh sách.
 * - Màn có thanh menu dưới: banner ngay trên thanh menu (`TabBarWithAd`, tải một lần cho cả cụm tab).
 * - Màn không có thanh menu dưới: banner dưới cùng màn hình (`BottomAd`), trên vùng thanh cử chỉ.
 * Ẩn khi đã mua bản không quảng cáo (`AdBanner` tự kiểm tra).
 */
import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
// expo-router dựng thanh tab bằng thư viện này (luôn có sẵn cùng expo-router)
import { BottomTabBar, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { AdBanner, useAdsVisible } from '@nam/ads';
import { useTheme } from '@nam/ui';

export function TabBarWithAd(props: BottomTabBarProps) {
  const { c } = useTheme();
  const route = props.state.routes[props.state.index];
  const pos = props.descriptors[route.key]?.options.tabBarPosition;
  // Tablet / máy gập mở ngang: thanh tab dọc bên trái, không chèn banner để khỏi che nội dung
  if (pos === 'left' || pos === 'right') return <BottomTabBar {...props} />;
  return (
    <View style={{ backgroundColor: c.surface }}>
      <AdBanner />
      <BottomTabBar {...props} />
    </View>
  );
}

/** Banner dưới cùng màn hình cho màn không có thanh menu dưới. Đặt sau nội dung cuộn, ngoài ScrollView. */
export function BottomAd() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const visible = useAdsVisible();
  if (!visible) return null;
  return (
    <View style={{ backgroundColor: c.surface, paddingBottom: insets.bottom }}>
      <AdBanner />
    </View>
  );
}
