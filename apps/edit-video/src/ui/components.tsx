import React, { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  Pressable,
  View,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Icon, IconName, T, fonts, radius, useTheme } from '@nam/ui';
import type { AspectRatio, MediaKind, Project } from '../editor/model';
import { formatMs, projectMs } from '../editor/ops';
import { engineAvailable, thumbnails } from '../engine';
import { previewSpec, type PreviewScene, type PreviewSpec } from '../templates';
import type { TemplateCard } from './templateSource';
import { t } from '../i18n';
import { home2 } from '../i18n/home2';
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

/** Ảnh nhỏ của video đã hỏi bộ máy (giữ trong bộ nhớ, tối đa 300 mục). Khoá: uri@thời điểm. */
const thumbCache = new Map<string, string | null>();
const THUMB_CACHE_MAX = 300;
function rememberThumb(key: string, v: string | null) {
  thumbCache.delete(key);
  thumbCache.set(key, v);
  if (thumbCache.size > THUMB_CACHE_MAX) thumbCache.delete(thumbCache.keys().next().value as string);
}

/**
 * Ảnh nhỏ cho một ảnh hoặc video. Ảnh: dùng chính file ảnh. Video: hỏi bộ máy một lần (khung ở `timeMs` trong file
 * gốc) rồi nhớ; chưa có bộ máy thì hiện biểu tượng phim. Trả thêm `drop` để bỏ mục hỏng (file đệm bị hệ thống xoá).
 */
export function useThumb(uri: string | undefined, kind: MediaKind | undefined, timeMs = 500): string | null {
  const direct = kind === 'image' ? (uri ?? null) : null;
  const key = uri ? `${uri}@${Math.round(timeMs)}` : '';
  const [v, setV] = useState<string | null>(() => direct ?? (key ? (thumbCache.get(key) ?? null) : null));
  useEffect(() => {
    if (!uri || kind !== 'video') return;
    // Ô được dùng lại cho file khác (danh sách cuộn): hiện ngay ảnh đã nhớ hoặc để trống.
    setV(thumbCache.get(key) ?? null);
    if (thumbCache.has(key) || !engineAvailable) return;
    let alive = true;
    thumbnails({ uri, timesMs: [Math.max(0, Math.round(timeMs))], height: 240 })
      .then((x) => {
        const u = x[0]?.uri ?? null;
        rememberThumb(key, u);
        if (alive) setV(u);
      })
      .catch(() => rememberThumb(key, null));
    return () => {
      alive = false;
    };
  }, [uri, kind, key, timeMs]);
  return direct ?? v;
}

export const MediaThumb = memo(function MediaThumb({
  uri,
  kind,
  size,
  width,
  height,
  rounded = true,
  timeMs,
}: {
  uri?: string;
  kind?: MediaKind;
  size?: number;
  width?: number;
  height?: number;
  rounded?: boolean;
  /** Video: khung ở thời điểm này trong file gốc (ms). Mặc định 500. */
  timeMs?: number;
}) {
  const { c } = useTheme();
  const src = useThumb(uri, kind, timeMs);
  const [broken, setBroken] = useState<string | null>(null);
  const w = width ?? size ?? 48;
  const h = height ?? size ?? 48;
  const box = { width: w, height: h, borderRadius: rounded ? radius.sm : 0, overflow: 'hidden' as const };
  if (src && src !== broken)
    return (
      <Image
        source={{ uri: src }}
        style={[box, { backgroundColor: c.surface2 }]}
        resizeMode="cover"
        // Android giải mã ảnh nhỏ bằng ô, không giữ ảnh 12 MP trong bộ nhớ.
        resizeMethod="resize"
        fadeDuration={0}
        onError={() => {
          // File ảnh nhỏ trong bộ nhớ đệm bị hệ thống xoá: quên mục đó để lần sau hỏi lại bộ máy.
          if (uri && kind === 'video') thumbCache.delete(`${uri}@${Math.round(timeMs ?? 500)}`);
          setBroken(src);
        }}
      />
    );
  return (
    <View style={[box, { backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }]}>
      <Icon name={kind === 'image' ? 'image' : 'film'} size={Math.min(22, h * 0.45)} color={c.inkMuted} />
    </View>
  );
});

