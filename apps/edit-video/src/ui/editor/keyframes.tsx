/**
 * C2 keyframe: nút thêm/xoá điểm ở hàng nút phát và phần keyframe trong bảng "Biến đổi". Logic thuần ở
 * `src/editor/ops-round5.ts`; bộ máy đã nội suy `motion.keyframes` cho cả xem trước và xuất.
 */
import React from 'react';
import { View } from 'react-native';
import { Button, Chip, Chips, IconButton, Slider, T, useTheme } from '@nam/ui';
import type { MainClip, Project } from '../../engine/types';
import { clipTransformAt } from '../../engine/timeline';
import { usePlayhead } from '../../editor/playhead';
import { ZOOM_MAX, ZOOM_MIN, clipStarts } from '../../editor/ops';
import {
  addKeyframe,
  clearKeyframes,
  clipOffsetAt,
  keyframeNear,
  keyframesOf,
  removeKeyframe,
  setTransformAt,
} from '../../editor/ops-round5';
import { editor5 as e5 } from '../../i18n/editor5';
import type { Apply } from './sheets';

const sec = (ms: number) => (Math.round(ms / 100) / 10).toLocaleString('vi-VN');

const offsetNow = (project: Project, clip: MainClip) =>
  clipOffsetAt(project, clip.id, usePlayhead.getState().timeMs) ?? 0;

/** Đầu phát đang đứng trên một điểm của đoạn không. Chỉ vẽ lại khi kết quả đổi, không theo từng khung lúc phát. */
function useOnKeyframe(project: Project, clip: MainClip): boolean {
  return usePlayhead((s) => keyframeNear(clip, clipOffsetAt(project, clip.id, s.timeMs) ?? 0) >= 0);
}

/** Nút hình tâm ngắm ở hàng nút phát khi đang chọn một đoạn: bấm để thêm hoặc xoá điểm ở đầu phát. */
export function KeyframeButton({
  project,
  clip,
  apply,
  toast,
}: {
  project: Project;
  clip: MainClip;
  apply: Apply;
  toast: (s: string) => void;
}) {
  const { c } = useTheme();
  const on = useOnKeyframe(project, clip);
  return (
    <IconButton
      icon="target"
      label={on ? e5.keyframe.toggleOff : e5.keyframe.toggleOn}
      color={on ? c.a : c.ink}
      onPress={() => {
        const off = offsetNow(project, clip);
        apply((p, now) => (on ? removeKeyframe(p, clip.id, off, now) : addKeyframe(p, clip.id, off, now)));
        toast(on ? e5.keyframe.removed : e5.keyframe.added);
      }}
    />
  );
}

/** Phần keyframe trong bảng Biến đổi: danh sách điểm, thêm/xoá, và bốn thanh đổi dáng ở đầu phát. */
export function KeyframeBody({ project, clip, apply }: { project: Project; clip: MainClip; apply: Apply }) {
  // Bảng mở thì đầu phát dừng; đọc vị trí theo từng lần tua để thanh kéo hiện dáng ở đúng chỗ.
  const off = usePlayhead((s) => clipOffsetAt(project, clip.id, s.timeMs) ?? 0);
  const on = keyframeNear(clip, off) >= 0;
  const ks = keyframesOf(clip);
  const cur = clipTransformAt(clip, off);
  const start = clipStarts(project)[project.main.findIndex((x) => x.id === clip.id)] ?? 0;
  const set = (patch: Parameters<typeof setTransformAt>[3], key: string) =>
    apply((p, now) => setTransformAt(p, clip.id, off, patch, now), `kf-${key}-${clip.id}-${off}`);
  const zoomV = (Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, cur.scale)) - ZOOM_MIN) / (ZOOM_MAX - ZOOM_MIN);
  return (
    <View style={{ gap: 10 }}>
      <T v="caption" weight="bold">
        {e5.keyframe.title} · {e5.keyframe.count(ks.length)}
      </T>
      <T v="caption" muted>
        {e5.keyframe.hint}
      </T>
      {ks.length ? (
        <Chips scroll>
          {ks.map((k) => (
            <Chip
              key={k.atMs}
              label={e5.keyframe.at(sec(k.atMs))}
              selected={Math.abs(k.atMs - off) <= 120}
              onPress={() => {
                usePlayhead.getState().setPlaying(false);
                usePlayhead.getState().seek(start + k.atMs, 'jump');
              }}
            />
          ))}
        </Chips>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Button
          title={on ? e5.keyframe.remove : e5.keyframe.add}
          variant="secondary"
          icon="target"
          onPress={() =>
            apply((p, now) => (on ? removeKeyframe(p, clip.id, off, now) : addKeyframe(p, clip.id, off, now)))
          }
        />
        {ks.length ? (
          <Button
            title={e5.keyframe.clear}
            variant="secondary"
            icon="x-circle"
            onPress={() => apply((p, now) => clearKeyframes(p, clip.id, off, now))}
          />
        ) : null}
      </View>
      <Slider
        label={`${e5.keyframe.zoom}: ${Math.round(cur.scale * 100)}%`}
        step={0.01}
        value={zoomV}
        onChange={(v) => set({ scale: ZOOM_MIN + v * (ZOOM_MAX - ZOOM_MIN) }, 'z')}
      />
      <T v="caption">
        {e5.keyframe.zoom}: {Math.round(cur.scale * 100)}%
      </T>
      <Slider
        label={`${e5.keyframe.x}: ${Math.round(cur.x * 100)}`}
        step={0.01}
        value={(Math.max(-1, Math.min(1, cur.x)) + 1) / 2}
        onChange={(v) => set({ x: v * 2 - 1 }, 'x')}
      />
      <T v="caption">
        {e5.keyframe.x}: {Math.round(cur.x * 100)}
      </T>
      <Slider
        label={`${e5.keyframe.y}: ${Math.round(cur.y * 100)}`}
        step={0.01}
        value={(Math.max(-1, Math.min(1, cur.y)) + 1) / 2}
        onChange={(v) => set({ y: v * 2 - 1 }, 'y')}
      />
      <T v="caption">
        {e5.keyframe.y}: {Math.round(cur.y * 100)}
      </T>
      <Slider
        label={`${e5.keyframe.rotate}: ${Math.round(cur.rotation)}°`}
        step={1 / 72}
        value={(cur.rotation + 180) / 360}
        onChange={(v) => set({ rotation: v * 360 - 180 }, 'r')}
      />
      <T v="caption">
        {e5.keyframe.rotate}: {Math.round(cur.rotation)}°
      </T>
    </View>
  );
}
