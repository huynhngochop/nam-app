/**
 * Bảng chỉnh đợt 3 của màn chỉnh sửa: lớp video chồng (hoà trộn, mặt nạ, viền, âm thanh, cắt), phông xanh, tách nền,
 * làm đẹp, phụ đề tự động, đọc chữ thành giọng, chuyển động lặp, bộ chọn phông có xem trước, bộ lọc phim, nhãn dán
 * vector. Mỗi thay đổi đi qua `apply` với một thao tác thuần ở `src/editor/ops-round3.ts`; thanh trượt truyền `mergeKey`
 * để cả lần kéo chỉ là một bước hoàn tác. Gọi AI và giọng nói chỉ qua `src/editor/round3-bridge.ts`.
 */
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import {
  Button,
  Chip,
  Chips,
  Icon,
  ListItem,
  ProgressBar,
  Segmented,
  Slider,
  Stepper,
  T,
  TextField,
  Toggle,
  radius,
  useTheme,
} from '@nam/ui';
import type { IconName } from '@nam/ui';
import { uid } from '@nam/core';
import { capabilities, engineAvailable } from '../../engine';
import type {
  BlendMode,
  EngineCapabilities,
  MainClip,
  MaskShape,
  Overlay,
  OverlayLoopType,
  Project,
  StickerOverlay,
  TextOverlay,
  VideoOverlay,
} from '../../engine/types';
import {
  BEAUTY_KEYS,
  BLEND_MODES,
  CHROMA_DEFAULT,
  CHROMA_SWATCHES,
  LAYER_BORDER_MAX,
  LAYER_RADIUS_MAX,
  MASK_DEFAULT,
  MASK_SHAPES,
  addImageSticker,
  addVideoLayer,
  addVoiceAudio,
  beautyNeedsTrack,
  captionOverlays,
  clearBeauty,
  clearCaptions,
  clearCutout,
  insertCaptions,
  isCaption,
  layerOf,
  layerSourceMs,
  normalizeHex,
  setBeauty,
  setBeautyTrack,
  setChromaKey,
  setCutoutMask,
  setLayerBlend,
  setLayerMask,
  setLook,
  setOverlayLoop,
  trimVideoLayer,
  updateCaptionText,
  updateCutout,
  updateVideoLayer,
  type BeautyKey,
  type CutoutBackground,
  type LayerRef,
} from '../../editor/ops-round3';
import {
  analyzeVideo,
  buildCaptionOverlays,
  cancelAnalyze,
  captionModelStatus,
  cancelSpeech,
  captionStyles,
  downloadCaptionModel,
  speak,
  speakReady,
  stopSpeaking,
  synthesize,
  transcribe,
  ttsVoices,
  visionReady,
  type CaptionLanguage,
  type CaptionLine,
  type TtsVoice,
} from '../../editor/round3-bridge';
import { FONT_CATEGORIES, FONT_SAMPLE, fontsIn, type FontCategory, type FontInfo } from '../../resources/fonts';
import { LOOKS, LOOK_DEFAULT_INTENSITY, LOOK_GROUPS, looksIn, type Look, type LookGroup } from '../../resources/looks';
import { lookIdOf, prepareLook } from '../../resources/lookAssets';
import {
  LOOP_PRESETS,
  LOOP_SPEED_MAX,
  LOOP_SPEED_MIN,
  VECTOR_STICKER_GROUPS,
  defaultLoop,
  vectorStickerWidth,
  vectorStickersIn,
  type VectorSticker,
  type VectorStickerGroup,
} from '../../resources/stickers';
import { StickerArt, useStickerRasterizer } from '../../resources/StickerArt';
import { prepareFonts, useFontFamily } from '../../templates-fonts';
import { copyToMedia, keepFile, pickMedia } from '../media';
import { editor3 as e3 } from '../../i18n/editor3';
import type { Apply } from './sheets';

const sec = (ms: number) => Math.round(ms / 100) / 10;
const fmtSec = (s: number) => `${s.toLocaleString('vi-VN')} giây`;
const pct = (v: number) => `${Math.round(v * 100)}%`;

/* ================================================================== Khả năng của bộ máy */

export type Round3Caps = {
  videoOverlays: boolean;
  blend: boolean;
  masks: boolean;
  chroma: boolean;
  cutout: boolean;
  beauty: boolean;
  loops: boolean;
  /** C10 chống rung (Android 9+). */
  stabilize: boolean;
  /** Quay chậm mượt (hoà khung). */
  smoothSlow: boolean;
};

const ALL_ON: Round3Caps = {
  videoOverlays: true,
  blend: true,
  masks: true,
  chroma: true,
  cutout: true,
  beauty: true,
  loops: true,
  stabilize: true,
  smoothSlow: true,
};

let capsCache: Round3Caps | null = null;
let capsPromise: Promise<Round3Caps> | null = null;

function capsFrom(c: EngineCapabilities): Round3Caps {
  return {
    videoOverlays: !!c.videoOverlays,
    blend: !!c.blendModes?.length,
    masks: !!c.maskShapes?.length,
    chroma: !!c.chromaKey,
    cutout: !!c.cutout,
    beauty: !!c.beauty,
    loops: !!c.overlayLoops?.length,
    stabilize: !!c.stabilize,
    smoothSlow: !!c.smoothSlow,
  };
}

/**
 * Tính năng đợt 3 mà bộ máy đang chạy vẽ được (engine 0.3). Chưa có bộ máy (chạy thử không có module gốc): hiện hết để
 * thử bố cục. Bộ máy bản cũ: ẩn nút của tính năng nó không vẽ.
 */
export function useRound3Caps(): Round3Caps {
  const [caps, setCaps] = useState<Round3Caps>(() => capsCache ?? (engineAvailable ? { ...ALL_ON } : ALL_ON));
  useEffect(() => {
    if (!engineAvailable || capsCache) return;
    let alive = true;
    capsPromise ??= capabilities()
      .then((c) => (capsCache = capsFrom(c)))
      .catch(() => (capsCache = ALL_ON));
    capsPromise.then((c) => alive && setCaps(c));
    return () => {
      alive = false;
    };
  }, []);
  return caps;
}

/* ================================================================== Phần dùng chung */