/* ------------------------------------------------------------------ Ô mẫu chạy theo vùng nhìn thấy */

/**
 * Chỉ vài ô mẫu được chạy hoạt ảnh cùng lúc (đỡ tốn pin và luồng gốc). Mỗi danh sách là một "vùng" (scope) báo các mã
 * đang nhìn thấy; vùng báo sau cùng được ưu tiên. Màn mất tiêu điểm thì vùng của nó tắt hết. Người dùng bật "giảm
 * chuyển động" của hệ thống thì không ô nào chạy.
 */
export const MAX_LIVE_TILES = 4;
const scopeIds = new Map<string, string[]>();
let liveKeys = new Set<string>();
const liveSubs = new Set<() => void>();
let reduceMotion = false;
let motionWatched = false;

function recomputeLive() {
  const next = new Set<string>();
  if (!reduceMotion) {
    const scopes = [...scopeIds.entries()].reverse();
    for (const [scope, ids] of scopes)
      for (const id of ids) {
        if (next.size >= MAX_LIVE_TILES) break;
        next.add(`${scope}|${id}`);
      }
  }
  if (next.size === liveKeys.size && [...next].every((k) => liveKeys.has(k))) return;
  liveKeys = next;
  for (const f of liveSubs) f();
}

function watchMotion() {
  if (motionWatched) return;
  motionWatched = true;
  AccessibilityInfo.isReduceMotionEnabled()
    .then((v) => {
      reduceMotion = v;
      recomputeLive();
    })
    .catch(() => undefined);
  AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => {
    reduceMotion = v;
    recomputeLive();
  });
}

/** Báo các mã mẫu đang nhìn thấy trong một vùng (mảng rỗng: vùng tắt). */
export function setLiveTiles(scope: string, ids: readonly string[]) {
  scopeIds.delete(scope);
  if (ids.length) scopeIds.set(scope, ids.slice(0, MAX_LIVE_TILES));
  recomputeLive();
}

function subscribeLive(f: () => void) {
  watchMotion();
  liveSubs.add(f);
  return () => {
    liveSubs.delete(f);
  };
}

export function useLiveTile(scope: string | undefined, id: string): boolean {
  const key = scope ? `${scope}|${id}` : '';
  const get = useCallback(() => !!key && liveKeys.has(key), [key]);
  return useSyncExternalStore(subscribeLive, get, () => false);
}

type ViewableInfo = { viewableItems: { key?: string; isViewable: boolean }[] };

/**
 * Nối một danh sách (FlashList) với vùng chạy hoạt ảnh: trả `onViewableItemsChanged` và `viewabilityConfig` để gắn
 * thẳng vào FlashList (keyExtractor phải là mã mẫu), và `setVisible` cho danh sách tự tính phần nhìn thấy.
 */
export function useLiveScope(scope: string) {
  const last = useRef<string[]>([]);
  const focused = useRef(false);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      setLiveTiles(scope, last.current);
      return () => {
        focused.current = false;
        setLiveTiles(scope, []);
      };
    }, [scope]),
  );
  const setVisible = useCallback(
    (ids: readonly string[]) => {
      last.current = ids.slice(0, MAX_LIVE_TILES);
      if (focused.current) setLiveTiles(scope, last.current);
    },
    [scope],
  );
  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: ViewableInfo) =>
      setVisible(viewableItems.filter((v) => v.isViewable && v.key).map((v) => v.key as string)),
    [setVisible],
  );
  const viewabilityConfig = useMemo(() => ({ itemVisiblePercentThreshold: 60, minimumViewTime: 250 }), []);
  return { onViewableItemsChanged, viewabilityConfig, setVisible };
}

/* ------------------------------------------------------------------ Xem trước động của mẫu */

type Colors = TemplateCard['colors'];
type AnimStyle = Animated.WithAnimatedObject<ViewStyle>;

