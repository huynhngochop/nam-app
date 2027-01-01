/**
 * Khung xem trước của màn chỉnh sửa.
 * - Có bộ máy video (Android bản build thật): khung native `VideoPreview`, nạp lại dự án 150 ms sau lần sửa cuối,
 *   tua theo timeline, vị trí phát đổ ngược vào `usePlayhead`.
 * - Chưa có bộ máy (Expo Go, máy ảo không có module): khung tĩnh hiện ảnh nhỏ của đoạn đang đứng, chữ và nhãn dán đang
 *   hiện; nút phát chạy đồng hồ để thử timeline. Không vẽ bộ lọc, hiệu ứng hay chuyển cảnh.
 * - Cả hai chế độ: lớp `OverlayLayer` phía trên để chạm chọn, kéo, phóng, xoay chữ và nhãn dán.
 */
import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { T, useTheme } from '@nam/ui';
import { VideoPreview, engineAvailable, preview } from '../engine';
import { metaOf, type Project } from '../editor/model';
import type { Selection } from '../editor/history';
import { clipAt, projectMs } from '../editor/ops';
import { usePlayhead } from '../editor/playhead';
import { ASPECT_RATIO, MediaThumb } from './components';
import { OverlayLayer } from './editor/OverlayLayer';
import { clipOffsetAt, setTransformAt } from '../editor/ops-round5';
import { clipTransformAt } from '../engine/timeline';
import type { Apply } from './editor/sheets';
import { t } from '../i18n';
import { create } from 'zustand';

/** Lỗi xem trước gần nhất (null = đang ổn). Hiện trên khung xem trước thay vì để màn đen im lặng. */
export const usePreviewError = create<{ message: string | null; set: (m: string | null) => void }>((set) => ({
  message: null,
  set: (message) => set({ message }),
}));

function PreviewErrorBanner() {
  const msg = usePreviewError((s) => s.message);
  if (!msg) return null;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 8,
        right: 8,
        bottom: 8,
        padding: 8,
        borderRadius: 6,
        backgroundColor: '#000c',
      }}
    >
      <T v="micro" style={{ color: '#ffb4a8' }}>
        {t.editor.previewError}
      </T>
    </View>
  );
}

