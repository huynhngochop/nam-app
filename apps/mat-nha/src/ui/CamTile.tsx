import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Icon, T } from '@nam/ui';
import { brandOf } from '../brands';
import { forgetStreamUrl, streamUrl } from '../connectors';
import { useEvents } from '../events';
import { backoffMs } from '../grid';
import { CamView, type CamStateEvent } from '../native/CamView';
import type { Camera, CamError, CamStatus, StreamQuality } from '../types';

const ERR_TEXT: Record<CamError, string> = {
  AUTH: 'Sai mật khẩu',
  NOT_FOUND: 'Sai đường dẫn luồng',
  NETWORK: 'Mất kết nối',
  UNSUPPORTED: 'Định dạng chưa hỗ trợ',
  DECODER: 'Máy không giải mã được',
  BEHIND_LIVE: 'Đang nối lại',
  UNKNOWN: 'Không xem được',
};

/** Lỗi không nên tự thử lại (thử mãi cũng vậy): chờ người dùng sửa. */
const FATAL: CamError[] = ['AUTH', 'NOT_FOUND', 'UNSUPPORTED'];

type Props = {
  cam: Camera;
  /** Được phép mở luồng video (trong giới hạn bộ giải mã, app đang hiện). */
  live: boolean;
  quality: StreamQuality;
  hot?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  compact?: boolean;
};

/**
 * Một ô trong lưới. Không được phát (vượt giới hạn, app chạy nền): hiện ảnh chụp gần nhất.
 * Tự kết nối lại theo backoff 1, 2, 4… tối đa 30 giây; lỗi mật khẩu/đường dẫn thì dừng và nói rõ.
 */
export const CamTile = memo(function CamTile({ cam, live, quality, hot, onPress, onLongPress, compact }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<CamStatus>('idle');
  const [err, setErr] = useState<CamError | null>(null);
  const [retry, setRetry] = useState(0);
  const attempt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const snap = useEvents((s) => s.snaps[cam.id]?.uri);

  useEffect(() => {
    let on = true;
    if (!live) return;
    streamUrl(cam, quality)
      .then((u) => on && setUrl(u))
      .catch(() => {
        if (!on) return;
        setStatus('error');
        setErr('NETWORK');
      });
    return () => {
      on = false;
    };
  }, [cam, quality, live, retry]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const onState = useCallback(
    (e: CamStateEvent) => {
      setStatus(e.state);
      if (e.state === 'playing') {
        attempt.current = 0;
        setErr(null);
        return;
      }
      if (e.state !== 'error') return;
      const code = (e.code || 'UNKNOWN') as CamError;
      setErr(code);
      if (FATAL.includes(code)) return;
      if (timer.current) clearTimeout(timer.current);
      const wait = backoffMs(attempt.current++);
      timer.current = setTimeout(() => {
        // URL cloud có hạn dùng: xin lại
        if (cam.cloud) forgetStreamUrl(cam.id);
        setRetry((r) => r + 1);
      }, wait);
    },
    [cam],
  );

  const playing = live && status === 'playing';
  const brand = brandOf(cam.brand).name;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={`${cam.name}, ${brand}${err ? `, ${ERR_TEXT[err]}` : ''}`}
      style={[styles.tile, hot && styles.hot]}
    >
      {!playing && snap ? <Image source={{ uri: snap }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
      <CamView
        style={[StyleSheet.absoluteFill, !playing && { opacity: 0 }]}
        url={url}
        active={live && !!url}
        muted
        tcp={cam.tcp}
        fit="cover"
        retryKey={retry}
        onCamState={onState}
      />
      <View style={styles.top} pointerEvents="none">
        <View style={[styles.dot, { backgroundColor: playing ? '#ef4444' : err ? '#6b7280' : '#9aa3ae' }]} />
        <T v="caption" color="#fff" numberOfLines={1} style={styles.shadow}>
          {cam.name}
        </T>
      </View>
      {!compact ? (
        <View style={styles.brand} pointerEvents="none">
          <T v="micro" color="#e1e5ea">
            {brand}
          </T>
        </View>
      ) : null}
      {err && !playing ? (
        <View style={styles.center} pointerEvents="none">
          <Icon name={err === 'AUTH' ? 'lock' : 'wifi-off'} color="#d6dae0" size={compact ? 16 : 20} />
          {!compact ? (
            <T v="caption" color="#d6dae0">
              {ERR_TEXT[err]}
            </T>
          ) : null}
        </View>
      ) : live && !playing && !snap ? (
        <View style={styles.center} pointerEvents="none">
          <T v="caption" color="#9aa3ae">
            Đang kết nối…
          </T>
        </View>
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    aspectRatio: 16 / 9,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#1f2630',
    borderWidth: 1,
    borderColor: '#232a34',
  },
  hot: { borderWidth: 2, borderColor: '#f59e0b' },
  top: { position: 'absolute', left: 6, top: 4, right: 6, flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  shadow: { textShadowColor: 'rgba(0,0,0,0.9)', textShadowRadius: 3, flexShrink: 1 },
  brand: {
    position: 'absolute',
    left: 6,
    bottom: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  center: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: 'rgba(14,17,22,0.55)',
  },
});
