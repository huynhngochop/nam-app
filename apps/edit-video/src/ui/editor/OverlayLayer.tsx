/**
 * Lớp tương tác trên khung xem trước: chạm chữ/nhãn dán để chọn, kéo một ngón để dời, hai ngón để phóng và xoay.
 * Chỉ dùng PanResponder của React Native (0 KB thêm). Lúc kéo chỉ ô đang kéo vẽ lại (state cục bộ); nhả tay mới ghi vào
 * dự án qua `transformOverlay`, nên mỗi lần kéo là một bước hoàn tác.
 *
 * Khi có bộ máy video, chữ thật do bộ máy vẽ trong khung native; lớp này vẽ chữ trong suốt cùng cỡ để có vùng chạm và
 * khung chọn. Khi chưa có bộ máy, lớp này vẽ luôn chữ và emoji để thử bố cục.
 * Mỗi ô chỉ vẽ lại khi danh sách lớp đang hiện ở đầu phát đổi, không vẽ lại theo từng khung hình.
 */
import React, { memo, useMemo, useRef, useState } from 'react';
import { Image, PanResponder, Text, View, type GestureResponderEvent } from 'react-native';
import type { Overlay } from '../../engine/types';
import { overlaysAt, transformOverlay } from '../../editor/ops';
import { overlayKind } from '../../editor/stickers';
import { usePlayhead } from '../../editor/playhead';
import type { Selection } from '../../editor/history';
import { argbToRgba, type Apply } from './sheets';

type Gesture = { dx: number; dy: number; scale: number; rot: number };
const IDLE: Gesture = { dx: 0, dy: 0, scale: 1, rot: 0 };

function touchesOf(e: GestureResponderEvent) {
  return e.nativeEvent.touches ?? [];
}

