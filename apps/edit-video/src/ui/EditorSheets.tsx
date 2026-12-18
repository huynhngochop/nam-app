/**
 * Các bảng chỉnh trong màn chỉnh sửa (mở từ thanh công cụ dưới timeline). Mỗi bảng chỉ gọi `apply` với một thao tác
 * thuần trong ops.ts, nên mọi thay đổi đều hoàn tác được. Bảng của đợt 2 (hiệu ứng, hoạt ảnh, điều chỉnh, xoay/lật,
 * nhãn dán, mẫu chữ) nằm ở `src/ui/editor/sheets.tsx`.
 */
import React, { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Button, Chip, Chips, ListItem, Segmented, Sheet, Slider, Stepper, T, TextField, Toggle } from '@nam/ui';
import { uid } from '@nam/core';
import { TEXT_POSITIONS } from '../engine/catalog';
import { engineAvailable, probe } from '../engine';
import type {
  AspectRatio,
  AudioClip,
  MainClip,
  Project,
  TextAnimationType,
  TextOverlay,
  TransitionType,
} from '../editor/model';
import type { Overlay, TimedEffect } from '../engine/types';
import type { Selection } from '../editor/history';
import { ASPECTS } from '../editor/model';
import {
  addText,
  audioTitle,
  clipMs,
  updateOverlay,
  projectMs,
  removeAudio,
  setAspect,
  setBackground,
  setFilter,
  setMusic,
  setSpeed,
  setTransition,
  setTransitionAll,
  setVolume,
  updateAudio,
  updateText,
} from '../editor/ops';
import { BG_COLORS, FILTERS, SPEED_PRESETS, TEXT_ANIM_CHOICES, TEXT_COLORS, TRANSITION_CHOICES } from './catalog';
import { EffectChoice } from './components';
import { pickAudio } from './media';
import { t } from '../i18n';
import { isPremiumFont } from '../monetize';
import { FONT_NAMES, TEMPLATE_FONT_IDS, fontIdOf, prepareFonts } from '../templates-fonts';
import { UnlockSheet, perksNow, usePerks } from './perks';
import {
  AdjustBody,
  ClipAnimationBody,
  ClipEffectsBody,
  ItemDurationBody,
  OverlayAnimationBody,
  OverlaySizeBody,
  StickerBody,
  TextTemplateBody,
  TimedEffectEditBody,
  TimedEffectNewBody,
  TransformBody,
  addStickerAt,
  type Apply,
} from './editor/sheets';
import { editor2 as e2 } from '../i18n/editor2';

export type SheetKind =
  | 'text-new'
  | 'text-edit'
  | 'text-style'
  | 'text-duration'
  | 'music'
  | 'audio'
  | 'speed'
  | 'volume'
  | 'filter'
  | 'filter-all'
  | 'transition'
  | 'transition-all'
  | 'aspect'
  | 'background'
  // Đợt 2
  | 'clip-effects'
  | 'clip-animation'
  | 'adjust'
  | 'adjust-all'
  | 'transform'
  | 'stickers'
  | 'sticker-replace'
  | 'text-templates'
  | 'text-template-apply'
  | 'effect-new'
  | 'effect-edit'
  | 'overlay-animation'
  | 'item-duration'
  | 'overlay-size';

type Props = {
  kind: SheetKind | null;
  project: Project;
  clip: MainClip | null;
  text: TextOverlay | null;
  audio: AudioClip | null;
  /** Chữ hoặc nhãn dán đang chọn. */
  overlay: Overlay | null;
  /** Hiệu ứng trên rãnh hiệu ứng đang chọn. */
  effect: TimedEffect | null;
  timeMs: number;
  apply: Apply;
  onClose: () => void;
  onTextAdded: (id: string) => void;
  onSelect: (s: Selection) => void;
  /** Mở bảng khác ngay sau bảng này (ví dụ thêm mẫu chữ xong mở bảng nhập chữ). */
  openSheet: (k: SheetKind) => void;
  toast: (s: string) => void;
};

const sec = (ms: number) => Math.round(ms / 100) / 10;
const fmtSec = (s: number) => `${s.toLocaleString('vi-VN')} giây`;