/** Cặp màu nền, khung ảnh, mặt trời cho từng "tông" cảnh. */
function toneColors(colors: Colors, tone: number): [string, string, string] {
  switch (tone % 4) {
    case 0:
      return [colors.accent, 'rgba(255,255,255,0.24)', colors.fg];
    case 1:
      return [colors.bg, colors.accent, colors.fg];
    case 2:
      return [colors.stroke, colors.accent, colors.bg];
    default:
      return [colors.bg, 'rgba(255,255,255,0.18)', colors.accent];
  }
}

function enterStyle(s: PreviewScene, v: Animated.Value, w: number, h: number): AnimStyle {
  const a = s.startMs;
  const d = Math.max(1, s.inMs);
  const b = a + d;
  const r = (out: number[]) => v.interpolate({ inputRange: [a, b], outputRange: out, extrapolate: 'clamp' });
  // Cắt thẳng ở mốc `at`: trước đó ẩn.
  const step = (at: number) => v.interpolate({ inputRange: [at - 1, at], outputRange: [0, 1], extrapolate: 'clamp' });
  if (s.startMs === 0) return {};
  switch (s.enter) {
    case 'fade':
      return { opacity: r([0, 1]) };
    case 'slide-left':
      return { transform: [{ translateX: r([w, 0]) }] };
    case 'slide-right':
      return { transform: [{ translateX: r([-w, 0]) }] };
    case 'slide-up':
      return { transform: [{ translateY: r([h, 0]) }] };
    case 'slide-down':
      return { transform: [{ translateY: r([-h, 0]) }] };
    case 'zoom-in':
      return { opacity: r([0, 1]), transform: [{ scale: r([1.6, 1]) }] };
    case 'zoom-out':
      return { opacity: r([0, 1]), transform: [{ scale: r([0.5, 1]) }] };
    case 'spin':
      return {
        opacity: step(a),
        transform: [
          { rotate: v.interpolate({ inputRange: [a, b], outputRange: ['-120deg', '0deg'], extrapolate: 'clamp' }) },
          { scale: r([0.4, 1]) },
        ],
      };
    case 'glitch':
      return {
        opacity: step(a),
        transform: [
          {
            translateX: v.interpolate({
              inputRange: [a, a + d * 0.25, a + d * 0.5, a + d * 0.75, b],
              outputRange: [w * 0.1, -w * 0.08, w * 0.05, -w * 0.02, 0],
              extrapolate: 'clamp',
            }),
          },
        ],
      };
    case 'dip-white':
    case 'dip-black':
      return { opacity: step(a + d / 2) };
    default:
      return { opacity: step(a) };
  }
}

/** Lớp loé trắng / tối đen cho các cảnh vào kiểu "dip". */
function dipOpacity(scenes: PreviewScene[], kind: 'dip-white' | 'dip-black', v: Animated.Value) {
  const input: number[] = [];
  const output: number[] = [];
  for (const s of scenes) {
    if (s.enter !== kind || !s.inMs) continue;
    input.push(s.startMs, s.startMs + s.inMs / 2, s.startMs + s.inMs);
    output.push(0, 1, 0);
  }
  return input.length ? v.interpolate({ inputRange: input, outputRange: output, extrapolate: 'clamp' }) : null;
}