const OverlayBox = memo(function OverlayBox({
  o,
  w,
  h,
  selected,
  drawContent,
  aspect,
  onSelect,
  apply,
}: {
  o: Overlay;
  w: number;
  h: number;
  selected: boolean;
  drawContent: boolean;
  /** Tỉ lệ rộng/cao của file lớp video (đợt 3); không biết thì 16:9. */
  aspect?: number;
  onSelect: (s: Selection) => void;
  apply: Apply;
}) {
  const [g, setG] = useState<Gesture>(IDLE);
  const live = useRef(IDLE);
  const pinch = useRef<{ dist: number; angle: number } | null>(null);
  const pinched = useRef(false);
  const latest = useRef({ o, w, h, selected, onSelect, apply });
  latest.current = { o, w, h, selected, onSelect, apply };

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          const { o: cur, selected: on, onSelect: sel } = latest.current;
          pinch.current = null;
          pinched.current = false;
          live.current = IDLE;
          if (!on) sel({ kind: overlayKind(cur), id: cur.id });
        },
        onPanResponderMove: (e, gs) => {
          const ts = touchesOf(e);
          if (ts.length >= 2) {
            const [a, b] = ts;
            const dist = Math.hypot(b.pageX - a.pageX, b.pageY - a.pageY);
            const angle = (Math.atan2(b.pageY - a.pageY, b.pageX - a.pageX) * 180) / Math.PI;
            if (!pinch.current) {
              pinch.current = { dist: Math.max(1, dist) / live.current.scale, angle: angle - live.current.rot };
              pinched.current = true;
            }
            live.current = {
              ...live.current,
              scale: dist / pinch.current.dist,
              rot: angle - pinch.current.angle,
            };
          } else if (!pinched.current) {
            live.current = { ...live.current, dx: gs.dx, dy: gs.dy };
          }
          setG(live.current);
        },
        onPanResponderRelease: () => {
          const { o: cur, w: W, h: H, apply: ap } = latest.current;
          const v = live.current;
          live.current = IDLE;
          setG(IDLE);
          const moved = Math.abs(v.dx) > 2 || Math.abs(v.dy) > 2;
          if (!moved && !pinched.current) return; // chỉ là chạm để chọn
          const pos = cur.position ?? { x: 0.5, y: 0.5 };
          ap((p, now) =>
            transformOverlay(
              p,
              cur.id,
              {
                x: pos.x + v.dx / W,
                y: pos.y + v.dy / H,
                scale: pinched.current ? (cur.scale ?? 1) * v.scale : undefined,
                rotation: pinched.current ? (cur.rotation ?? 0) + v.rot : undefined,
              },
              now,
            ),
          );
        },
        onPanResponderTerminate: () => {
          live.current = IDLE;
          setG(IDLE);
        },
      }),
    [],
  );

  const pos = o.position ?? { x: 0.5, y: 0.5 };
  const scale = (o.scale ?? 1) * g.scale;
  const rot = (o.rotation ?? 0) + g.rot;
  const cx = pos.x * w + g.dx;
  const cy = pos.y * h + g.dy;

  let content: React.ReactNode;
  if (o.type === 'sticker') {
    const sw = (o.width ?? 0.3) * w;
    content = drawContent ? (
      <Image source={{ uri: o.uri }} style={{ width: sw, height: sw }} resizeMode="contain" />
    ) : (
      <View style={{ width: sw, height: sw }} />
    );
  } else if (o.type === 'video') {
    // Lớp video chồng (đợt 3): bộ máy vẽ hình, ở đây là vùng chạm đúng tỉ lệ file gốc. Chưa có bộ máy thì vẽ ảnh
    // (lớp ảnh) hoặc một khung mờ (lớp video) để thử bố cục.
    const vw = (o.width ?? 0.5) * w;
    const vh = vw / (aspect && aspect > 0 ? aspect : 16 / 9);
    const r = (o.radius ?? 0) * vw;
    content = !drawContent ? (
      <View style={{ width: vw, height: vh }} />
    ) : o.kind === 'image' ? (
      <Image source={{ uri: o.uri }} style={{ width: vw, height: vh, borderRadius: r }} resizeMode="cover" />
    ) : (
      <View
        style={{
          width: vw,
          height: vh,
          borderRadius: r,
          backgroundColor: 'rgba(255,255,255,0.18)',
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.5)',
        }}
      />
    );
  } else {
    const s = o.style ?? {};
    const fontSize = Math.max(6, (s.size ?? 0.06) * h);
    const shadow = s.shadow?.color ?? s.stroke?.color;
    content = (
      <Text
        style={{
          maxWidth: w * (s.maxWidth ?? 0.9),
          fontSize,
          lineHeight: fontSize * (s.lineHeight ?? 1.15),
          letterSpacing: (s.letterSpacing ?? 0) * fontSize,
          fontWeight: s.bold ? '700' : '400',
          fontStyle: s.italic ? 'italic' : 'normal',
          textAlign: s.align ?? 'center',
          paddingHorizontal: s.box ? fontSize * (s.box.padding ?? 0.25) : 0,
          paddingVertical: s.box ? fontSize * (s.box.padding ?? 0.25) * 0.5 : 0,
          color: drawContent ? argbToRgba(s.color ?? '#FFFFFF') : 'transparent',
          backgroundColor: drawContent && s.box ? argbToRgba(s.box.color) : undefined,
          borderRadius: s.box ? fontSize * (s.box.radius ?? 0) : 0,
          overflow: 'hidden',
          textShadowColor: drawContent && shadow ? argbToRgba(shadow) : undefined,
          textShadowRadius: drawContent && shadow ? 3 : 0,
        }}
      >
        {o.text}
      </Text>
    );
  }

  // Khung bao lớn căn giữa tại tâm lớp: ô bên trong tự co theo nội dung, không cần đo.
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: cx - w,
        top: cy - h,
        width: 2 * w,
        height: 2 * h,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        {...pan.panHandlers}
        accessibilityRole="button"
        accessibilityLabel={o.type === 'text' ? o.text : o.type === 'video' ? 'Lớp video' : 'Nhãn dán'}
        accessibilityState={{ selected }}
        style={{
          padding: 4,
          borderWidth: selected ? 1.5 : 0,
          borderColor: '#ffffff',
          borderStyle: 'dashed',
          borderRadius: 4,
          transform: [{ rotate: `${rot}deg` }, { scale }],
        }}
      >
        {content}
      </View>
    </View>
  );
});

