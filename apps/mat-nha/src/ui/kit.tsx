/**
 * Thành phần giao diện riêng của Mắt Nhà (canvas "App xem camera đa hãng", bản 27/12/2026):
 * thẻ nổi bật xanh đêm, thẻ cảnh báo hổ phách, nhãn trạng thái, ô biểu tượng, chuyển chế độ an ninh.
 * Màu nền chung lấy từ bảng `mn` trong @nam/ui; màu riêng ở đây theo sáng/tối.
 */
import React, { type ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon, T, useTheme } from '@nam/ui';

type IconName = React.ComponentProps<typeof Icon>['name'];
export type Tone = 'info' | 'warn' | 'ok' | 'danger' | 'muted';

export function useTones() {
  const { scheme, c } = useTheme();
  const dark = scheme === 'dark';
  return {
    heroBg: dark ? '#0f1b2e' : '#eaf1fe',
    heroLine: dark ? '#1d3456' : '#c9dafa',
    heroSub: dark ? '#a9b8cc' : '#3d4f66',
    heroInset: dark ? '#0a1322' : '#dbe6fb',
    warnBg: dark ? '#1a160e' : '#fff6e6',
    warnLine: dark ? '#3a2e14' : '#f2d9a6',
    warnSub: dark ? '#c9b48a' : '#7a5a1c',
    live: '#ff5d5d',
    tone: (t: Tone) =>
      ({
        info: { bg: c.at, ink: dark ? '#b9d2ff' : '#1d4fb8' },
        warn: { bg: dark ? '#3a2a0e' : '#fde9c4', ink: dark ? '#ffc56b' : '#8a5a00' },
        ok: { bg: dark ? '#123a2a' : '#d8f5e7', ink: dark ? '#6ee7b7' : '#0f6b45' },
        danger: { bg: dark ? '#2a1416' : '#fde2e2', ink: dark ? '#ff8a8a' : '#b42318' },
        muted: { bg: c.surface2, ink: c.inkMuted },
      })[t],
  };
}

/** Thẻ lớn: xanh đêm (info) cho trạng thái/quét, hổ phách (warn) cho Pro và camera chưa cài. */
export function HeroCard({
  children,
  tone = 'info',
  onPress,
  label,
  style,
}: {
  children: ReactNode;
  tone?: 'info' | 'warn';
  onPress?: () => void;
  label?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTones();
  const box: ViewStyle = {
    padding: 16,
    borderRadius: 22,
    borderWidth: 1,
    gap: 14,
    overflow: 'hidden',
    backgroundColor: tone === 'info' ? t.heroBg : t.warnBg,
    borderColor: tone === 'info' ? t.heroLine : t.warnLine,
  };
  if (!onPress) return <View style={[box, style]}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [box, pressed && { opacity: 0.85 }, style]}
    >
      {children}
    </Pressable>
  );
}

/** Ô vuông bo tròn chứa biểu tượng hoặc chữ viết tắt hãng. */
export function IconTile({
  icon,
  text,
  tone = 'info',
  size = 40,
  solid,
}: {
  icon?: IconName;
  text?: string;
  tone?: Tone;
  size?: number;
  /** Nền xanh đặc, chữ trắng (biểu tượng chính của thẻ). */
  solid?: boolean;
}) {
  const t = useTones();
  const { bg, ink } = solid ? { bg: '#2d6bea', ink: '#ffffff' } : t.tone(tone);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.32,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {icon ? <Icon name={icon} size={size * 0.5} color={ink} /> : null}
      {text ? (
        <T v="caption" weight="bold" style={{ color: ink, fontSize: size * 0.3 }}>
          {text}
        </T>
      ) : null}
    </View>
  );
}

/** Nhãn nhỏ: ONVIF, Chưa kích hoạt, Người… */
export function Pill({ label, tone = 'info' }: { label: string; tone?: Tone }) {
  const { bg, ink } = useTones().tone(tone);
  return (
    <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: bg }}>
      <T v="caption" weight="bold" style={{ color: ink, fontSize: 11 }}>
        {label}
      </T>
    </View>
  );
}

/** Nút nhỏ hình viên thuốc trong hàng danh sách. */
export function PillButton({
  title,
  onPress,
  kind = 'primary',
  disabled,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'light' | 'ghost' | 'warn';
  disabled?: boolean;
}) {
  const { c } = useTheme();
  const map = {
    primary: { bg: '#2d6bea', ink: '#ffffff' },
    light: { bg: c.ink, ink: c.bg },
    ghost: { bg: c.surface2, ink: c.ink },
    warn: { bg: '#ffb547', ink: '#1a1205' },
  }[kind];
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      hitSlop={4}
      style={({ pressed }) => ({
        minHeight: 36,
        paddingHorizontal: 14,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: map.bg,
        opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
      })}
    >
      <T v="caption" weight="bold" style={{ color: map.ink, fontSize: 13 }}>
        {title}
      </T>
    </Pressable>
  );
}

/** Danh sách liền trong một thẻ bo tròn, các hàng cách nhau bằng đường mảnh. */
export function ListCard({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View
      style={{ borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, overflow: 'hidden' }}
    >
      {items.map((ch, i) => (
        <View key={i} style={i ? { borderTopWidth: 1, borderTopColor: c.line } : undefined}>
          {ch}
        </View>
      ))}
    </View>
  );
}

/** Một hàng: ô biểu tượng, tên + dòng phụ, phần bên phải. */
export function KitRow({
  left,
  title,
  sub,
  right,
  onPress,
}: {
  left?: ReactNode;
  title: string;
  sub?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
}) {
  const body = (
    <View
      style={{
        minHeight: 64,
        paddingHorizontal: 12,
        paddingVertical: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
      }}
    >
      {left}
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <T weight="semibold" numberOfLines={1}>
          {title}
        </T>
        {typeof sub === 'string' ? (
          <T v="caption" muted numberOfLines={2}>
            {sub}
          </T>
        ) : (
          sub
        )}
      </View>
      {right}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title}>
      {body}
    </Pressable>
  );
}

const MODES = [
  { key: 'home', label: 'Ở nhà' },
  { key: 'away', label: 'Vắng nhà' },
  { key: 'sleep', label: 'Đi ngủ' },
] as const;

/** Chuyển chế độ an ninh trong thẻ trạng thái. */
export function ModeSwitch({
  value,
  onChange,
}: {
  value: (typeof MODES)[number]['key'];
  onChange: (v: (typeof MODES)[number]['key']) => void;
}) {
  const t = useTones();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Chế độ an ninh"
      style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 14, backgroundColor: t.heroInset }}
    >
      {MODES.map((m) => {
        const on = m.key === value;
        return (
          <Pressable
            key={m.key}
            onPress={() => onChange(m.key)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={{
              flex: 1,
              minHeight: 40,
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on ? '#2d6bea' : 'transparent',
            }}
          >
            <T v="caption" weight={on ? 'bold' : 'medium'} style={{ color: on ? '#ffffff' : t.heroSub, fontSize: 13 }}>
              {m.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}
