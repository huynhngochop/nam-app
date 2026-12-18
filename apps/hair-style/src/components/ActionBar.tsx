import React, { type ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAdsVisible } from '@nam/ads';
import { useLayout, useTheme } from '@nam/ui';

/** Thanh nút cố định cuối màn, nằm ngay trên banner quảng cáo (banner lo phần thanh cử chỉ khi đang hiện). */
export function ActionBar({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  const layout = useLayout();
  const insets = useSafeAreaInsets();
  const ads = useAdsVisible();
  return (
    <View
      style={{
        backgroundColor: c.bg,
        borderTopWidth: 1,
        borderTopColor: c.line,
        paddingHorizontal: layout.gutter,
        paddingTop: 12,
        paddingBottom: ads ? 12 : insets.bottom + 12,
        gap: 8,
      }}
    >
      {children}
    </View>
  );
}
