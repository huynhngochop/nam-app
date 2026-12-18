/**
 * Thanh công cụ dưới timeline: một dải cuộn ngang các nút có biểu tượng và tên. Nút "quay lại" bên trái khi đang ở
 * thanh con hoặc đang chọn một thứ. Cuộn về đầu mỗi khi đổi thanh (`resetKey`).
 */
import React, { memo, useEffect, useRef } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Icon, T, useTheme } from '@nam/ui';
import type { IconName } from '@nam/ui';

export type Tool = {
  key: string;
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Đang bật (ví dụ đoạn đã có hiệu ứng): tô màu nhấn. */
  active?: boolean;
};

const ToolItem = memo(function ToolItem({ tool, onBeforePress }: { tool: Tool; onBeforePress?: () => void }) {
  const { c } = useTheme();
  const color = tool.disabled ? c.line : tool.active ? c.a : c.ink;
  return (
    <Pressable
      onPress={() => {
        onBeforePress?.();
        tool.onPress();
      }}
      disabled={tool.disabled}
      accessibilityRole="button"
      accessibilityLabel={tool.label}
      accessibilityState={{ disabled: tool.disabled, selected: tool.active }}
      style={({ pressed }) => ({
        width: 66,
        minHeight: 60,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Icon name={tool.icon} size={22} color={color} />
      <T v="caption" color={color} numberOfLines={1} style={{ fontSize: 11 }}>
        {tool.label}
      </T>
    </Pressable>
  );
});

export function EditorToolbar({
  tools,
  back,
  onBeforePress,
  resetKey,
}: {
  tools: Tool[];
  back: { icon: IconName; label: string; onPress: () => void } | null;
  onBeforePress?: () => void;
  resetKey: string;
}) {
  const { c } = useTheme();
  const ref = useRef<ScrollView>(null);
  useEffect(() => {
    ref.current?.scrollTo({ x: 0, animated: false });
  }, [resetKey]);
  return (
    <View
      style={{
        borderTopWidth: 1,
        borderColor: c.line,
        backgroundColor: c.surface,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      {back ? (
        <Pressable
          onPress={back.onPress}
          accessibilityRole="button"
          accessibilityLabel={back.label}
          style={{
            width: 46,
            height: 64,
            alignItems: 'center',
            justifyContent: 'center',
            borderRightWidth: 1,
            borderColor: c.line,
          }}
        >
          <Icon name={back.icon} size={22} color={c.ink} />
        </Pressable>
      ) : null}
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 4 }}
      >
        {tools.map((x) => (
          <ToolItem key={x.key} tool={x} onBeforePress={onBeforePress} />
        ))}
      </ScrollView>
    </View>
  );
}