function textStyle(spec: PreviewSpec, v: Animated.Value, w: number, h: number): Animated.WithAnimatedObject<TextStyle> {
  const { anim, inStartMs: a, inEndMs: b, outStartMs: o, outEndMs: e } = spec.text;
  const d = b - a;
  const ip = (input: number[], out: number[]) =>
    v.interpolate({ inputRange: input, outputRange: out, extrapolate: 'clamp' });
  const fade = ip([a, b, o, e], [0, 1, 1, 0]);
  switch (anim) {
    case 'slide-up':
      return { opacity: fade, transform: [{ translateY: ip([a, b], [h * 0.08, 0]) }] };
    case 'slide-down':
      return { opacity: fade, transform: [{ translateY: ip([a, b], [-h * 0.08, 0]) }] };
    case 'slide-left':
      return { opacity: fade, transform: [{ translateX: ip([a, b], [w * 0.18, 0]) }] };
    case 'slide-right':
      return { opacity: fade, transform: [{ translateX: ip([a, b], [-w * 0.18, 0]) }] };
    case 'zoom':
      return { opacity: fade, transform: [{ scale: ip([a, b], [0.3, 1]) }] };
    case 'pop':
      return { opacity: fade, transform: [{ scale: ip([a, a + d * 0.6, b], [0.2, 1.15, 1]) }] };
    case 'bounce':
      return {
        opacity: fade,
        transform: [{ translateY: ip([a, a + d * 0.5, a + d * 0.75, b], [-h * 0.15, h * 0.03, -h * 0.01, 0]) }],
      };
    case 'typewriter':
      // Hiện dần theo bậc, gần giống gõ chữ (luồng gốc không đổi được nội dung chữ).
      return {
        opacity: ip(
          [a, a + d * 0.25, a + d * 0.25 + 1, a + d * 0.5, a + d * 0.5 + 1, a + d * 0.75, a + d * 0.75 + 1, b, o, e],
          [0.15, 0.15, 0.4, 0.4, 0.65, 0.65, 0.85, 1, 1, 0],
        ),
      };
    case 'blink':
      return { opacity: ip([a, a + d * 0.25, a + d * 0.5, a + d * 0.75, b, o, e], [0, 1, 0.15, 1, 1, 1, 0]) };
    case 'spin':
      return {
        opacity: fade,
        transform: [
          { rotate: v.interpolate({ inputRange: [a, b], outputRange: ['-180deg', '0deg'], extrapolate: 'clamp' }) },
          { scale: ip([a, b], [0.3, 1]) },
        ],
      };
    default:
      return { opacity: fade };
  }
}

/** Một cảnh: nền màu, khung ảnh có mặt trời và đồi (gợi chỗ đặt ảnh), video có nút phát; phóng nhẹ trong cảnh. */
const Scene = memo(function Scene({
  scene,
  colors,
  v,
  w,
  h,
  animated,
}: {
  scene: PreviewScene;
  colors: Colors;
  v: Animated.Value;
  w: number;
  h: number;
  animated: boolean;
}) {
  const [bg, frame, sun] = toneColors(colors, scene.tone);
  const kb = animated
    ? v.interpolate({
        inputRange: [scene.startMs, scene.endMs + 400],
        outputRange: scene.zoom === 'in' ? [1, 1.1] : [1.1, 1],
        extrapolate: 'clamp',
      })
    : 1;
  const outer = animated ? enterStyle(scene, v, w, h) : {};
  const sunD = Math.round(w * 0.2);
  const hill = Math.round(w * 0.55);
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: w, height: h, backgroundColor: bg }, outer]}>
      <Animated.View style={{ flex: 1, transform: [{ scale: kb }] }}>
        <View
          style={{
            position: 'absolute',
            left: w * 0.08,
            right: w * 0.08,
            top: h * 0.08,
            bottom: h * 0.08,
            borderRadius: Math.max(6, w * 0.05),
            backgroundColor: frame,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              position: 'absolute',
              right: w * 0.12,
              top: h * 0.12,
              width: sunD,
              height: sunD,
              borderRadius: sunD / 2,
              backgroundColor: sun,
              opacity: 0.9,
            }}
          />
          <View
            style={{
              position: 'absolute',
              left: -hill * 0.2,
              bottom: -hill * 0.55,
              width: hill,
              height: hill,
              backgroundColor: 'rgba(0,0,0,0.22)',
              transform: [{ rotate: '45deg' }],
            }}
          />
          <View
            style={{
              position: 'absolute',
              right: -hill * 0.25,
              bottom: -hill * 0.62,
              width: hill,
              height: hill,
              backgroundColor: 'rgba(0,0,0,0.32)',
              transform: [{ rotate: '45deg' }],
            }}
          />
          {scene.kind === 'video' ? (
            <View
              style={{
                position: 'absolute',
                left: '50%',
                top: '42%',
                marginLeft: -12,
                width: 24,
                height: 24,
                borderRadius: 12,
                backgroundColor: 'rgba(0,0,0,0.45)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="play" size={12} color="#ffffff" />
            </View>
          ) : null}
        </View>
      </Animated.View>
    </Animated.View>
  );
});

