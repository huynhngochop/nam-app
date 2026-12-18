import React, { useState } from 'react';
import { View } from 'react-native';
import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';
import { T } from '@nam/ui';
import { useAdsVisible } from './state';
import { requestOptions, unitId } from './units';

/**
 * Khung quảng cáo vừa 300×250 (MREC) có nhãn "Quảng cáo". Dùng ở màn chờ (ví dụ lúc xuất video), không đặt cạnh nút
 * bấm. Không có quảng cáo hay lỗi mạng thì thu gọn hẳn.
 */
export function AdMediumRect({ onShown }: { onShown?: () => void }) {
  const visible = useAdsVisible();
  const [state, setState] = useState<'loading' | 'shown' | 'failed'>('loading');
  const unit = unitId('mrec');
  if (!visible || state === 'failed' || !unit) return null;
  return (
    <View style={{ alignItems: 'center', gap: 4 }} accessibilityLabel="Quảng cáo">
      {state === 'shown' ? (
        <T v="caption" muted>
          Quảng cáo
        </T>
      ) : null}
      <BannerAd
        unitId={unit}
        size={BannerAdSize.MEDIUM_RECTANGLE}
        requestOptions={requestOptions()}
        onAdLoaded={() => {
          setState('shown');
          onShown?.();
        }}
        onAdFailedToLoad={() => setState('failed')}
      />
    </View>
  );
}
