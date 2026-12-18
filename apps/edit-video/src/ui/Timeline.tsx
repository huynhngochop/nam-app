/**
 * Timeline kiểu ứng dụng dựng video trên điện thoại: vạch phát cố định giữa màn, nội dung cuộn ngang bên dưới.
 * - Kéo timeline = tua. Khi đang phát, timeline tự cuộn theo đầu phát (scrollTo trực tiếp, không vẽ lại React).
 * - Chạm một đoạn để chọn; đoạn đang chọn có hai tay nắm để cắt đầu/đuôi (kéo xong mới ghi vào dự án).
 * - Ô nhỏ giữa hai đoạn: chuyển cảnh từ đoạn trước sang đoạn sau (`transitionOut` của đoạn trước).
 * Chỉ dùng ScrollView + PanResponder của React Native (0 KB thêm), mỗi đoạn là React.memo.
 */
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  PanResponder,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from 'react-native';
import { Icon, T, useTheme } from '@nam/ui';
import type { AudioClip, MainClip, Project, TextOverlay } from '../editor/model';
import {
  MIN_CLIP_MS,
  audioMs,
  audioTitle,
  clipMs,
  clipStarts,
  formatMs,
  projectMs,
  sourceMs,
  textOverlays,
} from '../editor/ops';
import { usePlayhead } from '../editor/playhead';
import { MediaThumb } from './components';

export const PPS_MIN = 16;
export const PPS_MAX = 240;
const CLIP_H = 56;
const ROW_H = 26;
const HANDLE_W = 16;

type Selected = { kind: 'clip' | 'text' | 'audio'; id: string } | null;

/* ------------------------------------------------------------------ Thước thời gian */

const Ruler = memo(function Ruler({ totalMs, pps }: { totalMs: number; pps: number }) {
  const { c } = useTheme();
  // Khoảng nhãn sao cho hai nhãn cách nhau ít nhất ~64 px.
  const steps = [1, 2, 5, 10, 15, 30, 60];
  const every = steps.find((s) => s * pps >= 64) ?? 120;
  const n = Math.floor(totalMs / 1000 / every) + 1;
  return (
    <View style={{ height: 18, width: (totalMs / 1000) * pps }}>
      {Array.from({ length: Math.min(n, 400) }, (_, i) => (
        <View key={i} style={{ position: 'absolute', left: i * every * pps, top: 0, alignItems: 'flex-start' }}>
          <View style={{ width: 1, height: 5, backgroundColor: c.inkMuted }} />
          <T v="micro" muted style={{ fontSize: 9, letterSpacing: 0 }}>
            {formatMs(i * every * 1000)}
          </T>
        </View>
      ))}
    </View>
  );
});

/* ------------------------------------------------------------------ Một đoạn */

