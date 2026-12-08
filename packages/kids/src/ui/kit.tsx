/**
 * Bộ khối giao diện cho trẻ: chữ to, nút to (≥ 64 px), viền dưới đậm như khối đồ chơi.
 * Mọi nút có nhãn cho trình đọc màn hình.
 */
import React, { ReactNode } from 'react';
import { Pressable, ScrollView, StyleProp, Text, TextStyle, View, ViewStyle } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
// Nhập thẳng từng tệp của @nam/ui: lối vào chung của @nam/ui có kèm thư viện quảng cáo, app trẻ em không dùng.
import { fonts } from '@nam/ui/src/tokens';
import { useKids, type KidColors } from '../config';
import { useKid } from '../store';
import type { Line } from '../content/types';
import { say } from '../speech';
import { Mascot } from './art';

type Variant = 'hero' | 'h1' | 'h2' | 'body' | 'small' | 'tiny';
const SIZES: Record<Variant, TextStyle> = {
  hero: { fontSize: 40, lineHeight: 46, fontFamily: fonts.bold },
  h1: { fontSize: 28, lineHeight: 34, fontFamily: fonts.bold },
  h2: { fontSize: 21, lineHeight: 27, fontFamily: fonts.bold },
  body: { fontSize: 17, lineHeight: 24, fontFamily: fonts.semibold },
  small: { fontSize: 14, lineHeight: 19, fontFamily: fonts.semibold },
  tiny: { fontSize: 12, lineHeight: 16, fontFamily: fonts.semibold },
};

export function KText({
  v = 'body',
  color,
  muted,
  center,
  style,
  children,
  lines,
}: {
  v?: Variant;
  color?: string;
  muted?: boolean;
  center?: boolean;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
  lines?: number;
}) {
  const { c } = useKids();
  return (
    <Text
      numberOfLines={lines}
      style={[SIZES[v], { color: color ?? (muted ? c.muted : c.ink), textAlign: center ? 'center' : undefined }, style]}
    >
      {children}
    </Text>
  );
}

export type Tone = 'accent' | 'warm' | 'sun' | 'green' | 'white' | 'soft';
export function toneColors(c: KidColors, tone: Tone): { bg: string; edge: string; fg: string } {
  switch (tone) {
    case 'accent':
      return { bg: c.accent, edge: c.accentDark, fg: '#FFFFFF' };
    case 'warm':
      return { bg: c.warm, edge: c.warmDark, fg: '#FFFFFF' };
    case 'sun':
      return { bg: c.sun, edge: c.sunDark, fg: c.ink };
    case 'green':
      return { bg: c.green, edge: c.greenDark, fg: '#FFFFFF' };
    case 'soft':
      return { bg: c.soft, edge: c.line, fg: c.ink };
    default:
      return { bg: '#FFFFFF', edge: c.line, fg: c.ink };
  }
}

export function BigButton({
  label,
  onPress,
  tone = 'accent',
  icon,
  disabled,
  style,
  small,
}: {
  label: string;
  onPress: () => void;
  tone?: Tone;
  icon?: React.ComponentProps<typeof Feather>['name'];
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const { c } = useKids();
  const t = toneColors(c, tone);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        {
          minHeight: small ? 52 : 68,
          paddingHorizontal: 18,
          borderRadius: small ? 20 : 26,
          backgroundColor: t.bg,
          borderBottomWidth: pressed ? 2 : 6,
          borderBottomColor: t.edge,
          marginTop: pressed ? 4 : 0,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
    >
      {icon ? <Feather name={icon} size={small ? 22 : 26} color={t.fg} /> : null}
      <KText v={small ? 'body' : 'h2'} color={t.fg} center>
        {label}
      </KText>
    </Pressable>
  );
}

export function RoundButton({
  icon,
  label,
  onPress,
  tone = 'white',
  size = 64,
}: {
  icon: React.ComponentProps<typeof Feather>['name'];
  label: string;
  onPress: () => void;
  tone?: Tone;
  size?: number;
}) {
  const { c } = useKids();
  const t = toneColors(c, tone);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size * 0.34,
        backgroundColor: t.bg,
        borderBottomWidth: pressed ? 2 : 5,
        borderBottomColor: t.edge,
        alignItems: 'center',
        justifyContent: 'center',
      })}
    >
      <Feather name={icon} size={size * 0.44} color={t.fg} />
    </Pressable>
  );
}

