import React, { memo } from 'react';
import { Image } from 'react-native';
import Svg, { Ellipse, Path, Rect } from 'react-native-svg';
import { useTheme } from '@nam/ui';
import { SILHOUETTES } from '../data/silhouettes';
import type { HairStyle } from '../data/styles';
import { HAIR_ASSETS } from '../data/assets';
import { HAIR3D } from '../data/hair3d';

const SKIN = '#e7c3a5';

/** Ảnh nhỏ của mẫu tóc thật nếu có, không thì hình minh hoạ vector (vài trăm byte mỗi kiểu). */
export const StyleThumb = memo(function StyleThumb({
  style,
  size = 96,
  hair,
}: {
  style: HairStyle;
  size?: number;
  hair?: string;
}) {
  const { c } = useTheme();
  const real = HAIR_ASSETS[style.id] ?? HAIR3D[style.id];
  if (real)
    return (
      <Image
        source={real.thumb}
        style={{ width: size, height: size }}
        accessibilityLabel={style.name}
        fadeDuration={0}
      />
    );
  const sil = SILHOUETTES[style.silhouette];
  const fill = hair ?? '#3a2a20';
  return (
    <Svg width={size} height={size} viewBox="170 110 660 760" accessibilityLabel={style.name}>
      <Rect x={170} y={110} width={660} height={760} fill={c.surface2} />
      {sil.back ? <Path d={sil.back} fill={fill} /> : null}
      <Rect x={440} y={760} width={120} height={110} fill={SKIN} />
      <Ellipse cx={500} cy={548} rx={165} ry={258} fill={SKIN} />
      <Path d={sil.front} fill={fill} />
    </Svg>
  );
});
