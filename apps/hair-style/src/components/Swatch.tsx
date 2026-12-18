import React, { memo } from 'react';
import { Pressable, View } from 'react-native';
import { Icon, T, useTheme } from '@nam/ui';
import type { HairColor } from '../data/colors';

/** Ô màu tóc: tròn, có viền khi đang chọn, tên bên dưới. */
export const Swatch = memo(function Swatch({
  color,
  selected,
  onPress,
  size = 44,
  note,
}: {
  color: HairColor;
  selected?: boolean;
  onPress?: () => void;
  size?: number;
  note?: string;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={color.name}
      style={{ alignItems: 'center', width: size + 28, gap: 4 }}
    >
      <View
        style={{
          width: size + 8,
          height: size + 8,
          borderRadius: (size + 8) / 2,
          borderWidth: 2,
          borderColor: selected ? c.a : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: color.hex,
            borderWidth: 1,
            borderColor: c.line,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {selected ? <Icon name="check" size={18} color={color.level >= 7 ? '#2a211b' : '#ffffff'} /> : null}
        </View>
      </View>
      <T v="micro" center numberOfLines={2}>
        {color.name}
      </T>
      {note ? (
        <T v="micro" muted center numberOfLines={1}>
          {note}
        </T>
      ) : null}
    </Pressable>
  );
});