/**
 * Khung màn hình. `standalone`: màn không có menu dưới, chừa vùng an toàn ở đáy (thanh điều hướng của máy).
 * App trẻ em không có quảng cáo.
 */
export function KScreen({
  children,
  bg,
  scroll,
  standalone,
  pad = true,
}: {
  children: ReactNode;
  bg?: string;
  scroll?: boolean;
  standalone?: boolean;
  pad?: boolean;
}) {
  const { c } = useKids();
  const inner = pad ? { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, gap: 16 } : undefined;
  return (
    <SafeAreaView edges={standalone ? ['top', 'bottom'] : ['top']} style={{ flex: 1, backgroundColor: bg ?? c.bg }}>
      {scroll ? (
        <ScrollView contentContainerStyle={inner} showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, inner]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

/** Nút bánh răng góc trên bên phải các tab: mở Cài đặt (qua cổng phụ huynh). */
export function SettingsGear() {
  return (
    <RoundButton icon="settings" label="Cài đặt, dành cho bố mẹ" size={48} onPress={() => router.push('/settings')} />
  );
}

export function TopBar({ title, right, onBack }: { title?: string; right?: ReactNode; onBack?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 }}>
      <RoundButton
        icon="chevron-left"
        label="Quay lại"
        size={52}
        onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))}
      />
      <View style={{ flex: 1 }}>
        {title ? (
          <KText v="h2" lines={1}>
            {title}
          </KText>
        ) : null}
      </View>
      {right}
    </View>
  );
}

/** Lời linh vật: câu ngoại ngữ (chạm để nghe) + romaji + nghĩa Việt. */
export function Bubble({ line, showText = true }: { line: Line; showText?: boolean }) {
  const cfg = useKids();
  const { c } = cfg;
  const romaji = useKid((s) => s.romaji);
  const showVi = useKid((s) => s.showVi);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
      <Mascot kind={cfg.mascot} size={70} />
      <Pressable
        onPress={() => say(line.text, cfg.ttsLang)}
        accessibilityRole="button"
        accessibilityLabel={`Nghe: ${line.text}`}
        style={{
          flex: 1,
          backgroundColor: c.card,
          borderRadius: 22,
          borderBottomLeftRadius: 6,
          padding: 14,
          borderBottomWidth: 4,
          borderBottomColor: c.line,
        }}
      >
        {showText ? <KText v="h2">{line.text}</KText> : <Feather name="volume-2" size={28} color={c.accent} />}
        {showText && romaji && line.romaji ? (
          <KText v="small" color={c.accent}>
            {line.romaji}
          </KText>
        ) : null}
        {showVi ? <KText muted>{line.vi}</KText> : null}
      </Pressable>
    </View>
  );
}

export function Pill({ label, tone = 'sun' }: { label: string; tone?: Tone }) {
  const { c } = useKids();
  const t = toneColors(c, tone);
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        backgroundColor: t.bg,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 5,
      }}
    >
      <KText v="small" color={t.fg}>
        {label}
      </KText>
    </View>
  );
}

export function Card({
  children,
  onPress,
  bg,
  style,
  label,
}: {
  children: ReactNode;
  onPress?: () => void;
  bg?: string;
  style?: StyleProp<ViewStyle>;
  label?: string;
}) {
  const { c } = useKids();
  const box: ViewStyle = {
    backgroundColor: bg ?? c.card,
    borderRadius: 24,
    padding: 14,
    borderBottomWidth: 5,
    borderBottomColor: c.line,
  };
  if (!onPress) return <View style={[box, style]}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [box, { opacity: pressed ? 0.85 : 1 }, style]}
    >
      {children}
    </Pressable>
  );
}

/** Ổ khoá nhỏ đặt trên thẻ truyện Pro. */
export function LockBadge() {
  const { c } = useKids();
  return (
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: c.sun,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Feather name="lock" size={20} color={c.ink} />
    </View>
  );
}