/** Hộp chờ có thanh tiến độ và nút Dừng (tách nền, nhận giọng, tải mô hình). */
export function ProgressModal({
  visible,
  title,
  body,
  progress,
  onCancel,
}: {
  visible: boolean;
  title: string;
  body?: string;
  /** 0..1, hoặc âm khi chưa biết. */
  progress: number;
  onCancel?: () => void;
}) {
  const { c } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: c.scrim, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <View
          accessibilityRole="progressbar"
          style={{
            width: '100%',
            maxWidth: 400,
            backgroundColor: c.surface,
            borderRadius: radius.lg,
            padding: 20,
            gap: 12,
          }}
        >
          <T v="title">{title}</T>
          {body ? <T v="body">{body}</T> : null}
          <ProgressBar value={Math.max(0, progress)} />
          <T v="caption" muted>
            {progress >= 0 ? e3.progress.percent(progress) : ' '}
          </T>
          {onCancel ? <Button title={e3.progress.cancel} variant="secondary" onPress={onCancel} /> : null}
        </View>
      </View>
    </Modal>
  );
}

/** Thanh trượt có nhãn giá trị (kiểu bảng Điều chỉnh). `fraction` 0..1. */
function SliderRow({
  label,
  shown,
  fraction,
  onChange,
  disabled,
}: {
  label: string;
  shown: string;
  fraction: number;
  onChange: (f: number) => void;
  disabled?: boolean;
}) {
  return (
    <View style={{ gap: 4, opacity: disabled ? 0.4 : 1 }} pointerEvents={disabled ? 'none' : 'auto'}>
      <T v="caption">
        {label}: {shown}
      </T>
      <Slider label={`${label}: ${shown}`} step={0.01} value={fraction} onChange={onChange} />
    </View>
  );
}