/** Điều khiển phát cho cả hai chế độ. Gọi một lần trong màn chỉnh sửa. */
export function usePlayback(project: Project | null) {
  const latest = useRef(project);
  latest.current = project;
  const total = project ? projectMs(project) : 0;

  // Bộ máy thật: nạp lại khi dự án đổi (debounce), nghe vị trí phát, giải phóng khi rời màn.
  useEffect(() => {
    if (!engineAvailable || !project || !project.main.length) return;
    const h = setTimeout(() => {
      preview
        .load(project, usePlayhead.getState().timeMs)
        .then(() => usePreviewError.getState().set(null))
        .catch((e: unknown) => {
          console.warn('[VideoEngine] previewLoad', e);
          usePreviewError.getState().set(e instanceof Error ? e.message : String(e));
        });
    }, 150);
    return () => clearTimeout(h);
  }, [project]);

  useEffect(() => {
    if (!engineAvailable) return;
    const err = preview.onError((e) => {
      console.warn('[VideoEngine] preview', e.code, e.message);
      usePreviewError.getState().set(e.message || e.code);
      usePlayhead.getState().setPlaying(false);
    });
    const sub = preview.onStatus((s) => {
      const ph = usePlayhead.getState();
      if (s.isPlaying) ph.seek(s.positionMs, 'player');
      if (ph.playing !== s.isPlaying) ph.setPlaying(s.isPlaying);
    });
    // Người dùng kéo timeline → tua trình phát (tối đa ~20 lần/giây). Nhảy tới một mốc thì tua ngay.
    let last = 0;
    const unsub = usePlayhead.subscribe((s, prev) => {
      if (s.source === 'player' || s.timeMs === prev.timeMs) return;
      const now = Date.now();
      if (s.source === 'user' && now - last < 50) return;
      last = now;
      preview.seek(s.timeMs).catch(() => {});
    });
    return () => {
      err.remove();
      sub.remove();
      unsub();
      preview.release().catch(() => {});
    };
  }, []);

  // Không có bộ máy: chạy đồng hồ để thử timeline.
  const playing = usePlayhead((s) => s.playing);
  useEffect(() => {
    if (engineAvailable || !playing) return;
    let raf = 0;
    let prevT = Date.now();
    const tick = () => {
      const now = Date.now();
      const ph = usePlayhead.getState();
      const next = ph.timeMs + (now - prevT);
      prevT = now;
      if (next >= total) {
        ph.seek(total, 'player');
        ph.setPlaying(false);
        return;
      }
      ph.seek(next, 'player');
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, total]);

  return {
    toggle: () => {
      const ph = usePlayhead.getState();
      if (!latest.current?.main.length) return;
      if (ph.playing) {
        ph.setPlaying(false);
        if (engineAvailable) preview.pause().catch(() => {});
        return;
      }
      if (ph.timeMs >= total - 50) ph.seek(0, 'user');
      ph.setPlaying(true);
      if (engineAvailable) {
        preview
          .seek(usePlayhead.getState().timeMs)
          .then(() => preview.play())
          .catch(() => ph.setPlaying(false));
      }
    },
    pause: () => {
      usePlayhead.getState().setPlaying(false);
      if (engineAvailable) preview.pause().catch(() => {});
    },
  };
}

/** Khung tĩnh khi chưa có bộ máy: ảnh nhỏ của đoạn đang đứng (chỉ vẽ lại khi đổi đoạn). */
function FallbackFrame({ project, width, height }: { project: Project; width: number; height: number }) {
  const clipId = usePlayhead((s) => clipAt(project, s.timeMs)?.clip.id ?? null);
  const clip = clipId ? project.main.find((c) => c.id === clipId) : undefined;
  return (
    <View style={{ width, height, backgroundColor: '#000', overflow: 'hidden' }}>
      {clip ? (
        <View
          style={{
            width,
            height,
            transform: [
              { rotate: `${clip.transform?.rotation ?? 0}deg` },
              { scaleX: clip.flipH ? -1 : 1 },
              { scaleY: clip.flipV ? -1 : 1 },
              { scale: clip.transform?.scale ?? 1 },
            ],
          }}
        >
          <MediaThumb uri={clip.uri} kind={clip.type} width={width} height={height} rounded={false} />
        </View>
      ) : null}
    </View>
  );
}

/** Khung xem trước đúng tỉ lệ, vừa với ô `maxWidth` × `maxHeight`. */
export function Preview({
  project,
  maxWidth,
  maxHeight,
  selected,
  onSelect,
  apply,
}: {
  project: Project;
  maxWidth: number;
  maxHeight: number;
  selected: Selection;
  onSelect: (s: Selection) => void;
  apply: Apply;
}) {
  const { c } = useTheme();
  const r = ASPECT_RATIO[project.canvas.aspect];
  let w = maxWidth;
  let h = w / r;
  if (h > maxHeight) {
    h = maxHeight;
    w = h * r;
  }
  w = Math.floor(w);
  h = Math.floor(h);
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', height: maxHeight }}>
      <View style={{ width: w, height: h, borderRadius: 4, overflow: 'hidden', backgroundColor: '#000' }}>
        {engineAvailable ? (
          <>
            <VideoPreview style={{ width: w, height: h }} />
            <PreviewErrorBanner />
          </>
        ) : (
          <FallbackFrame project={project} width={w} height={h} />
        )}
        <OverlayLayer
          overlays={project.overlays}
          width={w}
          height={h}
          selected={selected}
          drawContent={!engineAvailable}
          aspects={metaOf(project).aspects}
          onSelect={onSelect}
          apply={apply}
          onClipTransform={(g) => {
            if (selected?.kind !== 'clip') return;
            const id = selected.id;
            apply((p, now) => {
              const clip = p.main.find((x) => x.id === id);
              const off = clipOffsetAt(p, id, usePlayhead.getState().timeMs);
              if (!clip || off === null) return p;
              const cur = clipTransformAt(clip, off);
              return setTransformAt(
                p,
                id,
                off,
                {
                  x: cur.x + g.dx,
                  y: cur.y + g.dy,
                  scale: cur.scale * g.scale,
                  rotation: cur.rotation + g.rot,
                },
                now,
              );
            });
          }}
        />
      </View>
      {!engineAvailable ? (
        <T v="micro" muted center style={{ marginTop: 4, color: c.inkMuted }}>
          {t.editor.previewSoon}
        </T>
      ) : null}
    </View>
  );
}
