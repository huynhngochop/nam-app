/**
 * Timeline kiểu ứng dụng dựng video trên điện thoại: vạch phát cố định giữa màn, nội dung cuộn ngang bên dưới.
 * - Kéo timeline = tua. Khi đang phát, timeline tự cuộn theo đầu phát (scrollTo trực tiếp, không vẽ lại React).
 * - Chạm một đoạn để chọn; đoạn đang chọn có hai tay nắm để cắt đầu/đuôi (kéo xong mới ghi vào dự án).
 * - Ô nhỏ giữa hai đoạn: chuyển cảnh từ đoạn trước sang đoạn sau (`transitionOut` của đoạn trước).
 * - Dưới lớp chính là các rãnh phụ: chữ, nhãn dán, hiệu ứng, âm thanh. Mục chồng thời gian xếp thành nhiều hàng
 *   (`packLanes`). Mục đang chọn kéo được hai mép (đổi thời gian) và kéo thân (dời), nhả tay mới ghi vào dự án.
 * Chỉ dùng ScrollView + PanResponder của React Native (0 KB thêm), mỗi đoạn và mỗi mục là React.memo; đầu phát chạy
 * không làm timeline vẽ lại (cuộn bằng scrollTo).
 */
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
} from 'react-native';
import { Icon, T, useTheme } from '@nam/ui';
import type { IconName } from '@nam/ui';
import type { MainClip, Project } from '../editor/model';
import type { Selection } from '../editor/history';
import {
  MIN_CLIP_MS,
  clipMs,
  clipStarts,
  formatMs,
  packLanes,
  projectMs,
  sourceMs,
  trackItems,
  type TrackItem,
  type TrackKind,
} from '../editor/ops';
import { usePlayhead } from '../editor/playhead';
import { tick } from '../engine';
import { SNAP_PX, snapDelta, snapPoints, type SnapPoint } from '../editor/snap';
import { pinchPps } from '../editor/ops-round5';
import { AudioWave } from './editor/AudioWave';
import { MediaThumb } from './components';
import { editor2 as e2 } from '../i18n/editor2';

export const PPS_MIN = 16;
export const PPS_MAX = 240;
const CLIP_H = 56;
const ROW_H = 28;
const HANDLE_W = 16;
/** Số hàng rãnh phụ thấy cùng lúc; nhiều hơn thì cuộn dọc. */
const MAX_VISIBLE_ROWS = 4;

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
  missing,
  onSelect,
  onTrim,
}: {
  clip: MainClip;
  /** Độ dài file gốc (video), để không kéo quá. */
  srcMs: number;
  left: number;
  pps: number;
  selected: boolean;
  /** A5: file gốc đã bị xoá hoặc chuyển đi. */
  missing?: boolean;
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
  // Phát ngược: mép trái của đoạn là điểm RA của nguồn, mép phải là điểm VÀO.
  const rev = clip.type === 'video' && !!clip.reverse;

  const limits = useMemo(
    () => ({
      // Tay trái: không qua đầu file, không làm đoạn ngắn hơn MIN_CLIP_MS.
      lMin: isImage ? -Infinity : rev ? -(srcMs - outMs) / msPerPx : -inMs / msPerPx,
      lMax: (outMs - inMs - MIN_CLIP_MS * speed) / msPerPx,
      rMin: -(outMs - inMs - MIN_CLIP_MS * speed) / msPerPx,
      rMax: isImage ? Infinity : rev ? inMs / msPerPx : (srcMs - outMs) / msPerPx,
    }),
    [msPerPx, isImage, rev, inMs, outMs, speed, srcMs],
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
          else if (rev) onTrim(clip.id, inMs, outMs - v * msPerPx);
          else onTrim(clip.id, inMs + v * msPerPx, outMs);
        } else if (rev) onTrim(clip.id, inMs - v * msPerPx, outMs);
        else onTrim(clip.id, inMs, outMs + v * msPerPx);
      },
      onPanResponderTerminate: () => setDrag({ l: 0, r: 0 }),
    });
  // Tạo lại khi đoạn hoặc mức phóng đổi (giới hạn kéo đổi theo).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const panL = useMemo(() => makePan('l'), [limits, clip, pps, rev]);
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
        accessibilityLabel={`Đoạn ${isImage ? 'ảnh' : 'video'}, ${formatMs(clipMs(clip), true)}${missing ? ', mất file gốc' : ''}`}
        accessibilityState={{ selected }}
        style={{
          flex: 1,
          flexDirection: 'row',
          overflow: 'hidden',
          borderRadius: 6,
          borderWidth: 2,
          borderColor: selected ? c.a : missing ? c.negative : 'transparent',
          backgroundColor: c.surface2,
        }}
      >
        {Array.from({ length: thumbs }, (_, i) => (
          <MediaThumb key={i} uri={clip.uri} kind={clip.type} width={CLIP_H} height={CLIP_H} rounded={false} />
        ))}
        {clip.effects?.length || clip.animationIn || clip.animationOut ? (
          <View
            style={{
              position: 'absolute',
              right: 4,
              top: 3,
              backgroundColor: 'rgba(0,0,0,0.6)',
              borderRadius: 4,
              paddingHorizontal: 3,
              flexDirection: 'row',
              gap: 2,
            }}
          >
            {clip.effects?.length ? <Icon name="star" size={10} color="#ffffff" /> : null}
            {clip.animationIn || clip.animationOut ? <Icon name="log-in" size={10} color="#ffffff" /> : null}
          </View>
        ) : null}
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
        {missing ? (
          <View
            style={{
              ...StyleSheet.absoluteFillObject,
              backgroundColor: 'rgba(0,0,0,0.55)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="alert-triangle" size={18} color={c.negative} />
          </View>
        ) : null}
        {/* C2: điểm keyframe (hình thoi) theo thời gian trong đoạn. */}
        {(clip.motion?.keyframes ?? []).slice(0, 40).map((k) => (
          <View
            key={`kf${k.atMs}`}
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: Math.max(0, (k.atMs / 1000) * pps - drag.l - 4),
              bottom: 4,
              width: 8,
              height: 8,
              backgroundColor: '#ffffff',
              borderWidth: 1,
              borderColor: '#000000',
              transform: [{ rotate: '45deg' }],
            }}
          />
        ))}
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

