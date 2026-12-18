import React from 'react';
import { Text, View, type TextProps } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useFonts } from 'expo-font';
import { Icon, type IconName, useTheme } from '@nam/ui';

/**
 * Bản sắc thị giác của Khỏe Lại (vòng redesign 18/12):
 * - Tiêu đề lớn dùng phông có chân Lora (chỉ 1 độ đậm, ~134 KB) cho cảm giác sách thuốc truyền thống.
 * - Mỗi nhóm bệnh có màu và biểu tượng riêng, dùng nhất quán ở danh mục, lộ trình, thẻ bệnh.
 */
const LORA = require('@expo-google-fonts/lora/700Bold/Lora_700Bold.ttf');
export const SERIF = 'Lora_700Bold';

/** Nạp Lora; chưa nạp xong thì tiêu đề dùng tạm phông hệ thống (không chặn màn đầu). */
export function useSerif() {
  useFonts({ [SERIF]: LORA });
}

export function Title({ size = 30, color, style, ...rest }: TextProps & { size?: number; color?: string }) {
  const { c } = useTheme();
  return (
    <Text
      accessibilityRole="header"
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[{ fontFamily: SERIF, fontSize: size, lineHeight: Math.round(size * 1.22), color: color ?? c.ink }, style]}
    />
  );
}

/** Màu nhóm: `tint` nền nhạt (sáng), `ink` chữ/biểu tượng trên nền nhạt (đủ tương phản 4.5:1), `deep` nền đậm. */
type GroupStyle = { icon: IconName; tint: string; ink: string; deep: string };
const G = (icon: IconName, tint: string, ink: string, deep: string): GroupStyle => ({ icon, tint, ink, deep });

export const GROUP_STYLE: Record<string, GroupStyle> = {
  'Cổ – gáy': G('user', '#e6efe0', '#3b6b33', '#3b6b33'),
  'Lưng trên & tư thế': G('align-center', '#e3ecef', '#2f5b6b', '#2f5b6b'),
  'Thắt lưng': G('activity', '#f4e4d3', '#8a4a17', '#8a4a17'),
  Vai: G('maximize-2', '#e8e4f1', '#5a4785', '#5a4785'),
  'Khuỷu – cổ tay – bàn tay': G('pen-tool', '#f1e6d8', '#7a5326', '#7a5326'),
  'Hông – háng – mông': G('git-merge', '#f3e1e0', '#8c3a32', '#8c3a32'),
  Gối: G('git-commit', '#e4eadf', '#4d6a2d', '#4d6a2d'),
  'Cổ chân – bàn chân': G('navigation', '#e0ebea', '#2e6560', '#2e6560'),
  'Thần kinh': G('zap', '#ece3f0', '#6a3f7a', '#6a3f7a'),
  'Tim mạch – hô hấp': G('heart', '#f6e0dd', '#9a2f25', '#9a2f25'),
  'Chuyển hóa – xương': G('droplet', '#e1e8f2', '#34537c', '#34537c'),
  'Người cao tuổi': G('sun', '#f5ead2', '#7a5a0e', '#7a5a0e'),
  'Sàn chậu & phụ nữ': G('circle', '#f4e2ea', '#86385b', '#86385b'),
  'Hàm – mặt – đầu': G('smile', '#ebe6dc', '#5e5236', '#5e5236'),
  'Thể thao & cơ bắp': G('wind', '#dfece6', '#2c6448', '#2c6448'),
  'Sau phẫu thuật & bệnh mạn': G('plus-square', '#e6e9ee', '#3e4b5e', '#3e4b5e'),
  'Thư giãn & giấc ngủ': G('moon', '#e4e2f1', '#46407a', '#46407a'),
};
const FALLBACK = G('circle', '#e7eed9', '#3b6b33', '#3b6b33');

export function useGroupStyle(group: string) {
  const { scheme, c } = useTheme();
  const g = GROUP_STYLE[group] ?? FALLBACK;
  // Giao diện tối: nền là màu nhóm rất đậm pha nền, chữ sáng.
  return scheme === 'dark' ? { ...g, tint: c.surface2, ink: '#e8dccb', deep: g.deep } : g;
}

/** Huy hiệu tròn mang biểu tượng nhóm. */
export function GroupBadge({ group, size = 40 }: { group: string; size?: number }) {
  const g = useGroupStyle(group);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: g.tint,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={g.icon} size={size * 0.48} color={g.ink} />
    </View>
  );
}

/** Màu thang đau 0–10: xanh → hổ phách → đỏ (khác nhau cả độ sáng, không chỉ màu). */
export function painColor(n: number) {
  if (n <= 3) return '#3b6b33';
  if (n <= 6) return '#b54708';
  return '#b42318';
}

/** Vòng tiến độ (đếm lần, đếm giây): số lớn ở giữa, nhãn nhỏ bên dưới. */
export function Ring({
  value,
  size = 76,
  label,
  sub,
  color,
  track,
}: {
  value: number;
  size?: number;
  label: string;
  sub: string;
  color: string;
  track: string;
}) {
  const { c } = useTheme();
  const r = (size - 10) / 2;
  const len = 2 * Math.PI * r;
  return (
    <View
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessibilityLabel={`${label} ${sub}`}
    >
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={7} fill={c.surface} />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={7}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${len} ${len}`}
          strokeDashoffset={len * (1 - Math.max(0, Math.min(1, value)))}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text style={{ fontFamily: SERIF, fontSize: size * 0.26, color: c.ink }}>{label}</Text>
      <Text style={{ fontSize: 11, color: c.inkMuted, marginTop: -2 }}>{sub}</Text>
    </View>
  );
}
