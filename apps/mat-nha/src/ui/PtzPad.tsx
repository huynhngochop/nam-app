import React, { useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, useTheme } from '@nam/ui';
import type { PtzDir } from '../connectors/cloud/common';

/** Bàn xoay camera: giữ để xoay, nhả để dừng. Không gửi lệnh trùng khi đang giữ. */
export function PtzPad({ onStart, onStop }: { onStart: (d: PtzDir) => void; onStop: () => void }) {
  const { c } = useTheme();
  const busy = useRef(false);
  const btn = (dir: PtzDir, icon: React.ComponentProps<typeof Icon>['name'], style: object, label: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPressIn={() => {
        if (busy.current) return;
        busy.current = true;
        onStart(dir);
      }}
      onPressOut={() => {
        busy.current = false;
        onStop();
      }}
      hitSlop={6}
      style={[styles.btn, style]}
    >
      <Icon name={icon} size={22} color={c.ink} />
    </Pressable>
  );
  return (
    <View style={[styles.pad, { backgroundColor: c.surface2 }]}>
      {btn('up', 'chevron-up', { left: 44, top: 0 }, 'Xoay lên')}
      {btn('down', 'chevron-down', { left: 44, bottom: 0 }, 'Xoay xuống')}
      {btn('left', 'chevron-left', { left: 0, top: 44 }, 'Xoay trái')}
      {btn('right', 'chevron-right', { right: 0, top: 44 }, 'Xoay phải')}
      <View style={[styles.knob, { backgroundColor: c.a }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { width: 132, height: 132, borderRadius: 66 },
  btn: { position: 'absolute', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  knob: { position: 'absolute', left: 46, top: 46, width: 40, height: 40, borderRadius: 20 },
});
