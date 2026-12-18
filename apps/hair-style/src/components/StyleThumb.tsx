import React, { memo } from 'react';
import { Image, View } from 'react-native';
import { useTheme } from '@nam/ui';
import type { HairStyle } from '../data/styles';
import { HAIR3D } from '../data/hair3d';

/** Ảnh nhỏ dựng từ mẫu 3D (≈1,5 KB mỗi kiểu, nằm sẵn trong app). */
export const StyleThumb = memo(function StyleThumb({
  style,
  size = 96,
}: {
  style: HairStyle;
  size?: number;
  hair?: string;
}) {
  const { c } = useTheme();
  const e = HAIR3D[style.id];
  if (!e)
    return <View style={{ width: size, height: size, backgroundColor: c.surface2 }} accessibilityLabel={style.name} />;
  return (
    <Image source={e.thumb} style={{ width: size, height: size }} accessibilityLabel={style.name} fadeDuration={0} />
  );
});