function Row({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
    >
      {children}
    </ScrollView>
  );
}

/* ------------------------------------------------------------------ Chữ */

function TextEditBody({ initial, onDone }: { initial: string; onDone: (s: string) => void }) {
  const [v, setV] = useState(initial);
  return (
    <View style={{ gap: 12 }}>
      <TextField
        label={t.editor.textField}
        value={v}
        onChangeText={setV}
        autoFocus
        multiline
        maxLength={200}
        placeholder={t.editor.textDefault}
      />
      <Button title={t.common.done} onPress={() => onDone(v)} disabled={!v.trim()} />
    </View>
  );
}

function TextStyleBody({ x, apply }: { x: TextOverlay; apply: Apply }) {
  const s = x.style ?? {};
  const size = s.size ?? 0.06;
  const pos = x.position ?? TEXT_POSITIONS.center;
  const posKey = (Object.keys(TEXT_POSITIONS) as (keyof typeof TEXT_POSITIONS)[]).find(
    (k) => Math.abs(TEXT_POSITIONS[k].y - pos.y) < 0.02,
  );
  const set = (patch: Partial<Omit<TextOverlay, 'id' | 'type'>>) => apply((p, now) => updateText(p, x.id, patch, now));
  const perks = usePerks();
  const [askUnlock, setAskUnlock] = useState<string | null>(null);
  const fontId = fontIdOf(s.fontUri);
  const applyFont = async (id: string) => {
    const lookup = await prepareFonts([id]);
    const uri = lookup(id);
    if (uri) set({ style: { fontUri: uri } });
  };
  const chooseFont = (id: string) => {
    if (isPremiumFont(id) && !perksNow()) setAskUnlock(id);
    else void applyFont(id);
  };
  return (
    <View style={{ gap: 14 }}>
      <T v="caption" muted weight="semibold">
        {t.editor.textFont}
      </T>
      <Chips scroll>
        <Chip
          label={t.editor.textFontSystem}
          selected={!s.fontUri}
          onPress={() => set({ style: { fontUri: undefined } })}
        />
        {TEMPLATE_FONT_IDS.map((id) => (
          <Chip
            key={id}
            label={FONT_NAMES[id] ?? id}
            icon={isPremiumFont(id) && !perks.active ? 'lock' : undefined}
            selected={fontId === id}
            onPress={() => chooseFont(id)}
          />
        ))}
      </Chips>
      <UnlockSheet
        visible={!!askUnlock}
        what={t.editor.textFontWhat}
        onClose={() => setAskUnlock(null)}
        onUnlocked={() => askUnlock && void applyFont(askUnlock)}
      />
      <T v="caption" muted weight="semibold">
        {t.editor.textColor}
      </T>
      <Row>
        {TEXT_COLORS.map((col) => (
          <EffectChoice
            key={col}
            label=" "
            swatch={col}
            selected={(s.color ?? '#FFFFFF').toUpperCase() === col}
            onPress={() => set({ style: { color: col } })}
          />
        ))}
      </Row>
      <Slider
        label={`${t.editor.textSize}: ${Math.round(size * 100)}`}
        value={(size - 0.03) / 0.12}
        onChange={(v) =>
          apply(
            (p, now) => updateText(p, x.id, { style: { size: Math.round((0.03 + v * 0.12) * 1000) / 1000 } }, now),
            `tsize-${x.id}`,
          )
        }
      />
      <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
        <Toggle label="Chữ đậm" value={!!s.bold} onChange={(bold) => set({ style: { bold } })} />
        <Toggle
          label="Nền sau chữ"
          value={!!s.box}
          onChange={(on) =>
            set({ style: { box: on ? { color: '#99000000', padding: 0.25, radius: 0.2 } : undefined } })
          }
        />
      </View>
      <T v="caption" muted weight="semibold">
        {t.editor.textPosition}
      </T>
      <Segmented
        options={[
          { key: 'top', label: 'Trên' },
          { key: 'center', label: 'Giữa' },
          { key: 'bottom', label: 'Dưới' },
        ]}
        value={posKey ?? 'center'}
        onChange={(k) => set({ position: { ...TEXT_POSITIONS[k] } })}
      />
      <T v="caption" muted weight="semibold">
        {t.editor.textAnim}
      </T>
      <Chips scroll>
        {TEXT_ANIM_CHOICES.map((a) => (
          <Chip
            key={a.id}
            label={a.name}
            selected={(x.animationIn?.type ?? 'none') === a.id}
            onPress={() => set({ animationIn: a.id === 'none' ? undefined : { type: a.id as TextAnimationType } })}
          />
        ))}
      </Chips>
    </View>
  );
}