const Tile = memo(function Tile({
  label,
  icon,
  selected,
  onPress,
  children,
}: {
  label: string;
  icon?: IconName;
  selected: boolean;
  onPress: () => void;
  children?: React.ReactNode;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={{ width: 72, alignItems: 'center', gap: 6 }}
    >
      <View
        style={{
          width: 62,
          height: 62,
          borderRadius: radius.md,
          backgroundColor: c.surface2,
          borderWidth: 2,
          borderColor: selected ? c.a : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {children ?? (icon ? <Icon name={icon} size={22} color={c.ink} /> : null)}
      </View>
      <T v="caption" numberOfLines={1} color={selected ? c.a : undefined} style={{ fontSize: 11 }}>
        {label}
      </T>
    </Pressable>
  );
});

function Grid({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, rowGap: 12 }}>{children}</View>;
}

/** Ô màu tròn. */
const Swatch = memo(function Swatch({
  color,
  selected,
  onPress,
}: {
  color: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={color}
      accessibilityState={{ selected }}
      style={{
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: color,
        borderWidth: selected ? 3 : 1,
        borderColor: selected ? c.a : c.line,
      }}
    />
  );
});

/** Ô nhập mã màu, chỉ ghi khi đúng dạng. */
function HexField({ value, onValid }: { value: string; onValid: (hex: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const ok = !!normalizeHex(v);
  return (
    <TextField
      label={e3.chroma.hex}
      value={v}
      onChangeText={(s) => {
        setV(s);
        const h = normalizeHex(s);
        if (h) onValid(h);
      }}
      autoCapitalize="characters"
      maxLength={7}
      error={ok ? undefined : e3.chroma.hexBad}
    />
  );
}

/** Chạy một việc dài có tiến độ; `cancel` bỏ kết quả (và gọi hàm dừng nếu có). */
function useLongTask() {
  const [state, setState] = useState<{ title: string; body?: string; progress: number } | null>(null);
  const token = useRef(0);
  const run = useCallback(
    async <R,>(
      title: string,
      body: string | undefined,
      work: (onProgress: (f: number) => void) => Promise<R>,
      onCancel?: () => void,
    ): Promise<{ ok: true; value: R } | { ok: false; cancelled: boolean; error?: unknown }> => {
      const my = ++token.current;
      cancelRef.current = onCancel;
      setState({ title, body, progress: -1 });
      try {
        const value = await work((f) => {
          if (token.current === my) setState((s) => (s ? { ...s, progress: f } : s));
        });
        if (token.current !== my) return { ok: false, cancelled: true };
        return { ok: true, value };
      } catch (error) {
        return { ok: false, cancelled: token.current !== my, error };
      } finally {
        if (token.current === my) setState(null);
      }
    },
    [],
  );
  const cancelRef = useRef<(() => void) | undefined>(undefined);
  const cancel = useCallback(() => {
    token.current++;
    setState(null);
    cancelRef.current?.();
  }, []);
  const modal = (
    <ProgressModal
      visible={!!state}
      title={state?.title ?? ''}
      body={state?.body}
      progress={state?.progress ?? -1}
      onCancel={cancel}
    />
  );
  return { run, modal, busy: !!state };
}

/* ================================================================== Lớp video chồng */

/** Hoà trộn (lớp video, nhãn dán ảnh) và độ rõ. */
export function LayerBlendBody({ layer, apply }: { layer: VideoOverlay | StickerOverlay; apply: Apply }) {
  const cur = layer.blend ?? 'normal';
  const op = layer.opacity ?? 1;
  return (
    <View style={{ gap: 14 }}>
      <Chips>
        {BLEND_MODES.map((m: BlendMode) => (
          <Chip
            key={m}
            label={e3.blend[m]}
            selected={cur === m}
            onPress={() => apply((p, now) => setLayerBlend(p, layer.id, m, now))}
          />
        ))}
      </Chips>
      <SliderRow
        label={e3.layer.opacity}
        shown={pct(op)}
        fraction={op}
        onChange={(f) =>
          apply(
            (p, now) =>
              layer.type === 'video'
                ? updateVideoLayer(p, layer.id, { opacity: f }, now)
                : updateOpacity(p, layer.id, f, now),
            `l-op-${layer.id}`,
          )
        }
      />
    </View>
  );
}

/** Độ rõ của nhãn dán ảnh (không có thao tác riêng ở ops.ts cho kiểu sticker). */
function updateOpacity(p: Project, id: string, v: number, now: number): Project {
  const list = p.overlays ?? [];
  const cur = list.find((o) => o.id === id);
  if (!cur) return p;
  const x = Math.round(Math.max(0, Math.min(1, v)) * 100) / 100;
  if ((cur.opacity ?? 1) === x) return p;
  const { opacity: _old, ...rest } = cur;
  const next: Overlay = x === 1 ? (rest as Overlay) : ({ ...rest, opacity: x } as Overlay);
  return { ...p, updatedAt: now, overlays: list.map((o) => (o.id === id ? next : o)) };
}

const MASK_ICONS: Record<MaskShape, IconName> = {
  linear: 'minus',
  mirror: 'pause',
  circle: 'circle',
  rect: 'square',
  heart: 'heart',
  star: 'star',
};

/** Mặt nạ hình học: hình, tâm, cỡ, xoay, làm mềm, đảo. */
export function LayerMaskBody({ layer, apply }: { layer: VideoOverlay | StickerOverlay; apply: Apply }) {
  const m = layer.mask;
  const set = (patch: Parameters<typeof setLayerMask>[2], key?: string) =>
    apply((p, now) => setLayerMask(p, layer.id, patch, now), key);
  const center = m?.center ?? MASK_DEFAULT.center;
  const size = m?.size ?? MASK_DEFAULT.size;
  const band = m?.shape === 'linear' || m?.shape === 'mirror';
  return (
    <View style={{ gap: 12 }}>
      <Grid>
        <Tile label={e3.mask.none} icon="slash" selected={!m} onPress={() => set(null)} />
        {MASK_SHAPES.map((s) => (
          <Tile
            key={s}
            label={e3.mask[s]}
            icon={MASK_ICONS[s]}
            selected={m?.shape === s}
            onPress={() => set({ shape: s })}
          />
        ))}
      </Grid>
      {m ? (
        <>
          <SliderRow
            label={e3.mask.centerX}
            shown={pct(center.x)}
            fraction={center.x}
            onChange={(f) => set({ center: { x: f, y: center.y } }, `mask-cx-${layer.id}`)}
          />
          <SliderRow
            label={e3.mask.centerY}
            shown={pct(center.y)}
            fraction={center.y}
            onChange={(f) => set({ center: { x: center.x, y: f } }, `mask-cy-${layer.id}`)}
          />
          {!band ? (
            <SliderRow
              label={e3.mask.width}
              shown={pct(size.w)}
              fraction={Math.min(1, size.w / 1.5)}
              onChange={(f) => set({ size: { w: Math.max(0.02, f * 1.5), h: size.h } }, `mask-w-${layer.id}`)}
            />
          ) : null}
          <SliderRow
            label={band ? e3.mask.band : e3.mask.height}
            shown={pct(size.h)}
            fraction={Math.min(1, size.h / 1.5)}
            onChange={(f) => set({ size: { w: size.w, h: Math.max(0.02, f * 1.5) } }, `mask-h-${layer.id}`)}
          />
          <SliderRow
            label={e3.mask.rotation}
            shown={`${Math.round(m.rotation ?? 0)}°`}
            fraction={((m.rotation ?? 0) + 180) / 360}
            onChange={(f) => set({ rotation: Math.round(f * 360 - 180) }, `mask-r-${layer.id}`)}
          />
          <SliderRow
            label={e3.mask.feather}
            shown={pct(m.feather ?? MASK_DEFAULT.feather)}
            fraction={m.feather ?? MASK_DEFAULT.feather}
            onChange={(f) => set({ feather: f }, `mask-f-${layer.id}`)}
          />
          <ListItem
            title={e3.mask.invert}
            divider={false}
            right={<Toggle label={e3.mask.invert} value={!!m.invert} onChange={(invert) => set({ invert })} />}
          />
        </>
      ) : null}
    </View>
  );
}

const BORDER_COLORS = ['#FFFFFF', '#111111', '#FFD84D', '#FF4D6D', '#4DD8C0', '#A996FF'];

/** Viền và bo góc của lớp video. */
export function LayerBorderBody({ layer, apply }: { layer: VideoOverlay; apply: Apply }) {
  const bw = layer.border?.width ?? 0;
  const col = layer.border?.color ?? '#FFFFFF';
  const rad = layer.radius ?? 0;
  const set = (patch: Partial<VideoOverlay>, key?: string) =>
    apply((p, now) => updateVideoLayer(p, layer.id, patch, now), key);
  return (
    <View style={{ gap: 12 }}>
      <SliderRow
        label={e3.layer.radius}
        shown={pct(rad / LAYER_RADIUS_MAX)}
        fraction={rad / LAYER_RADIUS_MAX}
        onChange={(f) => set({ radius: f * LAYER_RADIUS_MAX }, `l-rad-${layer.id}`)}
      />
      <SliderRow
        label={e3.layer.borderWidth}
        shown={pct(bw / LAYER_BORDER_MAX)}
        fraction={bw / LAYER_BORDER_MAX}
        onChange={(f) => set({ border: { color: col, width: f * LAYER_BORDER_MAX } }, `l-bw-${layer.id}`)}
      />
      <T v="caption" muted weight="semibold">
        {e3.layer.borderColor}
      </T>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        {BORDER_COLORS.map((x) => (
          <Swatch
            key={x}
            color={x}
            selected={bw > 0 && col.toUpperCase() === x}
            onPress={() => set({ border: { color: x, width: bw > 0 ? bw : 0.01 } })}
          />
        ))}
      </View>
    </View>
  );
}

const LAYER_SPEEDS = [0.5, 1, 1.5, 2];

/** Âm lượng và tốc độ của lớp video. */
export function LayerAudioBody({ layer, apply }: { layer: VideoOverlay; apply: Apply }) {
  if (layer.kind === 'image') return <T muted>{e3.layer.imageNoAudio}</T>;
  const v = layer.volume ?? 1;
  const sp = layer.speed ?? 1;
  return (
    <View style={{ gap: 12 }}>
      <SliderRow
        label={e3.layer.volume}
        shown={pct(v)}
        fraction={v / 2}
        onChange={(f) => apply((p, now) => updateVideoLayer(p, layer.id, { volume: f * 2 }, now), `l-vol-${layer.id}`)}
      />
      <ListItem
        title={e3.layer.mute}
        right={
          <Toggle
            label={e3.layer.mute}
            value={v === 0}
            onChange={(m) => apply((p, now) => updateVideoLayer(p, layer.id, { volume: m ? 0 : 1 }, now))}
          />
        }
      />
      <T v="caption" muted weight="semibold">
        {e3.layer.speed}
      </T>
      <Chips>
        {LAYER_SPEEDS.map((s) => (
          <Chip
            key={s}
            label={`${s.toLocaleString('vi-VN')}x`}
            selected={sp === s}
            onPress={() => apply((p, now) => updateVideoLayer(p, layer.id, { speed: s }, now))}
          />
        ))}
      </Chips>
    </View>
  );
}

/** Cắt lớp video theo thời gian file gốc. */
export function LayerTrimBody({ project, layer, apply }: { project: Project; layer: VideoOverlay; apply: Apply }) {
  if (layer.kind === 'image') return <T muted>{e3.layer.imageNoTrim}</T>;
  const src = layerSourceMs(project, layer);
  const a = layer.trimInMs ?? 0;
  const b = layer.trimOutMs ?? src;
  const set = (inMs: number, outMs: number) => apply((p, now) => trimVideoLayer(p, layer.id, inMs, outMs, now));
  return (
    <View style={{ gap: 8 }}>
      <T v="caption" muted>
        {e3.layer.trimNote}
      </T>
      <ListItem
        title={e3.layer.trimStart}
        right={
          <Stepper
            value={sec(a)}
            min={0}
            max={Math.max(0, sec(b) - 0.5)}
            step={0.5}
            format={fmtSec}
            onChange={(v) => set(Math.round(v * 1000), b)}
          />
        }
      />
      <ListItem
        title={e3.layer.trimEnd}
        divider={false}
        right={
          <Stepper
            value={sec(b)}
            min={sec(a) + 0.5}
            max={Math.max(sec(a) + 0.5, sec(src))}
            step={0.5}
            format={fmtSec}
            onChange={(v) => set(a, Math.round(v * 1000))}
          />
        }
      />
    </View>
  );
}

/** Mở bộ chọn và thêm một lớp video (gọi từ thanh công cụ). Trả mã lớp mới, hoặc null khi huỷ. */
export async function pickVideoLayer(
  apply: Apply,
  timeMs: number,
  probeSize?: (uri: string) => Promise<{ width: number; height: number } | null>,
): Promise<string | null> {
  const [m] = await pickMedia({ max: 1 });
  if (!m) return null;
  let media = m;
  if ((!m.width || !m.height) && probeSize) {
    const s = await probeSize(m.uri).catch(() => null);
    if (s) media = { ...m, width: s.width, height: s.height };
  }
  const id = uid();
  apply((p, now) => addVideoLayer(p, id, media, timeMs, now));
  return id;
}

/* ================================================================== Phông xanh */

export function ChromaBody({ project, target, apply }: { project: Project; target: LayerRef; apply: Apply }) {
  const layer = layerOf(project, target);
  if (!layer) return null;
  const ck = layer.chromaKey;
  const cur = { ...CHROMA_DEFAULT, ...ck };
  const key = `${target.kind}-${target.id}`;
  const set = (patch: Parameters<typeof setChromaKey>[2], mk?: string) =>
    apply((p, now) => setChromaKey(p, target, patch, now), mk);
  return (
    <View style={{ gap: 12 }}>
      <T v="caption" muted>
        {e3.chroma.hint}
      </T>
      <ListItem
        title={e3.chroma.on}
        right={<Toggle label={e3.chroma.on} value={!!ck} onChange={(on) => set(on ? {} : null)} />}
      />
      {ck ? (
        <>
          <T v="caption" muted weight="semibold">
            {e3.chroma.color}
          </T>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            {CHROMA_SWATCHES.map((x) => (
              <Swatch key={x} color={x} selected={cur.color === x} onPress={() => set({ color: x })} />
            ))}
          </View>
          <HexField value={cur.color} onValid={(h) => h !== cur.color && set({ color: h })} />
          <T v="caption" muted>
            {e3.chroma.eyedropperNote}
          </T>
          <SliderRow
            label={e3.chroma.similarity}
            shown={pct(cur.similarity)}
            fraction={cur.similarity}
            onChange={(f) => set({ similarity: f }, `ck-s-${key}`)}
          />
          <SliderRow
            label={e3.chroma.smoothness}
            shown={pct(cur.smoothness)}
            fraction={cur.smoothness}
            onChange={(f) => set({ smoothness: f }, `ck-m-${key}`)}
          />
          <SliderRow
            label={e3.chroma.spill}
            shown={pct(cur.spill)}
            fraction={cur.spill}
            onChange={(f) => set({ spill: f }, `ck-p-${key}`)}
          />
        </>
      ) : null}
    </View>
  );
}

/* ================================================================== Tách nền và làm đẹp (phân tích video bằng AI) */

/** Nguồn để phân tích: file và đoạn đang dùng (thời gian file gốc). */
function sourceOf(layer: MainClip | VideoOverlay): { uri: string; trimInMs?: number; trimOutMs?: number } {
  if (layer.type === 'image') return { uri: layer.uri };
  if (layer.type === 'video' && 'trimOutMs' in layer && layer.trimOutMs !== undefined) {
    return { uri: layer.uri, trimInMs: layer.trimInMs ?? 0, trimOutMs: layer.trimOutMs };
  }
  return { uri: layer.uri };
}

const CUTOUT_BG_LABEL: Record<CutoutBackground, string> = {
  transparent: e3.cutout.bgTransparent,
  color: e3.cutout.bgColor,
  blur: e3.cutout.bgBlur,
  image: e3.cutout.bgImage,
};
const CUTOUT_BG_ICON: Record<CutoutBackground, IconName> = {
  transparent: 'grid',
  color: 'droplet',
  blur: 'aperture',
  image: 'image',
};
const CUTOUT_COLORS = ['#00FF00', '#FFFFFF', '#111111', '#1A1530', '#FFD84D', '#FF7A45'];

export function CutoutBody({
  project,
  target,
  apply,
  toast,
}: {
  project: Project;
  target: LayerRef;
  apply: Apply;
  toast: (s: string) => void;
}) {
  const layer = layerOf(project, target);
  const task = useLongTask();
  if (!layer) return null;
  const cut = layer.cutout;
  const key = `${target.kind}-${target.id}`;
  const analyze = async () => {
    const src = sourceOf(layer);
    const res = await task.run(
      e3.cutout.running,
      e3.cutout.runningBody,
      (onP) =>
        analyzeVideo(src.uri, { mask: true, face: false, trimInMs: src.trimInMs, trimOutMs: src.trimOutMs }, onP),
      () => void cancelAnalyze(),
    );
    if (res.ok && res.value.maskUri) {
      // Chép khỏi bộ nhớ đệm để dự án mở lại về sau vẫn còn mặt nạ.
      const uri = copyToMedia(res.value.maskUri);
      apply((p, now) => setCutoutMask(p, target, uri, now));
      toast(e3.cutout.done);
    } else if (!res.ok && !res.cancelled) toast(e3.cutout.fail);
    else if (res.ok) toast(e3.cutout.fail);
  };
  const set = (patch: Parameters<typeof updateCutout>[2], mk?: string) =>
    apply((p, now) => updateCutout(p, target, patch, now), mk);
  const pickBg = async () => {
    const [m] = await pickMedia({ videos: false, max: 1 });
    if (m) set({ background: 'image', imageUri: m.uri });
  };
  const bg = cut?.background ?? 'transparent';
  return (
    <View style={{ gap: 12 }}>
      <T v="caption" muted>
        {e3.cutout.hint}
      </T>
      <Button
        title={cut ? e3.cutout.redo : e3.cutout.start}
        icon="scissors"
        variant={cut ? 'secondary' : undefined}
        onPress={() => void analyze()}
        loading={task.busy}
      />
      {cut ? (
        <>
          <T v="caption" muted weight="semibold">
            {e3.cutout.background}
          </T>
          <Grid>
            {(Object.keys(CUTOUT_BG_LABEL) as CutoutBackground[]).map((b) => (
              <Tile
                key={b}
                label={CUTOUT_BG_LABEL[b]}
                icon={CUTOUT_BG_ICON[b]}
                selected={bg === b}
                onPress={() => (b === 'image' ? void pickBg() : set({ background: b }))}
              />
            ))}
          </Grid>
          {bg === 'color' ? (
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
              {CUTOUT_COLORS.map((x) => (
                <Swatch
                  key={x}
                  color={x}
                  selected={(cut.color ?? '').toUpperCase() === x}
                  onPress={() => set({ color: x })}
                />
              ))}
            </View>
          ) : null}
          {bg === 'image' ? (
            <Button title={e3.cutout.pickImage} variant="secondary" icon="image" onPress={pickBg} />
          ) : null}
          <SliderRow
            label={e3.cutout.feather}
            shown={pct(cut.feather ?? 0.3)}
            fraction={cut.feather ?? 0.3}
            onChange={(f) => set({ feather: f }, `cut-f-${key}`)}
          />
          <ListItem
            title={e3.cutout.invert}
            right={<Toggle label={e3.cutout.invert} value={!!cut.invert} onChange={(invert) => set({ invert })} />}
          />
          <Button
            title={e3.cutout.remove}
            variant="secondary"
            icon="x"
            onPress={() => apply((p, now) => clearCutout(p, target, now))}
          />
        </>
      ) : null}
      {task.modal}
    </View>
  );
}

export function BeautyBody({
  project,
  target,
  apply,
  toast,
}: {
  project: Project;
  target: LayerRef;
  apply: Apply;
  toast: (s: string) => void;
}) {
  const layer = layerOf(project, target);
  const task = useLongTask();
  if (!layer) return null;
  const b = layer.beauty;
  const key = `${target.kind}-${target.id}`;
  const canTrack = visionReady();
  const analyze = async () => {
    const src = sourceOf(layer);
    const res = await task.run(
      e3.beauty.analyzing,
      e3.beauty.analyzingBody,
      (onP) =>
        analyzeVideo(src.uri, { mask: false, face: true, trimInMs: src.trimInMs, trimOutMs: src.trimOutMs }, onP),
      () => void cancelAnalyze(),
    );
    if (res.ok && res.value.faceUri) {
      const uri = copyToMedia(res.value.faceUri);
      apply((p, now) => setBeautyTrack(p, target, uri, now));
      toast(e3.beauty.analyzed);
    } else if (!(!res.ok && res.cancelled)) toast(e3.beauty.fail);
  };
  return (
    <View style={{ gap: 12 }}>
      <T v="caption" muted>
        {e3.beauty.hint}
      </T>
      {BEAUTY_KEYS.map((k: BeautyKey) => {
        const needs = beautyNeedsTrack(b, k);
        if (needs && !canTrack) return null;
        const v = b?.[k] ?? 0;
        return (
          <SliderRow
            key={k}
            label={e3.beauty[k]}
            shown={pct(v)}
            fraction={v}
            disabled={needs}
            onChange={(f) => apply((p, now) => setBeauty(p, target, k, f, now), `beauty-${k}-${key}`)}
          />
        );
      })}
      {canTrack && !b?.track ? (
        <Button title={e3.beauty.analyze} icon="user" onPress={() => void analyze()} loading={task.busy} />
      ) : null}
      {b ? (
        <Button
          title={e3.beauty.reset}
          variant="secondary"
          icon="refresh-ccw"
          onPress={() => apply((p, now) => clearBeauty(p, target, now))}
        />
      ) : null}
      {task.modal}
    </View>
  );
}

/* ================================================================== Phụ đề tự động */

const CAPTION_PAGE = 20;

function linesFrom(list: TextOverlay[]): CaptionLine[] {
  return list.map((o) => ({ startMs: o.startMs, endMs: o.endMs, text: o.text, words: o.words ?? [] }));
}

/** Gắn mã mới cho lớp phụ đề trùng mã hoặc thiếu mã. */
function withIds(list: TextOverlay[], taken: Set<string>): TextOverlay[] {
  return list.map((o) => {
    // Giữ tiền tố `cap-` của luồng S (nhận ra lớp phụ đề theo mã).
    const id = o.id && !taken.has(o.id) ? o.id : `cap-${uid()}`;
    taken.add(id);
    return { ...o, id };
  });
}

const CaptionRow = memo(function CaptionRow({
  o,
  editing,
  onEdit,
  onSave,
}: {
  o: TextOverlay;
  editing: boolean;
  onEdit: (id: string) => void;
  onSave: (id: string, text: string) => void;
}) {
  const [v, setV] = useState(o.text);
  useEffect(() => setV(o.text), [o.text]);
  if (editing) {
    return (
      <View style={{ gap: 6 }}>
        <TextField value={v} onChangeText={setV} autoFocus multiline maxLength={200} />
        <Button title={e3.captions.save} onPress={() => onSave(o.id, v)} />
      </View>
    );
  }
  return <ListItem title={o.text} subtitle={`${sec(o.startMs)} – ${sec(o.endMs)} giây`} onPress={() => onEdit(o.id)} />;
});

export function CaptionsBody({
  project,
  apply,
  toast,
}: {
  project: Project;
  apply: Apply;
  toast: (s: string) => void;
}) {
  const [model, setModel] = useState<{ ready: boolean; sizeBytes: number } | null>(null);
  const [lang, setLang] = useState<CaptionLanguage>('vi');
  const styles = useMemo(() => captionStyles(), []);
  const [style, setStyle] = useState(styles[0]?.id ?? 'default');
  const [shown, setShown] = useState(CAPTION_PAGE);
  const [editing, setEditing] = useState<string | null>(null);
  const task = useLongTask();
  const list = useMemo(() => captionOverlays(project), [project]);
  const hasAudio = project.main.some((c) => c.type === 'video' && (c.volume ?? 1) > 0) || !!project.audio?.length;

  useEffect(() => {
    let alive = true;
    captionModelStatus()
      .then((s) => alive && setModel(s))
      .catch(() => alive && setModel({ ready: false, sizeBytes: 0 }));
    return () => {
      alive = false;
    };
  }, []);

  const download = async () => {
    const res = await task.run(
      e3.captions.modelDownloading,
      undefined,
      (onP) => downloadCaptionModel(onP),
      cancelSpeech,
    );
    if (res.ok) setModel((m) => ({ ready: true, sizeBytes: m?.sizeBytes ?? 0 }));
    else if (!res.cancelled) toast(e3.captions.modelFail);
  };

  const insert = (overlays: TextOverlay[]) => {
    const taken = new Set((project.overlays ?? []).filter((o) => !isCaption(o)).map((o) => o.id));
    const ready = withIds(overlays, taken);
    apply((p, now) => insertCaptions(p, ready, now));
    return ready.length;
  };

  const create = async () => {
    const res = await task.run(
      e3.captions.running,
      e3.captions.runningBody,
      (onP) => transcribe(project, lang, onP),
      cancelSpeech,
    );
    if (!res.ok) {
      if (!res.cancelled) toast(e3.captions.fail);
      return;
    }
    if (!res.value.length) {
      toast(e3.captions.none);
      return;
    }
    try {
      const n = insert(buildCaptionOverlays(res.value, style, await styleOpts(style)));
      toast(e3.captions.done(n));
    } catch {
      toast(e3.captions.fail);
    }
  };

  /** Phông của kiểu phụ đề (copy ra máy khi cần) và khung dự án để đặt vị trí. */
  const styleOpts = async (id: string) => {
    const fontId = styles.find((x) => x.id === id)?.fontId;
    const fontUri = fontId ? (await prepareFonts([fontId]).catch(() => null))?.(fontId) : undefined;
    return { fontUri, aspect: project.canvas.aspect };
  };

  const restyle = async (id: string) => {
    setStyle(id);
    if (!list.length) return;
    try {
      insert(buildCaptionOverlays(linesFrom(list), id, await styleOpts(id)));
    } catch {
      toast(e3.captions.fail);
    }
  };

  const onSave = useCallback(
    (id: string, text: string) => {
      apply((p, now) => updateCaptionText(p, id, text, now));
      setEditing(null);
    },
    [apply],
  );

  const ready = !!model?.ready;
  return (
    <View style={{ gap: 12 }}>
      <T v="caption" muted>
        {e3.captions.hint}
      </T>
      {!hasAudio ? (
        <T v="caption" muted>
          {e3.captions.noAudio}
        </T>
      ) : null}
      {model && !ready ? (
        <>
          <T v="body">{e3.captions.modelNeed(Math.max(1, Math.round(model.sizeBytes / 1_000_000)))}</T>
          <Button
            title={e3.captions.modelDownload}
            icon="download"
            onPress={() => void download()}
            loading={task.busy}
          />
        </>
      ) : null}
      {ready ? (
        <>
          <T v="caption" muted weight="semibold">
            {e3.captions.language}
          </T>
          <Segmented
            options={[
              { key: 'vi', label: e3.captions.langVi },
              { key: 'en', label: e3.captions.langEn },
              { key: 'auto', label: e3.captions.langAuto },
            ]}
            value={lang}
            onChange={setLang}
          />
          <T v="caption" muted weight="semibold">
            {e3.captions.style}
          </T>
          <Chips scroll>
            {styles.map((s) => (
              <Chip key={s.id} label={s.name} selected={style === s.id} onPress={() => void restyle(s.id)} />
            ))}
          </Chips>
          <Button
            title={list.length ? e3.captions.recreate : e3.captions.create}
            icon="message-square"
            onPress={() => void create()}
            disabled={!hasAudio}
            loading={task.busy}
          />
        </>
      ) : null}
      {list.length ? (
        <>
          <T v="caption" muted>
            {e3.captions.lines(list.length)}
          </T>
          {/* Phân trang 20 dòng: bảng nằm trong ScrollView của Sheet nên không dùng danh sách ảo được. */}
          {list.slice(0, shown).map((o) => (
            <CaptionRow key={o.id} o={o} editing={editing === o.id} onEdit={setEditing} onSave={onSave} />
          ))}
          {list.length > shown ? (
            <Button title={e3.captions.more} variant="secondary" onPress={() => setShown((n) => n + CAPTION_PAGE)} />
          ) : null}
          <Button
            title={e3.captions.clear}
            variant="danger"
            icon="trash-2"
            onPress={() => apply((p, now) => clearCaptions(p, now))}
          />
        </>
      ) : null}
      {task.modal}
    </View>
  );
}

/* ================================================================== Đọc chữ thành giọng */

export function TtsBody({
  project,
  timeMs,
  apply,
  toast,
  onAdded,
}: {
  project: Project;
  timeMs: number;
  apply: Apply;
  toast: (s: string) => void;
  onAdded: (audioId: string) => void;
}) {
  const [text, setText] = useState('');
  const [voices, setVoices] = useState<TtsVoice[]>([]);
  const [voice, setVoice] = useState<string | undefined>(undefined);
  const [rate, setRate] = useState(1);
  const [pitch, setPitch] = useState(1);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    void ttsVoices().then((v) => alive && setVoices(v.slice(0, 30)));
    return () => {
      alive = false;
    };
  }, []);
  const add = async () => {
    const s = text.trim();
    if (!s || busy) return;
    setBusy(true);
    try {
      const r = await synthesize(s, { voice, rate, pitch });
      const id = uid();
      // File giọng đọc nằm trong bộ nhớ đệm: chuyển vào thư mục của app như file người dùng chọn.
      const uri = keepFile(r.uri, 'voice.m4a');
      const title = e3.tts.title(s.slice(0, 40));
      apply((p, now) => addVoiceAudio(p, id, { uri, durationMs: r.durationMs, title }, timeMs, now));
      toast(e3.tts.added);
      onAdded(id);
    } catch {
      toast(e3.tts.fail);
    } finally {
      setBusy(false);
    }
  };
  const empty = !project.main.length;
  const canPreview = speakReady();
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => () => stopSpeaking(), []);
  const preview = async () => {
    const s = text.trim();
    if (!s) return;
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    try {
      await speak(s, { voice, rate, pitch });
    } catch {
      toast(e3.tts.fail);
    } finally {
      setSpeaking(false);
    }
  };
  return (
    <View style={{ gap: 12 }}>
      <T v="caption" muted>
        {e3.tts.hint}
      </T>
      <TextField
        label={e3.tts.text}
        value={text}
        onChangeText={setText}
        multiline
        maxLength={1000}
        placeholder={e3.tts.placeholder}
      />
      {voices.length ? (
        <>
          <T v="caption" muted weight="semibold">
            {e3.tts.voice}
          </T>
          <Chips scroll>
            <Chip label={e3.tts.voiceDefault} selected={!voice} onPress={() => setVoice(undefined)} />
            {voices.map((v) => (
              <Chip key={v.id} label={v.name ?? v.id} selected={voice === v.id} onPress={() => setVoice(v.id)} />
            ))}
          </Chips>
        </>
      ) : null}
      <SliderRow
        label={e3.tts.rate}
        shown={`${rate.toLocaleString('vi-VN')}x`}
        fraction={(rate - 0.5) / 1.5}
        onChange={(f) => setRate(Math.round((0.5 + f * 1.5) * 10) / 10)}
      />
      <SliderRow
        label={e3.tts.pitch}
        shown={`${pitch.toLocaleString('vi-VN')}x`}
        fraction={(pitch - 0.5) / 1.5}
        onChange={(f) => setPitch(Math.round((0.5 + f * 1.5) * 10) / 10)}
      />
      {canPreview ? (
        <Button
          title={speaking ? e3.tts.stop : e3.tts.preview}
          icon={speaking ? 'square' : 'play'}
          variant="secondary"
          onPress={() => void preview()}
          disabled={!text.trim()}
        />
      ) : null}
      <Button
        title={e3.tts.add}
        icon="mic"
        onPress={() => void add()}
        loading={busy}
        disabled={!text.trim() || empty}
      />
    </View>
  );
}

