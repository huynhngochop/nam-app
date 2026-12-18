/**
 * Màn chỉnh sửa: xem trước ở trên, nút phát và hoàn tác ở giữa, timeline và thanh công cụ ở dưới.
 * Không có quảng cáo ở màn này (timeline nằm sát đáy, banner sẽ dễ bị bấm nhầm khi kéo), theo kế hoạch đã duyệt.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { EmptyState, Icon, IconButton, T, useTheme, useToast } from '@nam/ui';
import { uid } from '@nam/core';
import { useEditor } from '../../src/editor/history';
import { usePlayhead } from '../../src/editor/playhead';
import {
  addClips,
  clipStarts,
  deleteClip,
  duplicateClip,
  formatMs,
  makeClip,
  moveClip,
  projectMs,
  removeOverlay,
  splitAt,
  textOverlays,
  trimClip,
} from '../../src/editor/ops';
import { EditorSheet, type SheetKind } from '../../src/ui/EditorSheets';
import { Preview, usePlayback } from '../../src/ui/Preview';
import { PPS_MAX, PPS_MIN, Timeline } from '../../src/ui/Timeline';
import { ToolButton } from '../../src/ui/components';
import { pickMedia } from '../../src/ui/media';
import type { IconName } from '@nam/ui';
import { t } from '../../src/i18n';

type Tool = { key: string; icon: IconName; label: string; onPress: () => void; disabled?: boolean };

function TimeLabel({ total }: { total: number }) {
  const time = usePlayhead((s) => s.timeMs);
  return (
    <T v="caption" style={{ fontVariant: ['tabular-nums'], minWidth: 96 }}>
      {formatMs(Math.min(time, total), true)} / {formatMs(total)}
    </T>
  );
}

function PlayButton({ onPress }: { onPress: () => void }) {
  const { c } = useTheme();
  const playing = usePlayhead((s) => s.playing);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={playing ? t.editor.pause : t.editor.play}
      hitSlop={8}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: c.surface2,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={playing ? 'pause' : 'play'} size={22} color={c.ink} />
    </Pressable>
  );
}

export default function Editor() {
  const { c } = useTheme();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const project = useEditor((s) => s.project);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const selected = useEditor((s) => s.selected);
  const { apply, undo, redo, select } = useEditor.getState();
  const [found, setFound] = useState<boolean | null>(null);
  const [sheet, setSheet] = useState<SheetKind | null>(null);
  const [pps, setPps] = useState(60);
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [busy, setBusy] = useState(false);
  const playback = usePlayback(project);

  useEffect(() => {
    setFound(useEditor.getState().open(String(id)));
    usePlayhead.getState().reset();
    return () => {
      useEditor.getState().close();
      usePlayhead.getState().reset();
    };
  }, [id]);

  const leave = useCallback(() => {
    playback.pause();
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  }, [playback]);

  // Nút quay lại của Android: đóng bảng đang mở trước, rồi mới rời màn.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sheet) {
        setSheet(null);
        return true;
      }
      if (useEditor.getState().selected) {
        select(null);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [sheet, select]);

  const clip = useMemo(
    () => (selected?.kind === 'clip' ? (project?.main.find((x) => x.id === selected.id) ?? null) : null),
    [project, selected],
  );
  const text = useMemo(
    () =>
      selected?.kind === 'text' && project ? (textOverlays(project).find((x) => x.id === selected.id) ?? null) : null,
    [project, selected],
  );
  const audio = useMemo(
    () => (selected?.kind === 'audio' ? (project?.audio?.find((x) => x.id === selected.id) ?? null) : null),
    [project, selected],
  );
  // Đoạn đã bị xoá (hoàn tác, tách) thì bỏ chọn.
  useEffect(() => {
    if (selected && !clip && !text && !audio) select(null);
  }, [selected, clip, text, audio, select]);

  const total = project ? projectMs(project) : 0;

  const addMedia = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const media = await pickMedia();
      if (!media.length) return;
      const p = useEditor.getState().project;
      const after = clip && p ? p.main.findIndex((x) => x.id === clip.id) : undefined;
      apply((cur, now) =>
        addClips(
          cur,
          media.map((m) => makeClip(uid(), m)),
          now,
          after,
        ),
      );
    } catch {
      toast(t.editor.importFail, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  }, [busy, clip, apply, toast]);

  const onTrim = useCallback(
    (clipId: string, inMs: number, outMs: number) => apply((p, now) => trimClip(p, clipId, inMs, outMs, now)),
    [apply],
  );
  const onTransition = useCallback(
    (clipId: string) => {
      select({ kind: 'clip', id: clipId });
      setSheet('transition');
    },
    [select],
  );

  const tools: Tool[] = useMemo(() => {
    if (!project) return [];
    const idx = clip ? project.main.findIndex((x) => x.id === clip.id) : -1;
    if (clip) {
      const isVideo = clip.type === 'video';
      return [
        {
          key: 'split',
          icon: 'scissors',
          label: t.editor.tools.split,
          onPress: () => {
            const time = usePlayhead.getState().timeMs;
            const starts = clipStarts(project);
            const start = starts[idx];
            const end = idx + 1 < starts.length ? starts[idx + 1] : total;
            if (time <= start || time >= end) {
              toast(t.editor.splitFail);
              return;
            }
            const before = useEditor.getState().project;
            apply((p, now) => splitAt(p, time, uid(), now));
            if (useEditor.getState().project === before) toast(t.editor.splitFail);
          },
        },
        {
          key: 'speed',
          icon: 'fast-forward',
          label: t.editor.tools.speed,
          onPress: () => setSheet('speed'),
          disabled: !isVideo,
        },
        {
          key: 'volume',
          icon: 'volume-2',
          label: t.editor.tools.volume,
          onPress: () => setSheet('volume'),
          disabled: !isVideo,
        },
        { key: 'filter', icon: 'aperture', label: t.editor.tools.filter, onPress: () => setSheet('filter') },
        {
          key: 'transition',
          icon: 'shuffle',
          label: t.editor.tools.transition,
          onPress: () => setSheet('transition'),
          disabled: idx === project.main.length - 1,
        },
        {
          key: 'dup',
          icon: 'copy',
          label: t.editor.tools.duplicate,
          onPress: () => apply((p, now) => duplicateClip(p, clip.id, uid(), now)),
        },
        {
          key: 'left',
          icon: 'chevrons-left',
          label: t.editor.tools.left,
          onPress: () => apply((p, now) => moveClip(p, idx, idx - 1, now)),
          disabled: idx <= 0,
        },
        {
          key: 'right',
          icon: 'chevrons-right',
          label: t.editor.tools.right,
          onPress: () => apply((p, now) => moveClip(p, idx, idx + 1, now)),
          disabled: idx >= project.main.length - 1,
        },
        {
          key: 'del',
          icon: 'trash-2',
          label: t.editor.tools.delete,
          onPress: () => {
            apply((p, now) => deleteClip(p, clip.id, now));
            select(null);
          },
        },
      ];
    }
    if (text) {
      return [
        { key: 'edit', icon: 'edit-3', label: t.editor.tools.edit, onPress: () => setSheet('text-edit') },
        { key: 'style', icon: 'droplet', label: t.editor.tools.style, onPress: () => setSheet('text-style') },
        { key: 'dur', icon: 'clock', label: t.editor.tools.duration, onPress: () => setSheet('text-duration') },
        {
          key: 'del',
          icon: 'trash-2',
          label: t.editor.tools.delete,
          onPress: () => {
            apply((p, now) => removeOverlay(p, text.id, now));
            select(null);
          },
        },
      ];
    }
    if (audio) {
      return [
        { key: 'audio', icon: 'sliders', label: t.editor.tools.volume, onPress: () => setSheet('audio') },
        { key: 'music', icon: 'repeat', label: 'Đổi nhạc', onPress: () => setSheet('music') },
      ];
    }
    const empty = project.main.length === 0;
    return [
      { key: 'add', icon: 'plus-square', label: t.editor.tools.add, onPress: addMedia },
      { key: 'text', icon: 'type', label: t.editor.tools.text, onPress: () => setSheet('text-new'), disabled: empty },
      { key: 'music', icon: 'music', label: t.editor.tools.music, onPress: () => setSheet('music'), disabled: empty },
      { key: 'aspect', icon: 'crop', label: t.editor.tools.aspect, onPress: () => setSheet('aspect') },
      { key: 'bg', icon: 'layers', label: t.editor.tools.background, onPress: () => setSheet('background') },
      {
        key: 'filter',
        icon: 'aperture',
        label: t.editor.tools.filterAll,
        onPress: () => setSheet('filter-all'),
        disabled: empty,
      },
      {
        key: 'transition',
        icon: 'shuffle',
        label: t.editor.tools.transitionAll,
        onPress: () => setSheet('transition-all'),
        disabled: project.main.length < 2,
      },
    ];
  }, [project, clip, text, audio, total, apply, select, addMedia, toast]);

  if (found === false || (found && !project)) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <EmptyState
          icon="film"
          title={t.common.notFound}
          body={t.common.notFoundBody}
          action={t.common.goHome}
          onAction={() => router.replace('/home')}
        />
      </SafeAreaView>
    );
  }
  if (!project) return <View style={{ flex: 1, backgroundColor: c.bg }} />;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      {/* Thanh trên */}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, height: 52, gap: 4 }}>
        <IconButton icon="x" label={t.common.back} onPress={leave} />
        <T v="headline" numberOfLines={1} style={{ flex: 1 }}>
          {project.name}
        </T>
        <Pressable
          onPress={() => setSheet('aspect')}
          accessibilityRole="button"
          accessibilityLabel={`${t.editor.aspectTitle}: ${project.canvas.aspect}`}
          style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: c.surface2 }}
        >
          <T v="caption" weight="semibold">
            {project.canvas.aspect}
          </T>
        </Pressable>
        <Pressable
          onPress={() => {
            playback.pause();
            router.push({ pathname: '/export/[id]', params: { id: project.id } });
          }}
          disabled={!project.main.length}
          accessibilityRole="button"
          accessibilityLabel={t.editor.export}
          style={{
            marginLeft: 6,
            paddingHorizontal: 16,
            height: 36,
            borderRadius: 18,
            justifyContent: 'center',
            backgroundColor: project.main.length ? c.a : c.surface2,
          }}
        >
          <T v="caption" weight="bold" color={project.main.length ? c.onAccent : c.inkMuted}>
            {t.editor.export}
          </T>
        </Pressable>
      </View>

      {/* Xem trước */}
      <View
        style={{ flex: 1, paddingHorizontal: 12 }}
        onLayout={(e) => setArea({ w: e.nativeEvent.layout.width - 24, h: e.nativeEvent.layout.height })}
      >
        {area.h > 0 && project.main.length ? (
          <Preview project={project} maxWidth={area.w} maxHeight={area.h - 18} />
        ) : project.main.length === 0 ? (
          <EmptyState icon="film" title={t.editor.emptyTimeline} action={t.editor.addMedia} onAction={addMedia} />
        ) : null}
      </View>

      {/* Phát, thời gian, hoàn tác, phóng timeline */}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, height: 56, gap: 4 }}>
        <TimeLabel total={total} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <PlayButton onPress={playback.toggle} />
        </View>
        <IconButton icon="rotate-ccw" label={t.editor.undo} onPress={undo} color={canUndo ? c.ink : c.line} />
        <IconButton icon="rotate-cw" label={t.editor.redo} onPress={redo} color={canRedo ? c.ink : c.line} />
        <IconButton
          icon="zoom-out"
          label={t.editor.zoomOut}
          onPress={() => setPps((v) => Math.max(PPS_MIN, Math.round(v / 1.5)))}
        />
        <IconButton
          icon="zoom-in"
          label={t.editor.zoomIn}
          onPress={() => setPps((v) => Math.min(PPS_MAX, Math.round(v * 1.5)))}
        />
      </View>

      {/* Timeline */}
      {project.main.length ? (
        <Timeline
          project={project}
          pps={pps}
          selected={selected}
          onSelect={select}
          onTrim={onTrim}
          onTransition={onTransition}
        />
      ) : null}

      {/* Thanh công cụ theo thứ đang chọn */}
      <View style={{ borderTopWidth: 1, borderColor: c.line, flexDirection: 'row', alignItems: 'center' }}>
        {selected ? (
          <Pressable
            onPress={() => select(null)}
            accessibilityRole="button"
            accessibilityLabel="Bỏ chọn"
            style={{ width: 44, height: 64, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="chevron-down" size={22} color={c.ink} />
          </Pressable>
        ) : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 4 }}>
          {tools.map((x) => (
            <ToolButton
              key={x.key}
              icon={x.icon}
              label={x.label}
              disabled={x.disabled}
              onPress={() => {
                playback.pause();
                x.onPress();
              }}
            />
          ))}
        </ScrollView>
      </View>

      <EditorSheet
        kind={sheet}
        project={project}
        clip={clip}
        text={text}
        audio={audio}
        timeMs={usePlayhead.getState().timeMs}
        apply={apply}
        onClose={() => setSheet(null)}
        onTextAdded={(tid) => select({ kind: 'text', id: tid })}
        toast={(s) => toast(s)}
      />
    </SafeAreaView>
  );
}