/* ------------------------------------------------------------------ Mục trên rãnh phụ */

const KIND_ICON: Record<TrackKind, IconName> = { text: 'type', sticker: 'smile', effect: 'star', audio: 'music' };
const KIND_LABEL: Record<TrackKind, string> = {
  text: e2.menu.text,
  sticker: e2.menu.sticker,
  effect: e2.menu.effect,
  audio: e2.menu.audio,
};

type Mode = 'move' | 'start' | 'end';

const ItemBar = memo(function ItemBar({
  item,
  pps,
  selected,
  onSelect,
  onRange,
  getSnap,
}: {
  item: TrackItem;
  pps: number;
  selected: boolean;
  onSelect: (item: TrackItem) => void;
  onRange: (kind: TrackKind, id: string, startMs: number, endMs: number, mode: Mode) => void;
  /** B4: điểm dính (ranh giới đoạn, đầu phát, mép mục khác). */
  getSnap?: () => SnapPoint[];
}) {
  const { c } = useTheme();
  // Độ lệch đang kéo (px) của mép trái / phải; kéo thân thì cả hai cùng lệch.
  const [drag, setDrag] = useState({ l: 0, r: 0 });
  const latest = useRef({ item, pps, onRange, onSelect, getSnap });
  latest.current = { item, pps, onRange, onSelect, getSnap };
  // Độ dời đã dính (px) theo mép đang kéo; điểm dính tính một lần lúc bắt đầu kéo.
  const points = useRef<SnapPoint[]>([]);
  // Điểm đang dính (ms) để rung một lần khi mới dính và vẽ vạch dính; null khi không dính.
  const stuck = useRef<number | null>(null);
  const [snapAt, setSnapAt] = useState<number | null>(null);
  const snapped = (mode: Mode, dx: number, live = false): number => {
    const { item: it, pps: k } = latest.current;
    const edges = mode === 'move' ? [it.startMs, it.endMs] : mode === 'start' ? [it.startMs] : [it.endMs];
    const r = snapDelta(edges, (dx / k) * 1000, points.current, (SNAP_PX / k) * 1000, it.id);
    if (live && r.atMs !== stuck.current) {
      stuck.current = r.atMs;
      setSnapAt(r.atMs);
      if (r.atMs !== null) tick();
    }
    return (r.dMs / 1000) * k;
  };
  const minPx = (MIN_CLIP_MS / 1000) * pps;

  const pans = useMemo(() => {
    const make = (mode: Mode) =>
      PanResponder.create({
        // Mục đang chọn giữ cử chỉ ngay từ lúc chạm (kéo thân = dời, chạm nhẹ = bỏ chọn), không để timeline cuộn.
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          points.current = latest.current.getSnap?.() ?? [];
          stuck.current = null;
        },
        onPanResponderMove: (_, raw) => {
          const { item: it, pps: k } = latest.current;
          const g = { dx: snapped(mode, raw.dx, true) };
          const w = ((it.endMs - it.startMs) / 1000) * k;
          const min = (MIN_CLIP_MS / 1000) * k;
          if (mode === 'move') {
            const dx = Math.max(-(it.startMs / 1000) * k, g.dx);
            setDrag({ l: dx, r: dx });
          } else if (mode === 'start') {
            setDrag({ l: Math.max(-(it.startMs / 1000) * k, Math.min(w - min, g.dx)), r: 0 });
          } else setDrag({ l: 0, r: Math.max(min - w, g.dx) });
        },
        onPanResponderRelease: (_, raw) => {
          const { item: it, pps: k, onRange: commit, onSelect: tap } = latest.current;
          setDrag({ l: 0, r: 0 });
          stuck.current = null;
          setSnapAt(null);
          if (Math.abs(raw.dx) < 3) {
            if (mode === 'move') tap(it);
            return;
          }
          const g = { dx: snapped(mode, raw.dx) };
          const dMs = (g.dx / k) * 1000;
          if (mode === 'move') commit(it.kind, it.id, it.startMs + dMs, it.endMs + dMs, 'move');
          else if (mode === 'start') commit(it.kind, it.id, it.startMs + dMs, it.endMs, 'start');
          else commit(it.kind, it.id, it.startMs, it.endMs + dMs, 'end');
        },
        onPanResponderTerminate: () => {
          setDrag({ l: 0, r: 0 });
          stuck.current = null;
          setSnapAt(null);
        },
      });
    return { move: make('move'), start: make('start'), end: make('end') };
  }, []);

  const left = (item.startMs / 1000) * pps + drag.l;
  const width = Math.max(minPx, ((item.endMs - item.startMs) / 1000) * pps - drag.l + drag.r);
  const bg =
    item.kind === 'text' ? c.at : item.kind === 'effect' ? '#3b2a4f' : item.kind === 'sticker' ? '#3a3320' : c.surface2;
  const bodyStyle = {
    flex: 1,
    borderRadius: 5,
    backgroundColor: bg,
    borderWidth: selected ? 2 : 1,
    borderColor: selected ? c.a : c.line,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 4,
    paddingHorizontal: selected ? HANDLE_W / 2 + 2 : 6,
    overflow: 'hidden' as const,
  };
  const inner = (
    <>
      {item.wave ? (
        <AudioWave
          uri={item.wave.uri}
          inMs={item.wave.inMs}
          outMs={item.wave.outMs}
          width={((item.endMs - item.startMs) / 1000) * pps}
          height={ROW_H - 4}
          color={c.ink}
        />
      ) : null}
      <Icon name={KIND_ICON[item.kind]} size={11} color={c.ink} />
      <T v="caption" numberOfLines={1} style={{ fontSize: 11, flexShrink: 1 }}>
        {item.label}
      </T>
    </>
  );
  return (
    <View style={{ position: 'absolute', left, width: Math.max(12, width), top: 2, height: ROW_H - 4 }}>
      {snapAt !== null ? (
        <View
          pointerEvents="none"
          testID="snap-guide"
          style={{
            position: 'absolute',
            left: (snapAt / 1000) * pps - left - 1,
            top: -4,
            bottom: -4,
            width: 2,
            backgroundColor: c.a,
          }}
        />
      ) : null}
      {selected ? (
        <View
          {...pans.move.panHandlers}
          accessible
          accessibilityRole="button"
          accessibilityLabel={`${KIND_LABEL[item.kind]}: ${item.label}, từ ${formatMs(item.startMs, true)}`}
          accessibilityState={{ selected }}
          accessibilityHint="Kéo để dời, chạm để bỏ chọn"
          style={bodyStyle}
        >
          {inner}
        </View>
      ) : (
        <Pressable
          onPress={() => onSelect(item)}
          accessibilityRole="button"
          accessibilityLabel={`${KIND_LABEL[item.kind]}: ${item.label}, từ ${formatMs(item.startMs, true)}`}
          accessibilityState={{ selected }}
          style={bodyStyle}
        >
          {inner}
        </Pressable>
      )}
      {selected ? (
        <>
          <View
            {...pans.start.panHandlers}
            accessibilityLabel="Kéo để đổi lúc bắt đầu"
            hitSlop={{ left: 12, right: 4, top: 6, bottom: 6 }}
            style={{
              position: 'absolute',
              left: -HANDLE_W / 2,
              top: 0,
              bottom: 0,
              width: HANDLE_W,
              borderRadius: 4,
              backgroundColor: c.a,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="chevron-left" size={12} color={c.onAccent} />
          </View>
          <View
            {...pans.end.panHandlers}
            accessibilityLabel="Kéo để đổi lúc kết thúc"
            hitSlop={{ left: 4, right: 12, top: 6, bottom: 6 }}
            style={{
              position: 'absolute',
              right: -HANDLE_W / 2,
              top: 0,
              bottom: 0,
              width: HANDLE_W,
              borderRadius: 4,
              backgroundColor: c.a,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="chevron-right" size={12} color={c.onAccent} />
          </View>
        </>
      ) : null}
    </View>
  );
});

/** Một hàng của rãnh phụ (đã xếp không chồng). */
const Lane = memo(function Lane({
  items,
  pps,
  selectedId,
  onSelect,
  onRange,
  getSnap,
}: {
  items: TrackItem[];
  pps: number;
  selectedId: string | null;
  onSelect: (item: TrackItem) => void;
  onRange: (kind: TrackKind, id: string, startMs: number, endMs: number, mode: Mode) => void;
  getSnap?: () => SnapPoint[];
}) {
  return (
    <View style={{ height: ROW_H }}>
      {items.map((it) => (
        <ItemBar
          key={it.id}
          item={it}
          pps={pps}
          selected={selectedId === it.id}
          onSelect={onSelect}
          onRange={onRange}
          getSnap={getSnap}
        />
      ))}
    </View>
  );
});

const LANE_ORDER: TrackKind[] = ['text', 'sticker', 'effect', 'audio'];

/** Chiều cao timeline theo số hàng rãnh phụ (màn chỉnh sửa dùng để chia chỗ cho khung xem trước). */
export function timelineHeight(rows: number): number {
  return 18 + 8 + CLIP_H + 8 + Math.min(rows, MAX_VISIBLE_ROWS) * ROW_H + 8;
}

/* ------------------------------------------------------------------ Timeline */

export function Timeline({
  project,
  pps,
  selected,
  onSelect,
  onTrim,
  onTransition,
  onItemRange,
  onAdd,
  onZoom,
  missing,
}: {
  project: Project;
  pps: number;
  /** B3: chụm hai ngón trên timeline để phóng. */
  onZoom?: (pps: number) => void;
  /** A5: id các đoạn mất file gốc. */
  missing?: ReadonlySet<string>;
  selected: Selection;
  onSelect: (s: Selection) => void;
  onTrim: (id: string, inMs: number, outMs: number) => void;
  onTransition: (clipId: string) => void;
  onItemRange: (kind: TrackKind, id: string, startMs: number, endMs: number, mode: Mode) => void;
  onAdd?: () => void;
}) {
  const { c } = useTheme();
  const { width: screenW } = useWindowDimensions();
  const pad = screenW / 2;
  const scroll = useRef<ScrollView>(null);
  const dragging = useRef(false);
  const totalMs = projectMs(project);
  const starts = useMemo(() => clipStarts(project), [project]);
  const contentW = Math.max((totalMs / 1000) * pps, 1);
  // B3: hai ngón chạm timeline thì giành cử chỉ khỏi ScrollView và đổi mức phóng theo khoảng cách hai ngón.
  const pinch = useRef<{ d0: number; pps0: number } | null>(null);
  const zoomRef = useRef({ pps, onZoom });
  zoomRef.current = { pps, onZoom };
  const pinchResponder = useMemo(() => {
    const dist = (e: GestureResponderEvent) => {
      const t = e.nativeEvent.touches;
      return t.length < 2 ? 0 : Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
    };
    const two = (e: GestureResponderEvent) => !!zoomRef.current.onZoom && e.nativeEvent.touches.length >= 2;
    return {
      onStartShouldSetResponderCapture: two,
      onMoveShouldSetResponderCapture: two,
      onResponderGrant: (e: GestureResponderEvent) => {
        pinch.current = { d0: dist(e), pps0: zoomRef.current.pps };
      },
      onResponderMove: (e: GestureResponderEvent) => {
        const g = pinch.current;
        const d = dist(e);
        if (!g || !d) return;
        if (!g.d0) {
          g.d0 = d;
          return;
        }
        const next = pinchPps(g.pps0, g.d0, d, PPS_MIN, PPS_MAX);
        if (next !== zoomRef.current.pps) zoomRef.current.onZoom?.(next);
      },
      onResponderRelease: () => {
        pinch.current = null;
      },
      onResponderTerminate: () => {
        pinch.current = null;
      },
      onResponderTerminationRequest: () => false,
    };
  }, []);

  // Đầu phát chạy (do bộ phát) hoặc nhảy tới một mốc → cuộn timeline theo, không qua React.
  useEffect(
    () =>
      usePlayhead.subscribe((s, prev) => {
        if (s.timeMs === prev.timeMs || s.source === 'user' || dragging.current) return;
        scroll.current?.scrollTo({ x: (s.timeMs / 1000) * pps, animated: s.source === 'jump' });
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
      if (!dragging.current && usePlayhead.getState().source !== 'user') return;
      const t = (e.nativeEvent.contentOffset.x / pps) * 1000;
      usePlayhead.getState().seek(Math.min(t, totalMs), 'user');
    },
    [pps, totalMs],
  );

  const selectClip = useCallback(
    (id: string) => onSelect(selected?.kind === 'clip' && selected.id === id ? null : { kind: 'clip', id }),
    [onSelect, selected],
  );
  const selectItem = useCallback(
    (it: TrackItem) => {
      if (selected?.id === it.id) {
        onSelect(null);
        return;
      }
      onSelect({ kind: it.kind, id: it.id });
      // Đầu phát ngoài thời gian của mục: nhảy tới đầu mục để thấy nó trên khung xem trước.
      const now = usePlayhead.getState().timeMs;
      if (now < it.startMs || now >= it.endMs) usePlayhead.getState().seek(it.startMs, 'jump');
    },
    [onSelect, selected],
  );

  const lanes = useMemo(() => {
    const byKind = trackItems(project);
    const out: TrackItem[][] = [];
    for (const k of LANE_ORDER) out.push(...packLanes(byKind[k]));
    return out;
  }, [project]);
  // B4: điểm dính đọc lúc bắt đầu kéo (đầu phát lấy giá trị lúc đó, không vẽ lại timeline khi phát).
  const snapSrc = useRef({ starts, totalMs, lanes });
  snapSrc.current = { starts, totalMs, lanes };
  const getSnap = useCallback(() => {
    const { starts: st, totalMs: tot, lanes: ls } = snapSrc.current;
    return snapPoints(st, tot, ls.flat(), usePlayhead.getState().timeMs);
  }, []);
  const rowsH = lanes.length * ROW_H;
  const visibleRowsH = Math.min(lanes.length, MAX_VISIBLE_ROWS) * ROW_H;
  const selectedId = selected && selected.kind !== 'clip' ? selected.id : null;

  return (
    <View style={{ height: timelineHeight(lanes.length) }} {...pinchResponder}>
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
                missing={missing?.has(clip.id)}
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
          {lanes.length ? (
            <ScrollView
              style={{ height: visibleRowsH, width: contentW }}
              nestedScrollEnabled
              scrollEnabled={rowsH > visibleRowsH}
              showsVerticalScrollIndicator={rowsH > visibleRowsH}
            >
              {lanes.map((items, i) => (
                <Lane
                  key={i}
                  items={items}
                  pps={pps}
                  selectedId={selectedId}
                  onSelect={selectItem}
                  onRange={onItemRange}
                  getSnap={getSnap}
                />
              ))}
            </ScrollView>
          ) : null}
        </View>
      </ScrollView>
      {/* Vạch phát cố định giữa màn */}
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: pad - 1, top: 0, bottom: 0, width: 2, backgroundColor: c.negative }}
      />
      {onAdd ? (
        <Pressable
          onPress={onAdd}
          accessibilityRole="button"
          accessibilityLabel={e2.addMore}
          hitSlop={6}
          style={{
            position: 'absolute',
            right: 10,
            top: 18 + 8 + (CLIP_H - 36) / 2,
            width: 36,
            height: 36,
            borderRadius: 8,
            backgroundColor: c.ink,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="plus" size={20} color={c.bg} />
        </Pressable>
      ) : null}
    </View>
  );
}