/* ================================================================== Chuyển động lặp */

const LOOP_ICONS: Record<OverlayLoopType, IconName> = {
  bounce: 'arrow-up',
  pulse: 'maximize-2',
  spin: 'rotate-cw',
  wiggle: 'shuffle',
  float: 'cloud',
  swing: 'git-commit',
  heartbeat: 'heart',
  blink: 'eye',
};

export function LoopBody({ overlay, apply }: { overlay: Overlay; apply: Apply }) {
  const loop = overlay.loop;
  const speed = loop?.speed ?? 1;
  const amount = loop?.amount ?? 0.5;
  const set = (l: Parameters<typeof setOverlayLoop>[2], key?: string) =>
    apply((p, now) => setOverlayLoop(p, overlay.id, l, now), key);
  return (
    <View style={{ gap: 12 }}>
      <T v="caption" muted>
        {e3.loop.hint}
      </T>
      <Grid>
        <Tile label={e3.loop.none} icon="slash" selected={!loop} onPress={() => set(null)} />
        {LOOP_PRESETS.map((l) => (
          <Tile
            key={l.type}
            label={l.name}
            icon={LOOP_ICONS[l.type]}
            selected={loop?.type === l.type}
            onPress={() => set(defaultLoop(l.type))}
          />
        ))}
      </Grid>
      {loop ? (
        <>
          <SliderRow
            label={e3.loop.speed}
            shown={`${speed.toLocaleString('vi-VN')}x`}
            fraction={(speed - LOOP_SPEED_MIN) / (LOOP_SPEED_MAX - LOOP_SPEED_MIN)}
            onChange={(f) =>
              set(
                { ...loop, speed: Math.round((LOOP_SPEED_MIN + f * (LOOP_SPEED_MAX - LOOP_SPEED_MIN)) * 4) / 4 },
                `loop-s-${overlay.id}`,
              )
            }
          />
          <SliderRow
            label={e3.loop.amount}
            shown={pct(amount)}
            fraction={amount}
            onChange={(f) => set({ ...loop, amount: f }, `loop-a-${overlay.id}`)}
          />
        </>
      ) : null}
    </View>
  );
}