function TextDurationBody({ x, total, apply }: { x: TextOverlay; total: number; apply: Apply }) {
  const set = (patch: Partial<TextOverlay>) => apply((p, now) => updateText(p, x.id, patch, now));
  const maxS = Math.max(0.5, sec(total));
  return (
    <View style={{ gap: 12 }}>
      <ListItem
        title={t.editor.startAt}
        right={
          <Stepper
            value={sec(x.startMs)}
            min={0}
            max={Math.max(0, sec(x.endMs) - 0.1)}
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
            value={sec(x.endMs)}
            min={sec(x.startMs) + 0.5}
            max={maxS}
            step={0.5}
            format={fmtSec}
            onChange={(v) => set({ endMs: Math.round(v * 1000) })}
          />
        }
      />
    </View>
  );
}

/* ------------------------------------------------------------------ Nhạc */

function MusicBody({ project, apply, toast, onClose }: Pick<Props, 'project' | 'apply' | 'toast' | 'onClose'>) {
  const [busy, setBusy] = useState(false);
  const current = (project.audio ?? []).find((a) => a.kind === 'music');
  const choose = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const f = await pickAudio();
      if (!f) return;
      // Có bộ máy thì đọc độ dài thật; chưa có thì tạm lấy độ dài video (nhạc lặp lại tới hết).
      const durationMs = engineAvailable ? (await probe(f.uri)).durationMs : Math.max(1000, projectMs(project));
      apply((p, now) => setMusic(p, { id: uid(), uri: f.uri, title: f.title, durationMs }, now));
      onClose();
    } catch {
      toast(t.editor.importFail);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: 12 }}>
      {current ? (
        <T v="body" numberOfLines={1}>
          {audioTitle(project, current)}
        </T>
      ) : null}
      <Button title={t.editor.musicPick} icon="folder" onPress={choose} loading={busy} />
      {/* Chưa có nhạc đóng gói sẵn có giấy phép: không hiện mục "Nhạc có sẵn" cho tới khi có bài. */}
      <T v="caption" muted>
        {t.editor.musicNote}
      </T>
    </View>
  );
}

function AudioBody({
  project,
  a,
  apply,
  onClose,
}: {
  project: Project;
  a: AudioClip;
  apply: Apply;
  onClose: () => void;
}) {
  const set = (patch: Partial<AudioClip>, key?: string) => apply((p, now) => updateAudio(p, a.id, patch, now), key);
  return (
    <View style={{ gap: 14 }}>
      <T v="body" numberOfLines={1}>
        {audioTitle(project, a)}
      </T>
      <Slider
        label={`${t.editor.musicVolume}: ${Math.round((a.volume ?? 1) * 100)}%`}
        value={(a.volume ?? 1) / 2}
        onChange={(v) => set({ volume: Math.round(v * 40) / 20 }, `avol-${a.id}`)}
      />
      <Toggle
        label={t.editor.fadeOut}
        value={(a.fadeOutMs ?? 0) > 0}
        onChange={(on) => set({ fadeOutMs: on ? 1000 : 0 })}
      />
      <Toggle label="Lặp lại tới hết video" value={!!a.loop} onChange={(loop) => set({ loop })} />
      <Button
        title={t.editor.musicRemove}
        variant="danger"
        icon="trash-2"
        onPress={() => {
          apply((p, now) => removeAudio(p, a.id, now));
          onClose();
        }}
      />
    </View>
  );
}

/* ------------------------------------------------------------------ Đoạn */

