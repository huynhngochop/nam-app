/**
 * Khung xem trước của màn chỉnh sửa.
 * - Có bộ máy video (Android bản build thật): khung native `VideoPreview`, nạp lại dự án 150 ms sau lần sửa cuối,
 *   tua theo timeline, vị trí phát đổ ngược vào `usePlayhead`.
 * - Chưa có bộ máy (Expo Go, máy ảo không có module): khung tĩnh hiện ảnh nhỏ của đoạn đang đứng và chữ đang hiện,
 *   nút phát chạy đồng hồ để thử timeline. Không vẽ bộ lọc hay chuyển cảnh.
 */
import React, { useEffect, useRef } from 'react';
import { Text, View } from 'react-native';
import { T, useTheme } from '@nam/ui';
import { VideoPreview, engineAvailable, preview } from '../engine';
import type { Project } from '../editor/model';
import { clipAt, projectMs, textsAt } from '../editor/ops';
import { usePlayhead } from '../editor/playhead';
import { ASPECT_RATIO, MediaThumb } from './components';
import { t } from '../i18n';

/** Điều khiển phát cho cả hai chế độ. Gọi một lần trong màn chỉnh sửa. */
export function usePlayback(project: Project | null) {
  const latest = useRef(project);
  latest.current = project;
  const total = project ? projectMs(project) : 0;

  // Bộ máy thật: nạp lại khi dự án đổi (debounce), nghe vị trí phát, giải phóng khi rời màn.
  useEffect(() => {
    if (!engineAvailable || !project || !project.main.length) return;
    const h = setTimeout(() => {
      preview.load(project, usePlayhead.getState().timeMs).catch(() => {});
    }, 150);
    return () => clearTimeout(h);
  }, [project]);

  useEffect(() => {
    if (!engineAvailable) return;
    const sub = preview.onStatus((s) => {
      const ph = usePlayhead.getState();
      if (s.isPlaying) ph.seek(s.positionMs, 'player');
      if (ph.playing !== s.isPlaying) ph.setPlaying(s.isPlaying);
    });
    // Người dùng kéo timeline → tua trình phát (tối đa ~20 lần/giây).
    let last = 0;
    const unsub = usePlayhead.subscribe((s, prev) => {
      if (s.source !== 'user' || s.timeMs === prev.timeMs) return;
      const now = Date.now();
      if (now - last < 50) return;
      last = now;
      preview.seek(s.timeMs).catch(() => {});
    });
    return () => {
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

/** Khung tĩnh khi chưa có bộ máy: đoạn đang đứng + chữ đang hiện. */
function FallbackFrame({ project, width, height }: { project: Project; width: number; height: number }) {
  const time = usePlayhead((s) => s.timeMs);
  const hit = clipAt(project, time);
  const shown = textsAt(project, time);
  return (
    <View style={{ width, height, backgroundColor: '#000', overflow: 'hidden' }}>
      {hit ? (
        <MediaThumb uri={hit.clip.uri} kind={hit.clip.type} width={width} height={height} rounded={false} />
      ) : null}
      {shown.map((x) => {
        const s = x.style ?? {};
        const pos = x.position ?? { x: 0.5, y: 0.5 };
        const fontSize = Math.max(8, (s.size ?? 0.06) * height);
        return (
          <View
            key={x.id}
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: pos.y * height - fontSize * 0.7,
              alignItems: 'center',
              transform: [{ translateX: (pos.x - 0.5) * width }],
            }}
          >
            <Text
              style={{
                maxWidth: width * (s.maxWidth ?? 0.9),
                color: s.color ?? '#FFFFFF',
                fontSize,
                fontWeight: s.bold ? '700' : '400',
                fontStyle: s.italic ? 'italic' : 'normal',
                textAlign: s.align ?? 'center',
                backgroundColor: s.box?.color,
                paddingHorizontal: s.box ? fontSize * 0.3 : 0,
                textShadowColor: 'rgba(0,0,0,0.6)',
                textShadowRadius: 3,
              }}
            >
              {x.text}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** Khung xem trước đúng tỉ lệ, vừa với ô `maxWidth` × `maxHeight`. */
export function Preview({ project, maxWidth, maxHeight }: { project: Project; maxWidth: number; maxHeight: number }) {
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
          <VideoPreview style={{ width: w, height: h }} />
        ) : (
          <FallbackFrame project={project} width={w} height={h} />
        )}
      </View>
      {!engineAvailable ? (
        <T v="micro" muted center style={{ marginTop: 4, color: c.inkMuted }}>
          {t.editor.previewSoon}
        </T>
      ) : null}
    </View>
  );
}