/* ================================================================== Bộ chọn phông có xem trước */

const FontCard = memo(function FontCard({
  font,
  selected,
  locked,
  onPress,
}: {
  font: FontInfo;
  selected: boolean;
  locked: boolean;
  onPress: (id: string) => void;
}) {
  const { c } = useTheme();
  // Chỉ nạp phông khi thẻ hiện ra (FlashList dựng thẻ trong vùng nhìn thấy).
  const family = useFontFamily(font.id);
  return (
    <Pressable
      onPress={() => onPress(font.id)}
      accessibilityRole="button"
      accessibilityLabel={font.name}
      accessibilityState={{ selected }}
      style={{
        width: 112,
        height: 84,
        marginRight: 8,
        borderRadius: radius.md,
        backgroundColor: c.surface2,
        borderWidth: 2,
        borderColor: selected ? c.a : 'transparent',
        padding: 8,
        justifyContent: 'space-between',
      }}
    >
      <Text numberOfLines={1} style={{ color: c.ink, fontSize: 22, fontFamily: family }}>
        {e3.font.preview}
      </Text>
      <Text numberOfLines={1} style={{ color: c.inkMuted, fontSize: 10, fontFamily: family }}>
        {FONT_SAMPLE}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {locked ? <Icon name="lock" size={10} color={c.inkMuted} /> : null}
        <T v="micro" numberOfLines={1} style={{ fontSize: 10, letterSpacing: 0, flex: 1 }}>
          {font.name}
        </T>
      </View>
    </Pressable>
  );
});