/**
 * Xem trước động của một mẫu, vẽ bằng khối màu và chữ (không dựng video, không ảnh mẫu). Chạy bằng một giá trị
 * Animated trên luồng gốc (useNativeDriver), lặp lại theo vòng của mẫu. `live` = false: khung tĩnh, chỉ dựng cảnh đầu.
 */
export const TemplatePreview = memo(function TemplatePreview({
  id,
  colors,
  title,
  width,
  height,
  live,
  radiusPx = radius.md,
}: {
  id: string;
  colors: Colors;
  title: string;
  width: number;
  height: number;
  live: boolean;
  radiusPx?: number;
}) {
  const spec = useMemo(() => previewSpec(id), [id]);
  const v = useRef(new Animated.Value(spec?.restMs ?? 0)).current;
  useEffect(() => {
    if (!spec) return;
    if (!live) {
      v.setValue(spec.restMs);
      return;
    }
    v.setValue(0);
    const loop = Animated.loop(
      Animated.timing(v, {
        toValue: spec.cycleMs,
        duration: spec.cycleMs,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      }),
    );
    loop.start();
    return () => {
      loop.stop();
      v.setValue(spec.restMs);
    };
  }, [live, spec, v]);
  const white = useMemo(() => (spec && live ? dipOpacity(spec.scenes, 'dip-white', v) : null), [spec, live, v]);
  const black = useMemo(() => (spec && live ? dipOpacity(spec.scenes, 'dip-black', v) : null), [spec, live, v]);
  const tStyle = useMemo(() => (spec ? textStyle(spec, v, width, height) : {}), [spec, v, width, height]);
  const scenes = spec ? (live ? spec.scenes : spec.scenes.slice(0, 1)) : [];
  const fontSize = Math.max(11, Math.min(30, width * 0.1));
  return (
    <View style={{ width, height, borderRadius: radiusPx, overflow: 'hidden', backgroundColor: colors.bg }}>
      {scenes.map((s, i) => (
        <Scene key={i} scene={s} colors={colors} v={v} w={width} h={height} animated={live} />
      ))}
      {white ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
            backgroundColor: '#ffffff',
            opacity: white,
          }}
        />
      ) : null}
      {black ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
            backgroundColor: '#000000',
            opacity: black,
          }}
        />
      ) : null}
      {/* Chữ tiêu đề vẽ bằng phông hệ thống của app: phông thật của mẫu chỉ nạp khi áp mẫu. */}
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: 8, right: 8, top: height * 0.5, alignItems: 'center' }}
      >
        <Animated.Text
          numberOfLines={2}
          allowFontScaling={false}
          style={[
            {
              fontFamily: fonts.bold,
              fontSize,
              lineHeight: fontSize * 1.2,
              color: colors.fg,
              textAlign: 'center',
              textShadowColor: 'rgba(0,0,0,0.45)',
              textShadowRadius: 4,
              textShadowOffset: { width: 0, height: 1 },
            },
            tStyle,
          ]}
        >
          {title}
        </Animated.Text>
      </View>
    </View>
  );
});

/* ------------------------------------------------------------------ Ô mẫu */