function SpeedBody({ clip, apply }: { clip: MainClip; apply: Apply }) {
  if (clip.type !== 'video') return <T muted>Ảnh không đổi tốc độ. Kéo hai đầu đoạn để đổi thời gian hiện ảnh.</T>;
  const cur = clip.speed ?? 1;
  return (
    <Chips>
      {SPEED_PRESETS.map((s) => (
        <Chip
          key={s}
          label={`${s.toLocaleString('vi-VN')}x`}
          selected={cur === s}
          onPress={() => apply((p, now) => setSpeed(p, clip.id, s, now))}
        />
      ))}
    </Chips>
  );
}

function VolumeBody({ clip, apply }: { clip: MainClip; apply: Apply }) {
  if (clip.type !== 'video') return <T muted>Ảnh không có tiếng.</T>;
  const v = clip.volume ?? 1;
  return (
    <View style={{ gap: 14 }}>
      <Slider
        label={`${t.editor.volumeTitle}: ${Math.round(v * 100)}%`}
        value={v / 2}
        onChange={(x) => apply((p, now) => setVolume(p, clip.id, Math.round(x * 40) / 20, now), `vol-${clip.id}`)}
      />
      <Toggle
        label="Tắt tiếng đoạn này"
        value={v === 0}
        onChange={(m) => apply((p, now) => setVolume(p, clip.id, m ? 0 : 1, now))}
      />
    </View>
  );
}

function FilterBody({ project, clip, apply }: { project: Project; clip: MainClip | null; apply: Apply }) {
  const f = clip ? clip.filter : project.filter;
  const cur = f?.preset ?? 'original';
  const amount = f?.intensity ?? 1;
  const target = clip ? clip.id : null;
  return (
    <View style={{ gap: 14 }}>
      <T v="caption" muted>
        {clip ? 'Áp cho đoạn đang chọn' : 'Áp cho cả video'}
      </T>
      <Row>
        {FILTERS.map((x) => (
          <EffectChoice
            key={x.id}
            label={x.name}
            swatch={x.swatch}
            selected={cur === x.id}
            onPress={() => apply((p, now) => setFilter(p, target, x.id, amount, now))}
          />
        ))}
      </Row>
      {cur !== 'original' ? (
        <Slider
          label={`${t.editor.filterAmount}: ${Math.round(amount * 100)}%`}
          value={amount}
          onChange={(v) => apply((p, now) => setFilter(p, target, cur, v, now), `famt-${target}`)}
        />
      ) : null}
    </View>
  );
}