/** Bộ chọn phông: nhóm phông và dải thẻ xem trước cuộn ngang (FlashList, chỉ nạp phông của thẻ đang hiện). */
export function FontPicker({
  selectedId,
  onPick,
  isLocked,
}: {
  selectedId: string | undefined;
  onPick: (id: string) => void;
  isLocked: (id: string) => boolean;
}) {
  const [cat, setCat] = useState<FontCategory | null>(null);
  const data = useMemo(() => fontsIn(cat), [cat]);
  return (
    <View style={{ gap: 8 }}>
      <Chips scroll>
        <Chip label={e3.font.all} selected={cat === null} onPress={() => setCat(null)} />
        {FONT_CATEGORIES.map((x) => (
          <Chip key={x.id} label={x.name} selected={cat === x.id} onPress={() => setCat(x.id)} />
        ))}
      </Chips>
      <View style={{ height: 88 }}>
        <FlashList
          horizontal
          data={data}
          keyExtractor={(f) => f.id}
          extraData={selectedId}
          showsHorizontalScrollIndicator={false}
          renderItem={({ item }) => (
            <FontCard font={item} selected={item.id === selectedId} locked={isLocked(item.id)} onPress={onPick} />
          )}
        />
      </View>
    </View>
  );
}

/* ================================================================== Bộ lọc phim */

