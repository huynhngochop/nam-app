import React, { memo, useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Icon, IconName, T, radius, useTheme } from '@nam/ui';
import type { AspectRatio, MediaKind, Project } from '../editor/model';
import { formatMs, projectMs } from '../editor/ops';
import { engineAvailable, thumbnails } from '../engine';
import type { TemplateCard } from './templateSource';
import { t } from '../i18n';
import { isPremiumTemplate } from '../monetize';

export const ASPECT_RATIO: Record<AspectRatio, number> = {
  '9:16': 9 / 16,
  '16:9': 16 / 9,
  '1:1': 1,
  '4:5': 4 / 5,
  '3:4': 3 / 4,
  '4:3': 4 / 3,
};

/* ------------------------------------------------------------------ Ảnh nhỏ của file */

const thumbCache = new Map<string, string | null>();

/** Ảnh nhỏ cho một ảnh hoặc video. Video: hỏi bộ máy một lần rồi nhớ; chưa có thì hiện biểu tượng phim. */
export function useThumb(uri: string | undefined, kind: MediaKind | undefined): string | null {
  const direct = kind === 'image' ? (uri ?? null) : null;
  const [v, setV] = useState<string | null>(() => direct ?? (uri ? (thumbCache.get(uri) ?? null) : null));
  useEffect(() => {
    if (!uri || kind !== 'video' || thumbCache.has(uri) || !engineAvailable) return;
    let alive = true;
    thumbnails({ uri, timesMs: [500], height: 160 })
      .then((x) => {
        const u = x[0]?.uri ?? null;
        thumbCache.set(uri, u);
        if (alive) setV(u);
      })
      .catch(() => thumbCache.set(uri, null));
    return () => {
      alive = false;
    };
  }, [uri, kind]);
  return direct ?? v;
}

export const MediaThumb = memo(function MediaThumb({
  uri,
  kind,
  size,
  width,
  height,
  rounded = true,
}: {
  uri?: string;
  kind?: MediaKind;
  size?: number;
  width?: number;
  height?: number;
  rounded?: boolean;
}) {
  const { c } = useTheme();
  const src = useThumb(uri, kind);
  const w = width ?? size ?? 48;
  const h = height ?? size ?? 48;
  const box = { width: w, height: h, borderRadius: rounded ? radius.sm : 0, overflow: 'hidden' as const };
  if (src) return <Image source={{ uri: src }} style={[box, { backgroundColor: c.surface2 }]} resizeMode="cover" />;
  return (
    <View style={[box, { backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }]}>
      <Icon name={kind === 'image' ? 'image' : 'film'} size={Math.min(22, h * 0.45)} color={c.inkMuted} />
    </View>
  );
});

/* ------------------------------------------------------------------ Ô mẫu */

