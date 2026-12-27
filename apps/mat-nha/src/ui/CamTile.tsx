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
      style={[styles.tile, compact && styles.tileCompact, hot && styles.hot]}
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
      {!compact ? (
        <View style={styles.status} pointerEvents="none">
          <View style={[styles.dot, { backgroundColor: playing ? '#ff5d5d' : err ? '#8c96a4' : '#9aa4b2' }]} />
          <T v="micro" color="#ffffff" weight="bold">
            {playing ? 'TRỰC TIẾP' : err ? 'MẤT KẾT NỐI' : 'ẢNH CHỤP'}
          </T>
        </View>
      ) : null}
      <View style={[styles.bar, compact && styles.barCompact]} pointerEvents="none">
        {compact ? <View style={[styles.dot, { backgroundColor: playing ? '#ff5d5d' : '#8c96a4' }]} /> : null}
        <T v="caption" color="#fff" weight="bold" numberOfLines={1} style={styles.name}>
          {cam.name}
        </T>
        {!compact ? (
          <T v="micro" color="#c4cbd5" numberOfLines={1}>
            {brand}
          </T>
        ) : null}
      </View>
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
    aspectRatio: 16 / 10,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#161b23',
    borderWidth: 1,
    borderColor: '#1e2530',
  },
  tileCompact: { borderRadius: 10, aspectRatio: 16 / 9 },
  hot: { borderWidth: 2, borderColor: '#ffb547' },
  status: {
    position: 'absolute',
    left: 8,
    top: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: 'rgba(7,9,13,0.62)',
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(7,9,13,0.6)',
  },
  barCompact: { paddingHorizontal: 6, paddingTop: 3, paddingBottom: 3, gap: 4 },
  name: { flex: 1, textShadowColor: 'rgba(0,0,0,0.9)', textShadowRadius: 3 },
  center: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: 'rgba(7,9,13,0.55)',
  },
});