const LookTile = memo(function LookTile({
  look,
  selected,
  onPress,
}: {
  look: Look;
  selected: boolean;
  onPress: (l: Look) => void;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={() => onPress(look)}
      accessibilityRole="button"
      accessibilityLabel={look.name}
      accessibilityState={{ selected }}
      style={{ width: 68, alignItems: 'center', gap: 6 }}
    >
      <View
        style={{
          width: 60,
          height: 60,
          borderRadius: radius.md,
          borderWidth: 2,
          borderColor: selected ? c.a : 'transparent',
          overflow: 'hidden',
          flexDirection: 'row',
        }}
      >
        {look.swatch.map((col, i) => (
          <View key={i} style={{ flex: 1, backgroundColor: col }} />
        ))}
      </View>
      <T v="caption" numberOfLines={1} color={selected ? c.a : undefined} style={{ fontSize: 11 }}>
        {look.name}
      </T>
    </Pressable>
  );
});

/** Lưới bộ lọc phim theo nhóm, và độ mạnh của bộ lọc đang dùng. `clip` null: áp cho cả video. */
export function FilmLooksBody({
  project,
  clip,
  apply,
  toast,
}: {
  project: Project;
  clip: MainClip | null;
  apply: Apply;
  toast: (s: string) => void;
}) {
  const f = clip ? clip.filter : project.filter;
  const curId = lookIdOf(f?.lut);
  const [group, setGroup] = useState<LookGroup>(() => LOOKS.find((l) => l.id === curId)?.group ?? 'film');
  const items = useMemo(() => looksIn(group), [group]);
  const amount = f?.lut ? (f.intensity ?? 1) : LOOK_DEFAULT_INTENSITY;
  const target = clip ? clip.id : null;
  const pick = useCallback(
    async (l: Look) => {
      if (l.id === curId) {
        apply((p, now) => setLook(p, target, null, 0, now));
        return;
      }
      const uri = await prepareLook(l.id);
      if (!uri) {
        toast(e3.filter.lookFail);
        return;
      }
      apply((p, now) => setLook(p, target, uri, amount, now));
    },
    [apply, target, curId, amount, toast],
  );
  return (
    <View style={{ gap: 12 }}>
      <Chips scroll>
        {LOOK_GROUPS.map((g) => (
          <Chip key={g.id} label={g.name} selected={g.id === group} onPress={() => setGroup(g.id)} />
        ))}
      </Chips>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, rowGap: 12 }}>
        {items.map((l) => (
          <LookTile key={l.id} look={l} selected={l.id === curId} onPress={pick} />
        ))}
      </View>
      {f?.lut ? (
        <SliderRow
          label={e3.filter.amount}
          shown={pct(amount)}
          fraction={amount}
          onChange={(x) => {
            const uri = f.lut!;
            apply((p, now) => setLook(p, target, uri, x, now), `look-${target}`);
          }}
        />
      ) : null}
    </View>
  );
}