function Pill({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return (
    <View
      style={[
        {
          position: 'absolute',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
          backgroundColor: 'rgba(0,0,0,0.55)',
          borderRadius: radius.pill,
          paddingHorizontal: 8,
          paddingVertical: 2,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/**
 * Ô một mẫu trong lưới: xem trước động (chỉ chạy khi nằm trong vùng đang nhìn thấy và còn suất chạy, xem
 * `useLiveScope`), nhãn độ dài, số ảnh/video cần, nhãn cao cấp, trái tim yêu thích.
 */
export const TemplateTile = memo(function TemplateTile({
  item,
  width,
  onPress,
  onLongPress,
  scope,
  live: forceLive,
  fav,
  maxHeightRatio = 1.6,
}: {
  item: TemplateCard;
  width: number;
  onPress: (id: string) => void;
  /** Giữ ô: thường là thêm/bỏ yêu thích. */
  onLongPress?: (id: string) => void;
  /** Vùng chạy hoạt ảnh (tên danh sách). Không có thì ô đứng yên trừ khi `live`. */
  scope?: string;
  /** Ép chạy (màn chi tiết). */
  live?: boolean;
  fav?: boolean;
  /** Ô cao tối đa bao nhiêu lần bề ngang (video dọc 9:16 trong lưới). */
  maxHeightRatio?: number;
}) {
  const { c } = useTheme();
  const scoped = useLiveTile(scope, item.id);
  const live = forceLive ?? scoped;
  const ratio = ASPECT_RATIO[item.aspect];
  const h = Math.round(Math.min(width / ratio, width * maxHeightRatio));
  const premium = isPremiumTemplate(item);
  return (
    <Pressable
      onPress={() => onPress(item.id)}
      onLongPress={onLongPress ? () => onLongPress(item.id) : undefined}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}${premium ? `, ${t.templates.premium}` : ''}${fav ? `, ${home2.templates.favourite}` : ''}, ${home2.templates.needMedia(item.slotCount)}, ${formatMs(item.durationMs)}`}
      accessibilityHint={onLongPress ? home2.templates.tileHint : undefined}
      style={({ pressed }) => ({ width, gap: 6, opacity: pressed ? 0.85 : 1 })}
    >
      <View style={{ width, height: h }}>
        <TemplatePreview id={item.id} colors={item.colors} title={item.title} width={width} height={h} live={live} />
        <Pill style={{ right: 6, top: 6 }}>
          <T v="micro" color="#ffffff">
            {formatMs(item.durationMs)}
          </T>
        </Pill>
        {premium ? (
          <Pill style={{ left: 6, top: 6 }}>
            <Icon name="star" size={10} color="#ffd27a" />
            <T v="micro" color="#ffd27a">
              {t.templates.premium}
            </T>
          </Pill>
        ) : null}
        <Pill style={{ left: 6, bottom: 6 }}>
          <Icon name="image" size={11} color="#ffffff" />
          <T v="micro" color="#ffffff">
            {home2.templates.slotsShort(item.slotCount)}
          </T>
        </Pill>
        {fav ? (
          <Pill style={{ right: 6, bottom: 6, paddingHorizontal: 5 }}>
            <Icon name="heart" size={11} color="#ff6b8a" />
          </Pill>
        ) : null}
      </View>
      <View>
        <T v="caption" weight="semibold" numberOfLines={1}>
          {item.name}
        </T>
        <T v="caption" muted numberOfLines={1} style={{ color: c.inkMuted }}>
          {item.themeName} · {item.moodName}
        </T>
      </View>
    </Pressable>
  );
});

/* ------------------------------------------------------------------ Thẻ dự án */

/** Thời điểm lấy ảnh bìa của video: hơi sau điểm cắt đầu để tránh khung đen. */
function coverTime(p: Project): number {
  const first = p.main[0];
  return first?.type === 'video' ? (first.trimInMs ?? 0) + 500 : 0;
}

function shortDate(ms: number | undefined): string {
  const date = new Date(ms ?? 0);
  return `${date.getDate()}/${date.getMonth() + 1}`;
}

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
  const when = shortDate(p.updatedAt ?? p.createdAt);
  if (width) {
    // Dạng thẻ dọc cho dải "Gần đây".
    const ph = Math.round(width * 1.3);
    return (
      <Pressable
        onPress={() => onPress(p.id)}
        onLongPress={onLongPress ? () => onLongPress(p.id) : undefined}
        accessibilityRole="button"
        accessibilityLabel={`${p.name ?? 'Dự án'}, ${formatMs(projectMs(p))}`}
        style={{ width, gap: 6 }}
      >
        <View>
          <MediaThumb uri={first?.uri} kind={first?.type} width={width} height={ph} timeMs={coverTime(p)} />
          <Pill style={{ right: 6, bottom: 6 }}>
            <T v="micro" color="#ffffff">
              {formatMs(projectMs(p))}
            </T>
          </Pill>
        </View>
        <T v="caption" weight="semibold" numberOfLines={1}>
          {p.name}
        </T>
        <T v="caption" muted>
          {when}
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
      <MediaThumb uri={first?.uri} kind={first?.type} width={56} height={72} timeMs={coverTime(p)} />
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

/** Thẻ dự án dạng lưới 2 cột: ảnh bìa (khung đầu của đoạn đầu), độ dài, tên, ngày, nút ⋮. */
export const ProjectGridCard = memo(function ProjectGridCard({
  p,
  width,
  onPress,
  onMenu,
}: {
  p: Project;
  width: number;
  onPress: (id: string) => void;
  onMenu: (id: string) => void;
}) {
  const { c } = useTheme();
  const first = p.main[0];
  const ratio = ASPECT_RATIO[p.canvas.aspect] ?? 9 / 16;
  // Bìa theo tỉ lệ khung của dự án, kẹp giữa vuông và 4:5 dọc để lưới đều.
  const h = Math.round(width / Math.max(0.8, Math.min(1, ratio)));
  const name = p.name ?? 'Dự án';
  return (
    <Pressable
      onPress={() => onPress(p.id)}
      onLongPress={() => onMenu(p.id)}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${formatMs(projectMs(p))}, ${t.projects.clips(p.main.length)}`}
      accessibilityHint={home2.projects.hint}
      style={({ pressed }) => ({ width, gap: 6, opacity: pressed ? 0.85 : 1 })}
    >
      <View>
        <MediaThumb uri={first?.uri} kind={first?.type} width={width} height={h} timeMs={coverTime(p)} />
        <Pill style={{ left: 6, bottom: 6 }}>
          <Icon name="film" size={10} color="#ffffff" />
          <T v="micro" color="#ffffff">
            {formatMs(projectMs(p))}
          </T>
        </Pill>
        <Pill style={{ right: 6, top: 6 }}>
          <T v="micro" color="#ffffff">
            {p.canvas.aspect}
          </T>
        </Pill>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <View style={{ flex: 1 }}>
          <T v="caption" weight="semibold" numberOfLines={1}>
            {name}
          </T>
          <T v="caption" muted numberOfLines={1}>
            {shortDate(p.updatedAt ?? p.createdAt)} · {t.projects.clips(p.main.length)}
          </T>
        </View>
        <Pressable
          onPress={() => onMenu(p.id)}
          accessibilityRole="button"
          accessibilityLabel={home2.projects.more(name)}
          hitSlop={8}
          style={{ padding: 6 }}
        >
          <Icon name="more-vertical" size={18} color={c.inkMuted} />
        </Pressable>
      </View>
    </Pressable>
  );
});

/* ------------------------------------------------------------------ Nút công cụ ở trang chủ */

/** Ô công cụ nhanh kiểu lưới biểu tượng: vòng màu, biểu tượng, nhãn ngắn, nhãn phụ (AI, Mới). */
export const QuickTool = memo(function QuickTool({
  icon,
  label,
  color,
  badge,
  onPress,
  width,
}: {
  icon: IconName;
  label: string;
  color: string;
  badge?: string;
  onPress: () => void;
  width: number;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge}` : label}
      style={({ pressed }) => ({ width, alignItems: 'center', gap: 6, opacity: pressed ? 0.7 : 1 })}
    >
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: 18,
          backgroundColor: color,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={icon} size={24} color="#ffffff" />
        {badge ? (
          <View
            style={{
              position: 'absolute',
              right: -8,
              top: -6,
              backgroundColor: '#ff3b6b',
              borderRadius: radius.pill,
              paddingHorizontal: 5,
              paddingVertical: 1,
            }}
          >
            <T v="micro" color="#ffffff" style={{ fontSize: 9, lineHeight: 12 }}>
              {badge}
            </T>
          </View>
        ) : null}
      </View>
      <T v="caption" center numberOfLines={2} style={{ fontSize: 12, lineHeight: 15 }}>
        {label}
      </T>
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