/** Ô xem trước tạm của một mẫu: khung đúng tỉ lệ, chia ô theo số ảnh, hai màu chủ đạo. */
export const TemplateTile = memo(function TemplateTile({
  item,
  width,
  onPress,
}: {
  item: TemplateCard;
  width: number;
  onPress: (id: string) => void;
}) {
  const { c } = useTheme();
  const ratio = ASPECT_RATIO[item.aspect];
  // Ô lưới cao tối đa 1,6 lần bề ngang để video ngang và dọc nằm cùng lưới gọn gàng.
  const h = Math.min(width / ratio, width * 1.6);
  const cells = Math.min(item.slotCount, 4);
  return (
    <Pressable
      onPress={() => onPress(item.id)}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}${isPremiumTemplate(item) ? `, ${t.templates.premium}` : ''}, ${t.templates.slots(item.slotCount)}, ${formatMs(item.durationMs)}`}
      style={{ width, gap: 6 }}
    >
      <View
        style={{
          width,
          height: h,
          borderRadius: radius.md,
          overflow: 'hidden',
          backgroundColor: item.colors.bg,
          padding: 6,
          gap: 4,
          justifyContent: 'flex-end',
        }}
      >
        <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          {Array.from({ length: cells }, (_, i) => (
            <View
              key={i}
              style={{
                width: cells === 1 ? '100%' : '48%',
                flexGrow: 1,
                borderRadius: 6,
                backgroundColor: i % 2 ? item.colors.accent : 'rgba(255,255,255,0.28)',
              }}
            />
          ))}
        </View>
        {/* Chữ tiêu đề của mẫu vẽ bằng phông hệ thống: phông thật chỉ nạp khi áp mẫu. */}
        <T v="caption" weight="semibold" numberOfLines={2} color={item.colors.fg}>
          {item.title}
        </T>
        <View
          style={{
            position: 'absolute',
            right: 8,
            top: 8,
            backgroundColor: 'rgba(0,0,0,0.55)',
            borderRadius: radius.pill,
            paddingHorizontal: 8,
            paddingVertical: 2,
          }}
        >
          <T v="micro" color="#ffffff">
            {formatMs(item.durationMs)}
          </T>
        </View>
        {isPremiumTemplate(item) ? (
          <View
            style={{
              position: 'absolute',
              left: 8,
              top: 8,
              backgroundColor: 'rgba(0,0,0,0.55)',
              borderRadius: radius.pill,
              paddingHorizontal: 8,
              paddingVertical: 2,
            }}
          >
            <T v="micro" color="#ffd27a">
              {t.templates.premium}
            </T>
          </View>
        ) : null}
      </View>
      <View>
        <T v="caption" weight="semibold" numberOfLines={1}>
          {item.name}
        </T>
        <T v="caption" muted numberOfLines={1} style={{ color: c.inkMuted }}>
          {item.moodName} · {t.templates.slots(item.slotCount)}
        </T>
      </View>
    </Pressable>
  );
});

/* ------------------------------------------------------------------ Thẻ dự án */

export const ProjectCard = memo(function ProjectCard({
  p,
  onPress,
  onLongPress,
  width,
}: {
  p: Project;
  onPress: (id: string) => void;
  onLongPress?: (id: string) => void;
  width?: number;
}) {
  const { c } = useTheme();
  const first = p.main[0];
  const date = new Date(p.updatedAt ?? p.createdAt ?? 0);
  const when = `${date.getDate()}/${date.getMonth() + 1}`;
  if (width) {
    // Dạng thẻ dọc cho dải "Gần đây".
    return (
      <Pressable
        onPress={() => onPress(p.id)}
        onLongPress={onLongPress ? () => onLongPress(p.id) : undefined}
        accessibilityRole="button"
        accessibilityLabel={p.name ?? 'Dự án'}
        style={{ width, gap: 6 }}
      >
        <MediaThumb uri={first?.uri} kind={first?.type} width={width} height={width * 1.3} />
        <T v="caption" weight="semibold" numberOfLines={1}>
          {p.name}
        </T>
        <T v="caption" muted>
          {formatMs(projectMs(p))} · {when}
        </T>
      </Pressable>
    );
  }
  return (
    <Pressable
      onPress={() => onPress(p.id)}
      onLongPress={onLongPress ? () => onLongPress(p.id) : undefined}
      accessibilityRole="button"
      accessibilityLabel={p.name ?? 'Dự án'}
      accessibilityHint="Chạm để mở, giữ để xem thêm lựa chọn"
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderColor: c.line,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <MediaThumb uri={first?.uri} kind={first?.type} width={56} height={72} />
      <View style={{ flex: 1, gap: 2 }}>
        <T v="headline" numberOfLines={1}>
          {p.name}
        </T>
        <T v="caption" muted>
          {formatMs(projectMs(p))} · {t.projects.clips(p.main.length)} · {p.canvas.aspect} · {when}
        </T>
      </View>
      {onLongPress ? (
        <Pressable
          onPress={() => onLongPress(p.id)}
          accessibilityRole="button"
          accessibilityLabel={`Lựa chọn cho ${p.name ?? 'dự án'}`}
          hitSlop={8}
          style={{ padding: 8 }}
        >
          <Icon name="more-vertical" size={20} color={c.inkMuted} />
        </Pressable>
      ) : null}
    </Pressable>
  );
});

/* ------------------------------------------------------------------ Nút công cụ */

export const ToolButton = memo(function ToolButton({
  icon,
  label,
  onPress,
  disabled,
  active,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  const { c } = useTheme();
  const color = disabled ? c.line : active ? c.a : c.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected: active }}
      style={({ pressed }) => ({
        width: 64,
        minHeight: 56,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Icon name={icon} size={22} color={color} />
      <T v="caption" color={color} numberOfLines={1} style={{ fontSize: 11 }}>
        {label}
      </T>
    </Pressable>
  );
});

/** Ô chọn hiệu ứng (bộ lọc, chuyển cảnh, kiểu chữ) trong dải cuộn ngang. */
export const EffectChoice = memo(function EffectChoice({
  label,
  swatch,
  icon,
  selected,
  onPress,
}: {
  label: string;
  swatch?: string;
  icon?: IconName;
  selected: boolean;
  onPress: () => void;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={{ width: 68, alignItems: 'center', gap: 6 }}
    >
      <View
        style={{
          width: 60,
          height: 60,
          borderRadius: radius.md,
          backgroundColor: swatch ?? c.surface2,
          borderWidth: 2,
          borderColor: selected ? c.a : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {icon ? <Icon name={icon} size={22} color={swatch ? '#ffffff' : c.ink} /> : null}
      </View>
      <T v="caption" numberOfLines={1} color={selected ? c.a : undefined} style={{ fontSize: 11 }}>
        {label}
      </T>
    </Pressable>
  );
});