/* ================================================================== Nhãn dán vector */

const VectorTile = memo(function VectorTile({
  sticker,
  onPress,
}: {
  sticker: VectorSticker;
  onPress: (s: VectorSticker) => void;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={() => onPress(sticker)}
      accessibilityRole="button"
      accessibilityLabel={sticker.name}
      style={({ pressed }) => ({
        width: 64,
        height: 64,
        borderRadius: radius.sm,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? c.surface2 : '#2b2838',
      })}
    >
      <StickerArt sticker={sticker} size={52} />
    </Pressable>
  );
});

/** Lưới nhãn dán vector theo nhóm (15 mỗi nhóm). Chọn thì dựng PNG một lần rồi thêm nhãn tại đầu phát. */
export function VectorStickerBody({
  timeMs,
  apply,
  toast,
  onAdded,
}: {
  timeMs: number;
  apply: Apply;
  toast: (s: string) => void;
  onAdded: (id: string) => void;
}) {
  const [group, setGroup] = useState<VectorStickerGroup>('shapes');
  const items = useMemo(() => vectorStickersIn(group), [group]);
  const raster = useStickerRasterizer();
  const [busy, setBusy] = useState(false);
  const pick = useCallback(
    async (s: VectorSticker) => {
      if (busy) return;
      setBusy(true);
      try {
        const uri = await raster.render(s);
        const id = uid();
        apply((p, now) => addImageSticker(p, id, uri, timeMs, vectorStickerWidth(s), now));
        onAdded(id);
      } catch {
        toast(e3.sticker.fail);
      } finally {
        setBusy(false);
      }
    },
    [busy, raster, apply, timeMs, onAdded, toast],
  );
  return (
    <View style={{ gap: 12 }}>
      <Chips scroll>
        {VECTOR_STICKER_GROUPS.map((g) => (
          <Chip key={g.id} label={g.name} selected={g.id === group} onPress={() => setGroup(g.id)} />
        ))}
      </Chips>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, opacity: busy ? 0.5 : 1 }}>
        {items.map((s) => (
          <VectorTile key={s.id} sticker={s} onPress={pick} />
        ))}
      </View>
      {raster.host}
    </View>
  );
}