function TransitionBody({ project, clip, apply }: { project: Project; clip: MainClip | null; apply: Apply }) {
  // clip null: áp cho mọi chỗ nối.
  const sample = clip ?? project.main.find((c, i) => i < project.main.length - 1 && c.transitionOut);
  const cur = sample?.transitionOut?.type ?? 'none';
  const [ms, setMs] = useState(sample?.transitionOut?.durationMs ?? 500);
  useEffect(() => setMs(sample?.transitionOut?.durationMs ?? 500), [sample?.transitionOut?.durationMs]);
  const choose = (type: TransitionType, len = ms) =>
    apply((p, now) => (clip ? setTransition(p, clip.id, type, len, now) : setTransitionAll(p, type, len, now)));
  return (
    <View style={{ gap: 14 }}>
      <T v="caption" muted>
        {clip ? 'Chuyển từ đoạn đang chọn sang đoạn sau' : 'Áp cho mọi chỗ nối giữa các đoạn'}
      </T>
      <Row>
        {TRANSITION_CHOICES.map((x) => (
          <EffectChoice
            key={x.id}
            label={x.name}
            icon={x.id === 'none' ? 'slash' : 'shuffle'}
            selected={cur === x.id}
            onPress={() => choose(x.id as TransitionType)}
          />
        ))}
      </Row>
      {cur !== 'none' ? (
        <ListItem
          title={t.editor.transitionLength}
          divider={false}
          right={
            <Stepper
              value={sec(ms)}
              min={0.2}
              max={2}
              step={0.1}
              format={fmtSec}
              onChange={(v) => {
                setMs(Math.round(v * 1000));
                choose(cur as TransitionType, Math.round(v * 1000));
              }}
            />
          }
        />
      ) : null}
      {clip && cur !== 'none' ? (
        <Button
          title={t.editor.applyAll}
          variant="secondary"
          onPress={() => apply((p, now) => setTransitionAll(p, cur as TransitionType, ms, now))}
        />
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ Khung */

function AspectBody({ project, apply }: { project: Project; apply: Apply }) {
  const hints = t.editor.aspectHints as Record<string, string>;
  return (
    <View>
      {ASPECTS.map((a: AspectRatio, i) => (
        <ListItem
          key={a}
          title={a}
          subtitle={hints[a]}
          divider={i < ASPECTS.length - 1}
          onPress={() => apply((p, now) => setAspect(p, a, now))}
          right={
            project.canvas.aspect === a ? (
              <T accent weight="bold">
                ✓
              </T>
            ) : undefined
          }
        />
      ))}
    </View>
  );
}

function BackgroundBody({ project, apply }: { project: Project; apply: Apply }) {
  const bg = project.canvas.background ?? { type: 'color', color: '#000000' };
  return (
    <View style={{ gap: 12 }}>
      <T v="caption" muted>
        Nền hiện ra khi đoạn không phủ kín khung, ví dụ video ngang trong khung dọc.
      </T>
      <Row>
        <EffectChoice
          label={t.editor.bgBlur}
          icon="droplet"
          swatch="#5b4f7a"
          selected={bg.type === 'blur'}
          onPress={() => apply((p, now) => setBackground(p, { type: 'blur' }, now))}
        />
        {BG_COLORS.map((col) => (
          <EffectChoice
            key={col}
            label={col === '#000000' ? 'Đen' : col === '#FFFFFF' ? 'Trắng' : ' '}
            swatch={col}
            selected={bg.type === 'color' && bg.color.toUpperCase() === col}
            onPress={() => apply((p, now) => setBackground(p, { type: 'color', color: col }, now))}
          />
        ))}
      </Row>
    </View>
  );
}

/* ------------------------------------------------------------------ Bảng chung */

const TITLES: Record<SheetKind, string> = {
  'text-new': t.editor.tools.text,
  'text-edit': t.editor.tools.edit,
  'text-style': t.editor.tools.style,
  'text-duration': t.editor.durationTitle,
  music: t.editor.musicTitle,
  audio: t.editor.musicTitle,
  speed: t.editor.speedTitle,
  volume: t.editor.volumeTitle,
  filter: t.editor.filterTitle,
  'filter-all': t.editor.filterTitle,
  transition: t.editor.transitionTitle,
  'transition-all': t.editor.transitionTitle,
  aspect: t.editor.aspectTitle,
  background: t.editor.backgroundTitle,
  'clip-effects': e2.sheet.effectsClip,
  'clip-animation': e2.sheet.animation,
  adjust: e2.sheet.adjust,
  'adjust-all': e2.sheet.adjust,
  transform: e2.sheet.transform,
  stickers: e2.sheet.stickers,
  'sticker-replace': e2.sheet.stickerReplace,
  'text-templates': e2.sheet.textTemplates,
  'text-template-apply': e2.sheet.textTemplates,
  'effect-new': e2.sheet.effectsTimed,
  'effect-edit': e2.sheet.effectEdit,
  'overlay-animation': e2.sheet.animation,
  'item-duration': e2.sheet.duration,
  'overlay-size': e2.sheet.size,
};

export function EditorSheet(props: Props) {
  const { kind, project, clip, text, audio, overlay, effect, timeMs, apply, onClose, onTextAdded, toast } = props;
  const { onSelect, openSheet } = props;
  let body: React.ReactNode = null;
  switch (kind) {
    case 'text-new':
      body = (
        <TextEditBody
          initial=""
          onDone={(s) => {
            const id = uid();
            apply((p, now) => addText(p, id, s.trim(), timeMs, now));
            onTextAdded(id);
            onClose();
          }}
        />
      );
      break;
    case 'text-edit':
      body = text ? (
        <TextEditBody
          key={text.id}
          initial={text.text}
          onDone={(s) => {
            apply((p, now) => updateText(p, text.id, { text: s.trim() }, now));
            onClose();
          }}
        />
      ) : null;
      break;
    case 'text-style':
      body = text ? <TextStyleBody x={text} apply={apply} /> : null;
      break;
    case 'text-duration':
      body = text ? <TextDurationBody x={text} total={projectMs(project)} apply={apply} /> : null;
      break;
    case 'music':
      body = <MusicBody project={project} apply={apply} toast={toast} onClose={onClose} />;
      break;
    case 'audio':
      body = audio ? <AudioBody project={project} a={audio} apply={apply} onClose={onClose} /> : null;
      break;
    case 'speed':
      body = clip ? <SpeedBody clip={clip} apply={apply} /> : null;
      break;
    case 'volume':
      body = clip ? <VolumeBody clip={clip} apply={apply} /> : null;
      break;
    case 'filter':
      body = clip ? <FilterBody project={project} clip={clip} apply={apply} /> : null;
      break;
    case 'filter-all':
      body = <FilterBody project={project} clip={null} apply={apply} />;
      break;
    case 'transition':
      body = clip ? <TransitionBody project={project} clip={clip} apply={apply} /> : null;
      break;
    case 'transition-all':
      body = <TransitionBody project={project} clip={null} apply={apply} />;
      break;
    case 'aspect':
      body = <AspectBody project={project} apply={apply} />;
      break;
    case 'background':
      body = <BackgroundBody project={project} apply={apply} />;
      break;
    case 'clip-effects':
      body = clip ? <ClipEffectsBody clip={clip} apply={apply} toast={toast} /> : null;
      break;
    case 'clip-animation':
      body = clip ? <ClipAnimationBody clip={clip} clipMs={clipMs(clip)} apply={apply} /> : null;
      break;
    case 'adjust':
      body = clip ? <AdjustBody project={project} clip={clip} apply={apply} /> : null;
      break;
    case 'adjust-all':
      body = <AdjustBody project={project} clip={null} apply={apply} />;
      break;
    case 'transform':
      body = clip ? <TransformBody clip={clip} apply={apply} /> : null;
      break;
    case 'stickers':
      body = (
        <StickerBody
          onPick={(em) => {
            const id = addStickerAt(apply, em, timeMs);
            onSelect({ kind: 'sticker', id });
            onClose();
          }}
        />
      );
      break;
    case 'sticker-replace':
      body =
        overlay && overlay.type === 'text' ? (
          <StickerBody
            onPick={(em) => {
              apply((p, now) => updateOverlay(p, overlay.id, { text: em }, now));
              onClose();
            }}
          />
        ) : null;
      break;
    case 'text-templates':
      body = (
        <TextTemplateBody
          project={project}
          targetId={null}
          timeMs={timeMs}
          apply={apply}
          onAdded={(id) => {
            onSelect({ kind: 'text', id });
            openSheet('text-edit');
          }}
        />
      );
      break;
    case 'text-template-apply':
      body = text ? (
        <TextTemplateBody project={project} targetId={text.id} timeMs={timeMs} apply={apply} onAdded={() => {}} />
      ) : null;
      break;
    case 'effect-new':
      body = (
        <TimedEffectNewBody
          timeMs={timeMs}
          apply={apply}
          onAdded={(id) => {
            onSelect({ kind: 'effect', id });
            onClose();
          }}
        />
      );
      break;
    case 'effect-edit':
      body = effect ? <TimedEffectEditBody effect={effect} apply={apply} /> : null;
      break;
    case 'overlay-animation':
      body = overlay ? <OverlayAnimationBody overlay={overlay} apply={apply} /> : null;
      break;
    case 'item-duration': {
      const it = effect
        ? { kind: 'effect' as const, id: effect.id, startMs: effect.startMs, endMs: effect.endMs }
        : overlay
          ? { kind: 'overlay' as const, id: overlay.id, startMs: overlay.startMs, endMs: overlay.endMs }
          : null;
      body = it ? <ItemDurationBody item={it} project={project} apply={apply} /> : null;
      break;
    }
    case 'overlay-size':
      body = overlay ? <OverlaySizeBody overlay={overlay} apply={apply} /> : null;
      break;
  }
  return (
    <Sheet visible={!!kind && !!body} onClose={onClose} title={kind ? TITLES[kind] : undefined}>
      {body}
    </Sheet>
  );
}