/** Lớp chọn/kéo chữ và nhãn dán trên khung `width` × `height`. */
export function OverlayLayer({
  overlays,
  width,
  height,
  selected,
  drawContent,
  aspects,
  onSelect,
  apply,
  onClipTransform,
}: {
  overlays: Overlay[] | undefined;
  width: number;
  height: number;
  selected: Selection;
  drawContent: boolean;
  /** Tỉ lệ file của lớp video theo URI (`meta.aspects`). */
  aspects?: Record<string, number>;
  onSelect: (s: Selection) => void;
  apply: Apply;
  /**
   * C1: khi đang chọn một đoạn chính, kéo một ngón ở chỗ trống để dời đoạn, hai ngón để phóng và xoay. `dx`, `dy` tính
   * theo bề rộng / bề cao khung; `scale` là hệ số nhân, `rot` là độ. Gọi một lần lúc nhả tay.
   */
  onClipTransform?: (g: Gesture) => void;
}) {
  // Chỉ vẽ lại khi tập lớp đang hiện đổi (chuỗi id), không theo từng khung hình.
  const visibleKey = usePlayhead((s) =>
    overlaysAt({ overlays }, s.timeMs)
      .map((o) => o.id)
      .join('|'),
  );
  const visible = useMemo(() => {
    const ids = new Set(visibleKey ? visibleKey.split('|') : []);
    const list = overlays ?? [];
    // Lớp đang chọn luôn hiện để chỉnh, kể cả khi đầu phát nằm ngoài thời gian của nó.
    return list.filter((o) => ids.has(o.id) || o.id === selected?.id);
  }, [visibleKey, overlays, selected?.id]);
  const overlaySelected = selected?.kind === 'text' || selected?.kind === 'sticker';
  const clipSelected = selected?.kind === 'clip' && !!onClipTransform;
  const [cg, setCg] = useState<Gesture>(IDLE);
  const clipLatest = useRef({ width, height, onClipTransform, onSelect });
  clipLatest.current = { width, height, onClipTransform, onSelect };
  const clipLive = useRef(IDLE);
  const clipPinch = useRef<{ dist: number; angle: number } | null>(null);
  const clipPinched = useRef(false);
  const clipPan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          clipPinch.current = null;
          clipPinched.current = false;
          clipLive.current = IDLE;
        },
        onPanResponderMove: (e, gs) => {
          const ts = touchesOf(e);
          if (ts.length >= 2) {
            const [a, b] = ts;
            const dist = Math.hypot(b.pageX - a.pageX, b.pageY - a.pageY);
            const angle = (Math.atan2(b.pageY - a.pageY, b.pageX - a.pageX) * 180) / Math.PI;
            if (!clipPinch.current) {
              clipPinch.current = {
                dist: Math.max(1, dist) / clipLive.current.scale,
                angle: angle - clipLive.current.rot,
              };
              clipPinched.current = true;
            }
            clipLive.current = {
              ...clipLive.current,
              scale: dist / clipPinch.current.dist,
              rot: angle - clipPinch.current.angle,
            };
          } else if (!clipPinched.current) {
            clipLive.current = { ...clipLive.current, dx: gs.dx, dy: gs.dy };
          }
          setCg(clipLive.current);
        },
        onPanResponderRelease: () => {
          const { width: W, height: H, onClipTransform: done, onSelect: sel } = clipLatest.current;
          const v = clipLive.current;
          clipLive.current = IDLE;
          setCg(IDLE);
          const moved = Math.abs(v.dx) > 2 || Math.abs(v.dy) > 2;
          if (!moved && !clipPinched.current) {
            sel(null); // chạm chỗ trống: bỏ chọn như với chữ
            return;
          }
          done?.({
            dx: v.dx / W,
            dy: v.dy / H,
            scale: clipPinched.current ? v.scale : 1,
            rot: clipPinched.current ? v.rot : 0,
          });
        },
        onPanResponderTerminate: () => {
          clipLive.current = IDLE;
          setCg(IDLE);
        },
      }),
    [],
  );
  const gestureOn = cg !== IDLE;
  return (
    <View
      style={{ position: 'absolute', left: 0, top: 0, width, height, overflow: 'hidden' }}
      {...(clipSelected
        ? clipPan.panHandlers
        : { onStartShouldSetResponder: () => overlaySelected, onResponderRelease: () => onSelect(null) })}
    >
      {clipSelected ? (
        <View
          pointerEvents="none"
          accessibilityLabel="Kéo để dời đoạn, chụm hai ngón để phóng và xoay"
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width,
            height,
            borderWidth: 2,
            borderColor: gestureOn ? '#ffffff' : 'rgba(255,255,255,0.45)',
            borderStyle: 'dashed',
            transform: [{ translateX: cg.dx }, { translateY: cg.dy }, { rotate: `${cg.rot}deg` }, { scale: cg.scale }],
          }}
        />
      ) : null}
      {visible.map((o) => (
        <OverlayBox
          key={o.id}
          o={o}
          w={width}
          h={height}
          selected={selected?.id === o.id}
          drawContent={drawContent}
          aspect={o.type === 'video' ? aspects?.[o.uri] : undefined}
          onSelect={onSelect}
          apply={apply}
        />
      ))}
    </View>
  );
}
