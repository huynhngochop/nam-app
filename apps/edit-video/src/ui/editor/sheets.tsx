/**
 * Bảng chỉnh đợt 2 của màn chỉnh sửa: hiệu ứng hình (đoạn và rãnh hiệu ứng), hoạt ảnh vào/ra, điều chỉnh màu, xoay/lật,
 * nhãn dán emoji, mẫu chữ, thời gian hiện. Mỗi thay đổi đi qua `apply` với một thao tác thuần trong ops.ts.
 * Thanh trượt truyền `mergeKey` để cả lần kéo chỉ thành một bước hoàn tác.
 */
import React, { memo, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, Chip, Chips, Icon, ListItem, Segmented, Slider, Stepper, T, radius, useTheme } from '@nam/ui';
import type { IconName } from '@nam/ui';
import { uid } from '@nam/core';
import {
  CLIP_ANIMATIONS,
  DEFAULT_ANIMATION_MS,
  DEFAULT_CLIP_ANIMATION_MS,
  DEFAULT_EFFECT_INTENSITY,
  EFFECT_GROUPS,
  MAX_EFFECTS_PER_CLIP,
  TEXT_ANIMATIONS,
  VIDEO_EFFECTS,
  type EffectGroup,
} from '../../engine/catalog';
import { engineAvailable } from '../../engine';
import type {
  ClipAnimationType,
  MainClip,
  Overlay,
  Project,
  TextAnimationType,
  TimedEffect,
  VideoEffectType,
} from '../../engine/types';
import {
  ADJUST_KEYS,
  ZOOM_MAX,
  ZOOM_MIN,
  addSticker,
  addTextFromPreset,
  addTimedEffect,
  adjustRange,
  applyTextPreset,
  effectName,
  flipClip,
  projectMs,
  resetAdjust,
  rotateClip,
  setAdjust,
  setClipAnimation,
  setClipEffectIntensity,
  setClipZoom,
  setFit,
  setOverlayAnimation,
  toggleClipEffect,
  updateOverlay,
  updateTimedEffect,
  type AdjustKey,
  type Side,
} from '../../editor/ops';
import { STICKER_GROUPS } from '../../editor/stickers';
import { TEXT_PRESETS, type TextPreset } from '../../editor/textPresets';
import { editor2 as e2 } from '../../i18n/editor2';
import { t } from '../../i18n';
import { isPremiumFont } from '../../monetize';
import { FONT_NAMES, prepareFonts } from '../../templates-fonts';
import { UnlockSheet, perksNow, usePerks } from '../perks';

export type Apply = (f: (p: Project, now: number) => Project, mergeKey?: string) => void;

const sec = (ms: number) => Math.round(ms / 100) / 10;
const fmtSec = (s: number) => `${s.toLocaleString('vi-VN')} giây`;

/* ------------------------------------------------------------------ Ô chọn chung */

const GROUP_LOOK: Record<EffectGroup, { icon: IconName; color: string }> = {
  basic: { icon: 'aperture', color: '#4b5b8f' },
  beat: { icon: 'activity', color: '#b23a6b' },
  retro: { icon: 'tv', color: '#8a6a2b' },
  art: { icon: 'feather', color: '#2f7d6b' },
  light: { icon: 'sun', color: '#c46a1f' },
};