const ClipTile = memo(function ClipTile({
  clip,
  srcMs,
  left,
  pps,
  selected,
  onSelect,
  onTrim,
}: {
  clip: MainClip;
  /** Độ dài file gốc (video), để không kéo quá. */
  srcMs: number;
  left: number;
  pps: number;
  selected: boolean;
  onSelect: (id: string) => void;
  onTrim: (id: string, inMs: number, outMs: number) => void;
}) {
  const { c } = useTheme();
  // Độ lệch đang kéo (px) ở tay nắm trái / phải, chỉ để vẽ; nhả tay mới ghi.
  const [drag, setDrag] = useState({ l: 0, r: 0 });
  const isImage = clip.type === 'image';
  const speed = clip.type === 'video' ? (clip.speed ?? 1) : 1;
  const inMs = clip.type === 'video' ? (clip.trimInMs ?? 0) : 0;
  const outMs = clip.type === 'video' ? clip.trimOutMs : clip.durationMs;
  const msPerPx = (1000 / pps) * speed;

  const limits = useMemo(
    () => ({
      // Tay trái: không qua đầu file, không làm đoạn ngắn hơn MIN_CLIP_MS.
      lMin: isImage ? -Infinity : -inMs / msPerPx,
      lMax: (outMs - inMs - MIN_CLIP_MS * speed) / msPerPx,
      rMin: -(outMs - inMs - MIN_CLIP_MS * speed) / msPerPx,
      rMax: isImage ? Infinity : (srcMs - outMs) / msPerPx,
    }),
    [msPerPx, isImage, inMs, outMs, speed, srcMs],
  );

  const makePan = (side: 'l' | 'r') =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // Giữ cử chỉ, không để ScrollView giành lại khi kéo ngang.
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        const v =
          side === 'l'
            ? Math.max(limits.lMin, Math.min(limits.lMax, g.dx))
            : Math.max(limits.rMin, Math.min(limits.rMax, g.dx));
        setDrag((d) => ({ ...d, [side]: v }));
      },
      onPanResponderRelease: (_, g) => {
        const v =
          side === 'l'
            ? Math.max(limits.lMin, Math.min(limits.lMax, g.dx))
            : Math.max(limits.rMin, Math.min(limits.rMax, g.dx));
        setDrag({ l: 0, r: 0 });
        if (Math.abs(v) < 1) return;
        if (side === 'l') {
          if (isImage) onTrim(clip.id, 0, outMs - v * msPerPx);
          else onTrim(clip.id, inMs + v * msPerPx, outMs);
        } else onTrim(clip.id, inMs, outMs + v * msPerPx);
      },
      onPanResponderTerminate: () => setDrag({ l: 0, r: 0 }),
    });
  // Tạo lại khi đoạn hoặc mức phóng đổi (giới hạn kéo đổi theo).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const panL = useMemo(() => makePan('l'), [limits, clip, pps]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const panR = useMemo(() => makePan('r'), [limits, clip, pps]);

  const baseW = (clipMs(clip) / 1000) * pps;
  const w = Math.max(8, baseW - drag.l + drag.r);
  const x = left + drag.l;
  const thumbs = Math.min(40, Math.ceil(w / CLIP_H));

  return (
    <View style={{ position: 'absolute', left: x, top: 0, width: w, height: CLIP_H }}>
      <Pressable
        onPress={() => onSelect(clip.id)}
        accessibilityRole="button"
        accessibilityLabel={`Đoạn ${isImage ? 'ảnh' : 'video'}, ${formatMs(clipMs(clip), true)}`}
        accessibilityState={{ selected }}
        style={{
          flex: 1,
          flexDirection: 'row',
          overflow: 'hidden',
          borderRadius: 6,
          borderWidth: 2,
          borderColor: selected ? c.a : 'transparent',
          backgroundColor: c.surface2,
        }}
      >
        {Array.from({ length: thumbs }, (_, i) => (
          <MediaThumb key={i} uri={clip.uri} kind={clip.type} width={CLIP_H} height={CLIP_H} rounded={false} />
        ))}
        {speed !== 1 ? (
          <View
            style={{
              position: 'absolute',
              left: 4,
              bottom: 3,
              backgroundColor: 'rgba(0,0,0,0.6)',
              borderRadius: 4,
              paddingHorizontal: 4,
            }}
          >
            <T v="micro" color="#ffffff" style={{ letterSpacing: 0 }}>
              {speed}x
            </T>
          </View>
        ) : null}
      </Pressable>
      {selected ? (
        <>
          <View
            {...panL.panHandlers}
            accessibilityLabel="Kéo để cắt đầu đoạn"
            hitSlop={{ left: 12, right: 4, top: 8, bottom: 8 }}
            style={{
              position: 'absolute',
              left: -HANDLE_W / 2,
              top: 0,
              width: HANDLE_W,
              height: CLIP_H,
              borderRadius: 4,
              backgroundColor: c.a,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="chevron-left" size={14} color={c.onAccent} />
          </View>
          <View
            {...panR.panHandlers}
            accessibilityLabel="Kéo để cắt cuối đoạn"
            hitSlop={{ left: 4, right: 12, top: 8, bottom: 8 }}
            style={{
              position: 'absolute',
              right: -HANDLE_W / 2,
              top: 0,
              width: HANDLE_W,
              height: CLIP_H,
              borderRadius: 4,
              backgroundColor: c.a,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="chevron-right" size={14} color={c.onAccent} />
          </View>
        </>
      ) : null}
    </View>
  );
});

/* ------------------------------------------------------------------ Ô chuyển cảnh */

const Junction = memo(function Junction({
  clipId,
  x,
  has,
  onPress,
}: {
  clipId: string;
  x: number;
  has: boolean;
  onPress: (clipId: string) => void;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={() => onPress(clipId)}
      accessibilityRole="button"
      accessibilityLabel={has ? 'Sửa chuyển cảnh' : 'Thêm chuyển cảnh'}
      hitSlop={8}
      style={{
        position: 'absolute',
        left: x - 11,
        top: CLIP_H / 2 - 11,
        width: 22,
        height: 22,
        borderRadius: 5,
        backgroundColor: has ? c.a : c.surface,
        borderWidth: 1,
        borderColor: c.line,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={has ? 'shuffle' : 'plus'} size={12} color={has ? c.onAccent : c.ink} />
    </Pressable>
  );
});

/* ------------------------------------------------------------------ Thanh chữ / nhạc */

const Bar = memo(function Bar({
  id,
  kind,
  left,
  width,
  label,
  selected,
  onSelect,
}: {
  id: string;
  kind: 'text' | 'audio';
  left: number;
  width: number;
  label: string;
  selected: boolean;
  onSelect: (kind: 'text' | 'audio', id: string) => void;
}) {
  const { c } = useTheme();
  const bg = kind === 'text' ? c.at : c.surface2;
  return (
    <Pressable
      onPress={() => onSelect(kind, id)}
      accessibilityRole="button"
      accessibilityLabel={`${kind === 'text' ? 'Chữ' : 'Nhạc'}: ${label}`}
      accessibilityState={{ selected }}
      style={{
        position: 'absolute',
        left,
        width: Math.max(12, width),
        height: ROW_H - 4,
        borderRadius: 5,
        backgroundColor: bg,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? c.a : c.line,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 6,
        overflow: 'hidden',
      }}
    >
      <Icon name={kind === 'text' ? 'type' : 'music'} size={11} color={c.ink} />
      <T v="caption" numberOfLines={1} style={{ fontSize: 11, flexShrink: 1 }}>
        {label}
      </T>
    </Pressable>
  );
});

/* ------------------------------------------------------------------ Timeline */

export function Timeline({
  project,
  pps,
  selected,
  onSelect,
  onTrim,
  onTransition,
}: {
  project: Project;
  pps: number;
  selected: Selected;
  onSelect: (s: Selected) => void;
  onTrim: (id: string, inMs: number, outMs: number) => void;
  onTransition: (clipId: string) => void;
}) {
  const { c } = useTheme();
  const { width: screenW } = useWindowDimensions();
  const pad = screenW / 2;
  const scroll = useRef<ScrollView>(null);
  const dragging = useRef(false);
  const totalMs = projectMs(project);
  const starts = useMemo(() => clipStarts(project), [project]);
  const contentW = Math.max((totalMs / 1000) * pps, 1);

  // Đầu phát chạy (do bộ phát) → cuộn timeline theo, không qua React.
  useEffect(
    () =>
      usePlayhead.subscribe((s, prev) => {
        if (s.timeMs === prev.timeMs || s.source !== 'player' || dragging.current) return;
        scroll.current?.scrollTo({ x: (s.timeMs / 1000) * pps, animated: false });
      }),
    [pps],
  );
  // Đổi mức phóng: giữ nguyên thời điểm đang đứng.
  useEffect(() => {
    const t = usePlayhead.getState().timeMs;
    requestAnimationFrame(() => scroll.current?.scrollTo({ x: (t / 1000) * pps, animated: false }));
  }, [pps]);

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!dragging.current && usePlayhead.getState().source === 'player') return;
      const t = (e.nativeEvent.contentOffset.x / pps) * 1000;
      usePlayhead.getState().seek(Math.min(t, totalMs), 'user');
    },
    [pps, totalMs],
  );

  const selectClip = useCallback(
    (id: string) => onSelect(selected?.kind === 'clip' && selected.id === id ? null : { kind: 'clip', id }),
    [onSelect, selected],
  );
  const selectBar = useCallback(
    (kind: 'text' | 'audio', id: string) => onSelect(selected?.id === id ? null : { kind, id }),
    [onSelect, selected],
  );

  const texts = useMemo(() => textOverlays(project), [project]);
  const audio = project.audio ?? [];
  const textRows = texts.length ? 1 : 0;
  const audioRows = audio.length ? 1 : 0;

  return (
    <View style={{ height: 18 + 8 + CLIP_H + (textRows + audioRows) * ROW_H + 12 }}>
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        onScrollBeginDrag={() => {
          dragging.current = true;
          usePlayhead.getState().setPlaying(false);
          usePlayhead.getState().seek(usePlayhead.getState().timeMs, 'user');
        }}
        onScrollEndDrag={() => {
          dragging.current = false;
        }}
        onMomentumScrollEnd={() => {
          dragging.current = false;
        }}
        contentContainerStyle={{ paddingHorizontal: pad }}
      >
        <View style={{ width: contentW, gap: 8 }}>
          <Ruler totalMs={totalMs} pps={pps} />
          <View style={{ height: CLIP_H }}>
            {project.main.map((clip, i) => (
              <ClipTile
                key={clip.id}
                clip={clip}
                srcMs={sourceMs(project, clip)}
                left={(starts[i] / 1000) * pps}
                pps={pps}
                selected={selected?.kind === 'clip' && selected.id === clip.id}
                onSelect={selectClip}
                onTrim={onTrim}
              />
            ))}
            {project.main.slice(0, -1).map((clip, i) => (
              <Junction
                key={`j${clip.id}`}
                clipId={clip.id}
                x={(starts[i + 1] / 1000) * pps}
                has={!!clip.transitionOut && clip.transitionOut.type !== 'none'}
                onPress={onTransition}
              />
            ))}
          </View>
          {textRows ? (
            <View style={{ height: ROW_H }}>
              {texts.map((x: TextOverlay) => (
                <Bar
                  key={x.id}
                  id={x.id}
                  kind="text"
                  left={(x.startMs / 1000) * pps}
                  width={((x.endMs - x.startMs) / 1000) * pps}
                  label={x.text}
                  selected={selected?.id === x.id}
                  onSelect={selectBar}
                />
              ))}
            </View>
          ) : null}
          {audioRows ? (
            <View style={{ height: ROW_H }}>
              {audio.map((a: AudioClip) => (
                <Bar
                  key={a.id}
                  id={a.id}
                  kind="audio"
                  left={(a.startMs / 1000) * pps}
                  width={(audioMs(project, a) / 1000) * pps}
                  label={audioTitle(project, a)}
                  selected={selected?.id === a.id}
                  onSelect={selectBar}
                />
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>
      {/* Vạch phát cố định giữa màn */}
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: pad - 1, top: 0, bottom: 0, width: 2, backgroundColor: c.negative }}
      />
    </View>
  );
}
