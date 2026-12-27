/**
 * Thanh công cụ dưới timeline: một dải cuộn ngang các nút có biểu tượng và tên. Nút "quay lại" bên trái khi đang ở
 * thanh con hoặc đang chọn một thứ. Cuộn về đầu mỗi khi đổi thanh (`resetKey`).
 */
import React, { memo, useLayoutEffect, useRef } from 'react';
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

/**
 * Bỏ qua cú bấm trong khoảng này sau khi đổi thanh. Bảng đóng và chọn thứ mới (ví dụ bản thu giọng tự dừng ở cuối
 * video rồi được chọn) làm thanh đổi ngay dưới ngón tay: cú bấm "Dừng" đến trễ rơi vào nút Xoá của rãnh vừa thêm.
 */
export const TOOLBAR_SETTLE_MS = 500;

const ToolItem = memo(function ToolItem({
  tool,
  onBeforePress,
  settling,
}: {
  tool: Tool;
  onBeforePress?: () => void;
  settling: () => boolean;
}) {
  const { c } = useTheme();
  const color = tool.disabled ? c.line : tool.active ? c.a : c.ink;
  return (
    <Pressable
      onPress={() => {
        if (settling()) return;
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
  const changedAt = useRef(0);
  useLayoutEffect(() => {
    changedAt.current = Date.now();
    ref.current?.scrollTo({ x: 0, animated: false });
  }, [resetKey]);
  const settling = useRef(() => Date.now() - changedAt.current < TOOLBAR_SETTLE_MS).current;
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
          <ToolItem key={x.key} tool={x} onBeforePress={onBeforePress} settling={settling} />
        ))}
      </ScrollView>
    </View>
  );
}