/** Ô vuông có biểu tượng và tên, dùng cho hiệu ứng và hoạt ảnh. */
const Tile = memo(function Tile({
  label,
  icon,
  color,
  selected,
  badge,
  onPress,
}: {
  label: string;
  icon: IconName;
  color?: string;
  selected: boolean;
  badge?: string;
  onPress: () => void;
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
          backgroundColor: color ?? c.surface2,
          borderWidth: 2,
          borderColor: selected ? c.a : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={icon} size={22} color={color ? '#ffffff' : c.ink} />
        {badge ? (
          <View
            style={{
              position: 'absolute',
              top: 3,
              right: 3,
              minWidth: 16,
              height: 16,
              borderRadius: 8,
              backgroundColor: c.a,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <T v="micro" color={c.onAccent} style={{ fontSize: 10, letterSpacing: 0 }}>
              {badge}
            </T>
          </View>
        ) : null}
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

/** Lưới hiệu ứng có tab theo nhóm. `badgeOf` trả về số thứ tự nếu hiệu ứng đang bật. */
function EffectGrid({
  isOn,
  badgeOf,
  onPick,
}: {
  isOn: (id: VideoEffectType) => boolean;
  badgeOf?: (id: VideoEffectType) => string | undefined;
  onPick: (id: VideoEffectType) => void;
}) {
  const [group, setGroup] = useState<EffectGroup>('basic');
  const items = useMemo(() => VIDEO_EFFECTS.filter((x) => x.group === group), [group]);
  const look = GROUP_LOOK[group];
  return (
    <View style={{ gap: 12 }}>
      <Chips scroll>
        {EFFECT_GROUPS.map((g) => (
          <Chip key={g.id} label={g.name} selected={g.id === group} onPress={() => setGroup(g.id)} />
        ))}
      </Chips>
      <Grid>
        {items.map((x) => (
          <Tile
            key={x.id}
            label={x.name}
            icon={look.icon}
            color={look.color}
            selected={isOn(x.id)}
            badge={badgeOf?.(x.id)}
            onPress={() => onPick(x.id)}
          />
        ))}
      </Grid>
      {!engineAvailable ? (
        <T v="caption" muted>
          {e2.sheet.engineHint}
        </T>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ Hiệu ứng */

export function ClipEffectsBody({ clip, apply, toast }: { clip: MainClip; apply: Apply; toast: (s: string) => void }) {
  const list = clip.effects ?? [];
  return (
    <View style={{ gap: 14 }}>
      <T v="caption" muted>
        {e2.sheet.effectsClipHint(MAX_EFFECTS_PER_CLIP)}
      </T>
      <EffectGrid
        isOn={(id) => list.some((e) => e.type === id)}
        badgeOf={(id) => {
          const i = list.findIndex((e) => e.type === id);
          return i >= 0 ? String(i + 1) : undefined;
        }}
        onPick={(id) => {
          if (!list.some((e) => e.type === id) && list.length >= MAX_EFFECTS_PER_CLIP) {
            toast(e2.sheet.effectsFull(MAX_EFFECTS_PER_CLIP));
            return;
          }
          apply((p, now) => toggleClipEffect(p, clip.id, id, now));
        }}
      />
      {list.map((e) => {
        const v = e.intensity ?? DEFAULT_EFFECT_INTENSITY;
        return (
          <View key={e.type} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Slider
                label={`${effectName(e.type)}: ${Math.round(v * 100)}%`}
                value={v}
                onChange={(x) =>
                  apply((p, now) => setClipEffectIntensity(p, clip.id, e.type, x, now), `fx-${clip.id}-${e.type}`)
                }
              />
            </View>
            <T v="caption" style={{ width: 96 }} numberOfLines={1}>
              {effectName(e.type)} {Math.round(v * 100)}%
            </T>
          </View>
        );
      })}
    </View>
  );
}

export function TimedEffectNewBody({
  timeMs,
  apply,
  onAdded,
}: {
  timeMs: number;
  apply: Apply;
  onAdded: (id: string) => void;
}) {
  return (
    <View style={{ gap: 12 }}>
      <T v="caption" muted>
        {e2.sheet.effectsTimedHint}
      </T>
      <EffectGrid
        isOn={() => false}
        onPick={(type) => {
          const id = uid();
          apply((p, now) => addTimedEffect(p, id, type, timeMs, now));
          onAdded(id);
        }}
      />
    </View>
  );
}

export function TimedEffectEditBody({ effect, apply }: { effect: TimedEffect; apply: Apply }) {
  const v = effect.intensity ?? DEFAULT_EFFECT_INTENSITY;
  const speed = effect.speed ?? 1;
  const set = (patch: Partial<TimedEffect>, key?: string) =>
    apply((p, now) => updateTimedEffect(p, effect.id, patch, now), key);
  return (
    <View style={{ gap: 14 }}>
      <EffectGrid isOn={(id) => id === effect.type} onPick={(type) => set({ type })} />
      <T v="caption">
        {e2.item.intensity}: {Math.round(v * 100)}%
      </T>
      <Slider
        label={`${e2.item.intensity}: ${Math.round(v * 100)}%`}
        value={v}
        onChange={(x) => set({ intensity: x }, `tfx-i-${effect.id}`)}
      />
      <T v="caption">
        {e2.sheet.effectSpeed}: {speed.toLocaleString('vi-VN')}x
      </T>
      <Slider
        label={`${e2.sheet.effectSpeed}: ${speed}x`}
        value={(speed - 0.25) / 3.75}
        onChange={(x) => set({ speed: Math.round((0.25 + x * 3.75) * 4) / 4 }, `tfx-s-${effect.id}`)}
      />
    </View>
  );
}

/* ------------------------------------------------------------------ Hoạt ảnh */

function AnimationPicker<K extends string>({
  items,
  side,
  setSide,
  current,
  ms,
  maxMs,
  onPick,
  onLength,
}: {
  items: readonly { id: K; name: string }[];
  side: Side;
  setSide: (s: Side) => void;
  current: K | 'none';
  ms: number;
  maxMs: number;
  onPick: (id: K) => void;
  onLength: (ms: number) => void;
}) {
  return (
    <View style={{ gap: 14 }}>
      <Segmented
        options={[
          { key: 'in', label: e2.sheet.animIn },
          { key: 'out', label: e2.sheet.animOut },
        ]}
        value={side}
        onChange={setSide}
      />
      <Grid>
        {items.map((x) => (
          <Tile
            key={x.id}
            label={x.name}
            icon={x.id === 'none' ? 'slash' : side === 'in' ? 'log-in' : 'log-out'}
            selected={current === x.id}
            onPress={() => onPick(x.id)}
          />
        ))}
      </Grid>
      {current !== 'none' ? (
        <ListItem
          title={e2.sheet.animLength}
          divider={false}
          right={
            <Stepper
              value={sec(ms)}
              min={0.1}
              max={Math.max(0.2, sec(maxMs))}
              step={0.1}
              format={fmtSec}
              onChange={(v) => onLength(Math.round(v * 1000))}
            />
          }
        />
      ) : null}
    </View>
  );
}

export function ClipAnimationBody({ clip, clipMs, apply }: { clip: MainClip; clipMs: number; apply: Apply }) {
  const [side, setSide] = useState<Side>('in');
  const anim = side === 'in' ? clip.animationIn : clip.animationOut;
  const ms = anim?.durationMs ?? DEFAULT_CLIP_ANIMATION_MS;
  const set = (type: ClipAnimationType, len = ms) =>
    apply((p, now) => setClipAnimation(p, clip.id, side, type, len, now));
  return (
    <AnimationPicker
      items={CLIP_ANIMATIONS}
      side={side}
      setSide={setSide}
      current={anim?.type ?? 'none'}
      ms={ms}
      maxMs={Math.min(5000, clipMs / 2)}
      onPick={(id) => set(id)}
      onLength={(len) => anim && set(anim.type, len)}
    />
  );
}

export function OverlayAnimationBody({ overlay, apply }: { overlay: Overlay; apply: Apply }) {
  const [side, setSide] = useState<Side>('in');
  const anim = side === 'in' ? overlay.animationIn : overlay.animationOut;
  const ms = anim?.durationMs ?? DEFAULT_ANIMATION_MS;
  const set = (type: TextAnimationType, len = ms) =>
    apply((p, now) => setOverlayAnimation(p, overlay.id, side, type, len, now));
  return (
    <AnimationPicker
      items={TEXT_ANIMATIONS}
      side={side}
      setSide={setSide}
      current={anim?.type ?? 'none'}
      ms={ms}
      maxMs={Math.min(3000, (overlay.endMs - overlay.startMs) / 2)}
      onPick={(id) => set(id)}
      onLength={(len) => anim && set(anim.type, len)}
    />
  );
}

/* ------------------------------------------------------------------ Điều chỉnh */

export function AdjustBody({ project, clip, apply }: { project: Project; clip: MainClip | null; apply: Apply }) {
  const adjust = (clip ? clip.filter?.adjust : project.filter?.adjust) ?? {};
  const target = clip ? clip.id : null;
  const show = (k: AdjustKey, v: number) => (k === 'hue' ? `${Math.round(v)}°` : `${Math.round(v * 100)}`);
  return (
    <View style={{ gap: 12 }}>
      <T v="caption" muted>
        {clip ? e2.sheet.adjustClip : e2.sheet.adjustAll}
      </T>
      {ADJUST_KEYS.map((k) => {
        const r = adjustRange(k);
        const v = adjust[k] ?? 0;
        const label = `${e2.adjust[k]}: ${show(k, v)}`;
        return (
          <View key={k} style={{ gap: 4 }}>
            <T v="caption">{label}</T>
            <Slider
              label={label}
              step={0.01}
              value={(v - r.min) / (r.max - r.min)}
              onChange={(x) =>
                apply((p, now) => setAdjust(p, target, k, r.min + x * (r.max - r.min), now), `adj-${target}-${k}`)
              }
            />
          </View>
        );
      })}
      <Button
        title={e2.sheet.adjustReset}
        variant="secondary"
        icon="refresh-ccw"
        onPress={() => apply((p, now) => resetAdjust(p, target, now))}
      />
    </View>
  );
}

/* ------------------------------------------------------------------ Xoay, lật, phóng */

export function TransformBody({ clip, apply }: { clip: MainClip; apply: Apply }) {
  const hasMotion = !!clip.motion?.keyframes.length;
  const scale = clip.transform?.scale ?? 1;
  return (
    <View style={{ gap: 14 }}>
      <Grid>
        <Tile
          label={e2.sheet.rotate}
          icon="rotate-cw"
          selected={false}
          onPress={() => apply((p, now) => rotateClip(p, clip.id, now))}
        />
        <Tile
          label={e2.sheet.flipH}
          icon="columns"
          selected={!!clip.flipH}
          onPress={() => apply((p, now) => flipClip(p, clip.id, 'h', now))}
        />
        <Tile
          label={e2.sheet.flipV}
          icon="server"
          selected={!!clip.flipV}
          onPress={() => apply((p, now) => flipClip(p, clip.id, 'v', now))}
        />
        <Tile
          label={e2.sheet.fitCover}
          icon="maximize"
          selected={(clip.fit ?? 'cover') === 'cover'}
          onPress={() => apply((p, now) => setFit(p, clip.id, 'cover', now))}
        />
        <Tile
          label={e2.sheet.fitContain}
          icon="minimize"
          selected={clip.fit === 'contain'}
          onPress={() => apply((p, now) => setFit(p, clip.id, 'contain', now))}
        />
      </Grid>
      {hasMotion ? (
        <T v="caption" muted>
          {e2.sheet.zoomMotion}
        </T>
      ) : (
        <View style={{ gap: 4 }}>
          <T v="caption">
            {e2.sheet.zoom}: {Math.round(scale * 100)}%
          </T>
          <Slider
            label={`${e2.sheet.zoom}: ${Math.round(scale * 100)}%`}
            step={0.01}
            value={(scale - ZOOM_MIN) / (ZOOM_MAX - ZOOM_MIN)}
            onChange={(x) =>
              apply((p, now) => setClipZoom(p, clip.id, ZOOM_MIN + x * (ZOOM_MAX - ZOOM_MIN), now), `zoom-${clip.id}`)
            }
          />
        </View>
      )}
    </View>
  );
}

/* ------------------------------------------------------------------ Nhãn dán */

/** Lưới emoji có tab theo nhóm. Không tốn dung lượng: emoji vẽ bằng phông của máy. */
export function StickerBody({ onPick }: { onPick: (emoji: string) => void }) {
  const { c } = useTheme();
  const [group, setGroup] = useState(STICKER_GROUPS[0].id);
  const g = STICKER_GROUPS.find((x) => x.id === group) ?? STICKER_GROUPS[0];
  return (
    <View style={{ gap: 12 }}>
      <Chips scroll>
        {STICKER_GROUPS.map((x) => (
          <Chip key={x.id} label={x.name} selected={x.id === group} onPress={() => setGroup(x.id)} />
        ))}
      </Chips>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {g.items.map((em) => (
          <Pressable
            key={em}
            onPress={() => onPick(em)}
            accessibilityRole="button"
            accessibilityLabel={`${e2.sheet.stickers} ${em}`}
            style={({ pressed }) => ({
              width: 52,
              height: 52,
              borderRadius: radius.sm,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed ? c.surface2 : 'transparent',
            })}
          >
            <Text style={{ fontSize: 32 }}>{em}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function addStickerAt(apply: Apply, emoji: string, timeMs: number): string {
  const id = uid();
  apply((p, now) => addSticker(p, id, emoji, timeMs, now));
  return id;
}

/* ------------------------------------------------------------------ Mẫu chữ */

const PresetTile = memo(function PresetTile({
  preset,
  locked,
  selected,
  onPress,
}: {
  preset: TextPreset;
  locked: boolean;
  selected: boolean;
  onPress: (p: TextPreset) => void;
}) {
  const { c } = useTheme();
  const s = preset.style;
  const glow = s.shadow?.color ?? s.stroke?.color;
  return (
    <Pressable
      onPress={() => onPress(preset)}
      accessibilityRole="button"
      accessibilityLabel={`${e2.sheet.textTemplates} ${preset.name}`}
      accessibilityState={{ selected }}
      style={{ width: 96, gap: 4, alignItems: 'center' }}
    >
      <View
        style={{
          width: 92,
          height: 64,
          borderRadius: radius.md,
          backgroundColor: '#2b2838',
          borderWidth: 2,
          borderColor: selected ? c.a : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        <Text
          numberOfLines={1}
          style={{
            color: s.color ?? '#FFFFFF',
            fontSize: 22,
            fontWeight: s.bold ? '800' : '600',
            fontStyle: s.italic ? 'italic' : 'normal',
            backgroundColor: s.box?.color ? argbToRgba(s.box.color) : undefined,
            paddingHorizontal: s.box ? 8 : 0,
            borderRadius: s.box ? 6 : 0,
            overflow: 'hidden',
            textShadowColor: glow ? argbToRgba(glow) : undefined,
            textShadowRadius: glow ? 4 : 0,
            textShadowOffset: s.shadow?.dx ? { width: 2, height: 2 } : { width: 0, height: 0 },
          }}
        >
          Aa
        </Text>
        {locked ? (
          <View style={{ position: 'absolute', top: 4, right: 4 }}>
            <Icon name="lock" size={12} color="#ffffff" />
          </View>
        ) : null}
      </View>
      <T v="caption" numberOfLines={1} style={{ fontSize: 11 }}>
        {preset.name}
      </T>
      <T v="micro" muted numberOfLines={1} style={{ fontSize: 9, letterSpacing: 0 }}>
        {preset.fontId ? (FONT_NAMES[preset.fontId] ?? preset.fontId) : t.editor.textFontSystem}
      </T>
    </Pressable>
  );
});

/** '#AARRGGBB' (kiểu của bộ máy) → 'rgba()' cho React Native, vì RN đọc '#RRGGBBAA'. */
export function argbToRgba(col: string): string {
  if (/^#[0-9a-f]{8}$/i.test(col)) {
    const a = parseInt(col.slice(1, 3), 16) / 255;
    const r = parseInt(col.slice(3, 5), 16);
    const g = parseInt(col.slice(5, 7), 16);
    const b = parseInt(col.slice(7, 9), 16);
    return `rgba(${r},${g},${b},${Math.round(a * 100) / 100})`;
  }
  return col;
}

/**
 * Lưới 30 mẫu chữ. `targetId` có: đổi kiểu cho chữ đó; không có: thêm chữ mới ở đầu phát rồi gọi `onAdded`.
 * Mẫu dùng phông cao cấp hỏi mở quyền lợi trước (luật ở src/monetize.ts).
 */
export function TextTemplateBody({
  project,
  targetId,
  timeMs,
  apply,
  onAdded,
}: {
  project: Project;
  targetId: string | null;
  timeMs: number;
  apply: Apply;
  onAdded: (id: string) => void;
}) {
  const perks = usePerks();
  const [ask, setAsk] = useState<TextPreset | null>(null);
  const [busy, setBusy] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const run = async (preset: TextPreset) => {
    if (busy) return;
    setBusy(true);
    try {
      const lookup = preset.fontId ? await prepareFonts([preset.fontId]) : null;
      const fontUri = preset.fontId && lookup ? lookup(preset.fontId) : undefined;
      setChosen(preset.id);
      if (targetId) {
        apply((p, now) => applyTextPreset(p, targetId, preset, fontUri, now));
      } else {
        const id = uid();
        apply((p, now) => addTextFromPreset(p, id, t.editor.textDefault, timeMs, preset, fontUri, now));
        onAdded(id);
      }
    } finally {
      setBusy(false);
    }
  };
  const pick = (preset: TextPreset) => {
    if (preset.fontId && isPremiumFont(preset.fontId) && !perksNow()) setAsk(preset);
    else void run(preset);
  };
  const empty = project.main.length === 0;
  return (
    <View style={{ gap: 12 }}>
      <T v="caption" muted>
        {targetId ? e2.sheet.textTemplatesApply : e2.sheet.textTemplatesHint}
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, rowGap: 12, opacity: empty ? 0.4 : 1 }}>
        {TEXT_PRESETS.map((x) => (
          <PresetTile
            key={x.id}
            preset={x}
            locked={!!x.fontId && isPremiumFont(x.fontId) && !perks.active}
            selected={chosen === x.id}
            onPress={empty ? () => {} : pick}
          />
        ))}
      </View>
      <UnlockSheet
        visible={!!ask}
        what={t.editor.textFontWhat}
        onClose={() => setAsk(null)}
        onUnlocked={() => ask && void run(ask)}
      />
    </View>
  );
}

/* ------------------------------------------------------------------ Thời gian hiện (chữ, nhãn dán, hiệu ứng) */

export function ItemDurationBody({
  item,
  project,
  apply,
}: {
  item: { kind: 'overlay' | 'effect'; id: string; startMs: number; endMs: number };
  project: Project;
  apply: Apply;
}) {
  const total = projectMs(project);
  const set = (patch: { startMs?: number; endMs?: number }) =>
    apply((p, now) =>
      item.kind === 'effect' ? updateTimedEffect(p, item.id, patch, now) : updateOverlay(p, item.id, patch, now),
    );
  return (
    <View style={{ gap: 12 }}>
      <ListItem
        title={t.editor.startAt}
        right={
          <Stepper
            value={sec(item.startMs)}
            min={0}
            max={Math.max(0, sec(item.endMs) - 0.1)}
            step={0.5}
            format={fmtSec}
            onChange={(v) => set({ startMs: Math.round(v * 1000) })}
          />
        }
      />
      <ListItem
        title={t.editor.endAt}
        divider={false}
        right={
          <Stepper
            value={sec(item.endMs)}
            min={sec(item.startMs) + 0.5}
            max={Math.max(0.5, sec(total))}
            step={0.5}
            format={fmtSec}
            onChange={(v) => set({ endMs: Math.round(v * 1000) })}
          />
        }
      />
    </View>
  );
}

/** Cỡ nhãn dán (thanh trượt, ngoài cử chỉ hai ngón trên khung xem trước). */
export function OverlaySizeBody({ overlay, apply }: { overlay: Overlay; apply: Apply }) {
  const s = overlay.scale ?? 1;
  return (
    <View style={{ gap: 4 }}>
      <T v="caption">
        {e2.sheet.size}: {Math.round(s * 100)}%
      </T>
      <Slider
        label={`${e2.sheet.size}: ${Math.round(s * 100)}%`}
        step={0.01}
        value={(s - 0.2) / 3.8}
        onChange={(x) =>
          apply(
            (p, now) => updateOverlay(p, overlay.id, { scale: Math.round((0.2 + x * 3.8) * 100) / 100 }, now),
            `ov-size-${overlay.id}`,
          )
        }
      />
    </View>
  );
}
