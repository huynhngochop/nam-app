import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import * as Sharing from 'expo-sharing';
import { Button, Chip, Chips, EmptyState, Icon, IconButton, Row, Screen, T, Toggle, useTheme, useToast } from '@nam/ui';
import { brandOf } from '../../src/brands';
import {
  forgetStreamUrl,
  goPreset,
  keepSnapshot,
  listPresets,
  ptzEnd,
  ptzStart,
  savePreset,
  streamUrl,
} from '../../src/connectors';
import { useEvents } from '../../src/events';
import { backoffMs } from '../../src/grid';
import { goBack, useAppActive, useCellular } from '../../src/hooks';
import { camkit, camkitAvailable } from '../../src/native/camkit';
import { CamView, type CamStateEvent, type CamViewHandle } from '../../src/native/CamView';
import { useMN, useSiteCameras } from '../../src/store';
import type { CamError, CamStatus } from '../../src/types';
import { PtzPad } from '../../src/ui/PtzPad';
import type { Preset } from '../../src/onvif/client';

const ERR: Record<CamError, string> = {
  AUTH: 'Sai tài khoản hoặc mật khẩu camera. Sửa trong Cài đặt camera.',
  NOT_FOUND: 'Camera không có luồng ở đường dẫn này. Kiểm tra lại đường dẫn RTSP.',
  NETWORK: 'Không kết nối được camera. Camera có thể đang tắt, hoặc bạn không ở cùng mạng Wi‑Fi.',
  UNSUPPORTED: 'Luồng dùng định dạng máy chưa phát được (thường là H.265). Thử luồng phụ hoặc đổi camera sang H.264.',
  DECODER: 'Máy không giải mã được luồng này. Thử luồng phụ.',
  BEHIND_LIVE: 'Đang nối lại…',
  UNKNOWN: 'Không xem được camera này.',
};

export default function CameraScreen() {
  useKeepAwake();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const toast = useToast();
  const cam = useMN((s) => s.cameras.find((x) => x.id === id));
  const pipOnLeave = useMN((s) => s.pipOnLeave);
  const siteCams = useSiteCameras();
  const active = useAppActive();
  const cellular = useCellular();
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const pip = width < 300 && height < 300;
  const view = useRef<CamViewHandle>(null);

  const [hd, setHd] = useState(!cellular);
  const [muted, setMuted] = useState(true);
  const [url, setUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<CamStatus>('idle');
  const [err, setErr] = useState<CamError | null>(null);
  const [retry, setRetry] = useState(0);
  const [size, setSize] = useState({ width: 16, height: 9 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [recId, setRecId] = useState<string | null>(null);
  const [talk, setTalk] = useState<'off' | 'connecting' | 'talking'>('off');
  const [recStart, setRecStart] = useState(0);
  const [presets, setPresets] = useState<Preset[]>([]);
  const attempt = useRef(0);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!recId) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [recId]);

  // Ghi hình tự dừng (hết 30 phút, mất luồng, lỗi): báo đúng kết quả, không để nút "Dừng" treo.
  // Rời màn hình hoặc chuyển camera khi đang ghi: dừng và lưu, không để máy ghi chạy ngầm.
  const recRef = useRef<string | null>(null);
  recRef.current = recId;
  useEffect(() => {
    const sub = camkit.onRecordEnd((r) => {
      if (r.id !== recRef.current || r.reason === 'user') return;
      setRecId(null);
      if (r.uri) toast(`Đã lưu video ${Math.round(r.durationMs / 1000)} giây`);
      else toast('Ghi hình bị dừng do mất kết nối camera', { tone: 'error' });
    });
    return () => {
      sub.remove();
      const rid = recRef.current;
      if (rid) {
        void camkit
          .recordStop(rid)
          .then((r) => r.uri && toast(`Đã lưu video ${Math.round(r.durationMs / 1000)} giây`))
          .catch(() => undefined);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (!cam) return;
    let on = true;
    setUrl(null);
    streamUrl(cam, hd ? 'main' : 'sub')
      .then((u) => on && setUrl(u))
      .catch((e) => {
        if (!on) return;
        setStatus('error');
        setErr('NETWORK');
        toast((e as Error).message, { tone: 'error' });
      });
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cam?.id, hd, retry]);

  useEffect(() => {
    if (cam?.caps.presets)
      listPresets(cam)
        .then(setPresets)
        .catch(() => setPresets([]));
  }, [cam]);

  // Rời app khi đang xem: vào cửa sổ nổi (nếu bật).
  useEffect(() => {
    if (!active && pipOnLeave && status === 'playing' && camkitAvailable) {
      void camkit.enterPip(size.width, size.height);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  useEffect(() => () => void camkit.setOrientation('auto'), []);

  // Hỏi camera một lần xem có kênh nói ONVIF (loa) không; lưu kết quả vào caps.talk.
  useEffect(() => {
    if (!cam || cam.talkChecked || !camkitAvailable || (cam.connector !== 'onvif' && cam.connector !== 'rtsp')) return;
    let on = true;
    streamUrl(cam, 'main')
      .then((u) => (u ? camkit.talkProbe(u) : null))
      .then((codec) => {
        if (!on) return;
        useMN.getState().updateCamera(cam.id, { talkChecked: true, caps: { ...cam.caps, talk: !!codec } });
      })
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, [cam]);

  // Trạng thái đàm thoại; rời màn thì dừng.
  useEffect(() => {
    const sub = camkit.onTalkState((t) => {
      if (t.state === 'talking') setTalk('talking');
      else if (t.state === 'connecting') setTalk('connecting');
      else {
        setTalk('off');
        if (t.state === 'error' && t.message) toast(t.message, { tone: 'error' });
      }
    });
    return () => {
      sub.remove();
      void camkit.talkStop();
    };
  }, [toast]);

  const onState = useCallback(
    (e: CamStateEvent) => {
      setStatus(e.state);
      if (e.state === 'playing') {
        attempt.current = 0;
        setErr(null);
      } else if (e.state === 'error') {
        const code = (e.code || 'UNKNOWN') as CamError;
        setErr(code);
        if (code === 'AUTH' || code === 'NOT_FOUND' || code === 'UNSUPPORTED') return;
        setTimeout(() => {
          if (cam?.cloud) forgetStreamUrl(cam.id);
          setRetry((r) => r + 1);
        }, backoffMs(attempt.current++));
      }
    },
    [cam],
  );

  // Chụm hai ngón để phóng to, kéo để di chuyển khi đã phóng.
  const pinch = useRef({ d0: 0, z0: 1, x0: 0, y0: 0, p0: { x: 0, y: 0 } });
  const zoomRef = useRef(1);
  zoomRef.current = zoom;
  const panRef = useRef(pan);
  panRef.current = pan;
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (e, g) =>
          e.nativeEvent.touches.length === 2 || (zoomRef.current > 1 && (Math.abs(g.dx) > 4 || Math.abs(g.dy) > 4)),
        onPanResponderGrant: (e) => {
          const t = e.nativeEvent.touches;
          pinch.current = {
            d0: t.length === 2 ? Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY) : 0,
            z0: zoomRef.current,
            x0: 0,
            y0: 0,
            p0: panRef.current,
          };
        },
        onPanResponderMove: (e, g) => {
          const t = e.nativeEvent.touches;
          if (t.length === 2) {
            const d = Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
            if (!pinch.current.d0) pinch.current.d0 = d;
            setZoom(Math.max(1, Math.min(8, (pinch.current.z0 * d) / pinch.current.d0)));
          } else if (zoomRef.current > 1) {
            const k = 1 / (200 * zoomRef.current);
            setPan({
              x: Math.max(-1, Math.min(1, pinch.current.p0.x + g.dx * k * 2)),
              y: Math.max(-1, Math.min(1, pinch.current.p0.y + g.dy * k * 2)),
            });
          }
        },
      }),
    [],
  );

  if (!cam) {
    return (
      <Screen>
        <EmptyState
          icon="video-off"
          title="Không tìm thấy camera"
          body="Camera này đã bị xoá hoặc thuộc địa điểm khác."
          action="Về lưới camera"
          onAction={() => goBack()}
        />
      </Screen>
    );
  }

  const idx = siteCams.findIndex((x) => x.id === cam.id);
  const go = (d: number) => {
    const next = siteCams[(idx + d + siteCams.length) % siteCams.length];
    if (next && next.id !== cam.id) router.replace(`/camera/${next.id}`);
  };

  const snapshot = async () => {
    try {
      const shot = await view.current!.snapshot(0, 90);
      const uri = keepSnapshot(shot.uri, cam.id);
      useEvents.getState().setSnap(cam.id, uri);
      toast('Đã chụp ảnh', {
        action: { label: 'Chia sẻ', onPress: () => void Sharing.shareAsync(uri).catch(() => undefined) },
      });
    } catch (e) {
      toast((e as Error).message || 'Chưa chụp được', { tone: 'error' });
    }
  };

  const toggleRecord = async () => {
    try {
      if (recId) {
        const r = await camkit.recordStop(recId);
        setRecId(null);
        if (r.uri) {
          toast(`Đã lưu video ${Math.round(r.durationMs / 1000)} giây${r.hasAudio ? '' : ' (không có tiếng)'}`, {
            action: { label: 'Chia sẻ', onPress: () => void Sharing.shareAsync(r.uri!).catch(() => undefined) },
          });
        } else toast('Chưa ghi được hình nào', { tone: 'error' });
        return;
      }
      const u = await streamUrl(cam, 'main');
      if (!u) return;
      const rid = `${cam.id}-${Date.now()}`;
      await camkit.recordStart(rid, u, !!cam.tcp, 30 * 60);
      setRecId(rid);
      setRecStart(Date.now());
    } catch (e) {
      toast((e as Error).message || 'Không ghi được', { tone: 'error' });
    }
  };

  const fullscreen = () => void camkit.setOrientation(landscape ? 'portrait' : 'landscape');
  const framed = !(landscape || pip);
  const videoH = framed ? Math.round(((width - 24) * 9) / 16) : height;
  const playing = status === 'playing';

  const video = (
    <View
      style={[
        { width: '100%', height: videoH, backgroundColor: '#000' },
        framed && { width: width - 24, marginHorizontal: 12, borderRadius: 22, overflow: 'hidden' },
      ]}
      {...responder.panHandlers}
    >
      <CamView
        ref={view}
        style={StyleSheet.absoluteFill}
        url={url}
        active={!!url && (active || pip)}
        muted={muted || talk !== 'off'}
        tcp={cam.tcp}
        texture
        fit="contain"
        zoom={zoom}
        panX={pan.x}
        panY={pan.y}
        retryKey={retry}
        onCamState={onState}
        onCamSize={setSize}
      />
      {!pip ? (
        <>
          <View style={styles.badges} pointerEvents="none">
            <View style={styles.badge}>
              <View style={[styles.dot, { backgroundColor: playing ? '#ff5d5d' : '#8c96a4' }]} />
              <T v="micro" color="#fff" weight="bold">
                {playing ? 'TRỰC TIẾP' : status === 'error' ? 'LỖI' : 'ĐANG KẾT NỐI'}
              </T>
            </View>
            {recId ? (
              <View style={[styles.badge, { backgroundColor: 'rgba(185,28,28,0.85)' }]}>
                <T v="micro" color="#fff">
                  Đang ghi
                </T>
              </View>
            ) : null}
            {zoom > 1 ? (
              <View style={styles.badge}>
                <T v="micro" color="#fff">
                  {zoom.toFixed(1)}×
                </T>
              </View>
            ) : null}
          </View>
          <View style={styles.corner}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={hd ? 'Đang xem HD, chạm để xem nét thường' : 'Chạm để xem HD'}
              onPress={() => setHd(!hd)}
              style={styles.small}
            >
              <T v="caption" color="#fff" weight="semibold">
                {hd ? 'HD' : 'SD'}
              </T>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Toàn màn hình"
              onPress={fullscreen}
              style={styles.small}
            >
              <Icon name={landscape ? 'minimize' : 'maximize'} color="#fff" size={18} />
            </Pressable>
          </View>
          {err && !playing ? (
            <View style={styles.err}>
              <Icon name={err === 'AUTH' ? 'lock' : 'alert-circle'} color="#fbbf5a" size={24} />
              <T v="caption" color="#e8eaed" center>
                {ERR[err]}
              </T>
              <Row>
                <Button title="Thử lại" size="sm" variant="secondary" onPress={() => setRetry((r) => r + 1)} />
                {err === 'AUTH' || err === 'NOT_FOUND' ? (
                  <Button title="Sửa camera" size="sm" onPress={() => router.push(`/edit/${cam.id}`)} />
                ) : null}
              </Row>
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );

  if (pip || landscape) {
    return <View style={{ flex: 1, backgroundColor: '#000', justifyContent: 'center' }}>{video}</View>;
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen scroll padded={false} edges={['top']}>
        <Row between style={{ paddingHorizontal: 8, paddingBottom: 4 }}>
          <IconButton icon="chevron-left" label="Quay lại" onPress={() => goBack()} />
          <View style={{ flex: 1 }}>
            <T v="headline" numberOfLines={1} style={{ fontSize: 18 }}>
              {cam.name}
            </T>
            <T v="caption" muted numberOfLines={1}>
              {brandOf(cam.brand).name} ·{' '}
              {cam.connector === 'onvif' || cam.connector === 'rtsp' ? 'Wi‑Fi nhà' : 'cloud của hãng'}
            </T>
          </View>
          <IconButton icon="more-vertical" label="Cài đặt camera" onPress={() => router.push(`/edit/${cam.id}`)} />
        </Row>
        {video}
        <View style={{ paddingHorizontal: 16, gap: 16 }}>
          {siteCams.length > 1 ? (
            <Row between>
              <Button title="Camera trước" icon="chevron-left" variant="text" size="sm" onPress={() => go(-1)} />
              <Button title="Camera sau" icon="chevron-right" variant="text" size="sm" onPress={() => go(1)} />
            </Row>
          ) : null}
          <Row wrap style={{ justifyContent: 'space-around', rowGap: 12 }}>
            <Action icon="camera" label="Chụp ảnh" onPress={snapshot} disabled={!playing} />
            <Action
              icon={recId ? 'square' : 'circle'}
              label={recId ? `Dừng ${Math.max(0, Math.round((Date.now() - recStart) / 1000))}s` : 'Ghi hình'}
              onPress={toggleRecord}
              danger={!!recId}
              disabled={!camkitAvailable}
            />
            <Action
              icon={muted ? 'volume-x' : 'volume-2'}
              label={muted ? 'Bật tiếng' : 'Tắt tiếng'}
              onPress={() => setMuted(!muted)}
              disabled={!cam.caps.audio}
            />
            {cam.caps.talk ? (
              <Action
                icon={talk === 'off' ? 'mic' : 'mic-off'}
                label={talk === 'talking' ? 'Đang nói' : talk === 'connecting' ? 'Đang nối…' : 'Đàm thoại'}
                danger={talk !== 'off'}
                primary={talk === 'off'}
                onPress={async () => {
                  if (talk !== 'off') {
                    await camkit.talkStop();
                    setTalk('off');
                    return;
                  }
                  if (!(await camkit.requestMic())) {
                    toast('Cần quyền micro để nói qua loa camera', { tone: 'error' });
                    return;
                  }
                  const u = await streamUrl(cam, 'main');
                  if (!u) return;
                  setTalk('connecting');
                  await camkit.talkStart(u).catch((e) => {
                    setTalk('off');
                    toast((e as Error).message, { tone: 'error' });
                  });
                }}
              />
            ) : null}
            <Action
              icon="copy"
              label="Xem nổi"
              onPress={() => void camkit.enterPip(size.width, size.height)}
              disabled={!camkitAvailable || !playing}
            />
          </Row>
          {cam.caps.ptz ? (
            <View
              style={{
                flexDirection: 'row',
                gap: 16,
                alignItems: 'center',
                padding: 14,
                borderRadius: 22,
                borderWidth: 1,
                borderColor: c.line,
                backgroundColor: c.surface,
              }}
            >
              <PtzPad
                onStart={(d) => void ptzStart(cam, d).catch((e) => toast((e as Error).message, { tone: 'error' }))}
                onStop={() => void ptzEnd(cam).catch(() => undefined)}
              />
              <View style={{ flex: 1, gap: 10 }}>
                <Row>
                  <Button
                    title="−"
                    variant="secondary"
                    size="sm"
                    onPress={() => void ptzStart(cam, 'zoomOut').then(() => setTimeout(() => void ptzEnd(cam), 400))}
                  />
                  <Button
                    title="+"
                    variant="secondary"
                    size="sm"
                    onPress={() => void ptzStart(cam, 'zoomIn').then(() => setTimeout(() => void ptzEnd(cam), 400))}
                  />
                </Row>
                {cam.caps.presets ? (
                  <>
                    <T v="caption" muted>
                      Vị trí đã lưu
                    </T>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <Chips>
                        {presets.slice(0, 12).map((p) => (
                          <Chip key={p.token} label={p.name || p.token} onPress={() => void goPreset(cam, p.token)} />
                        ))}
                        <Chip
                          label="+ Lưu"
                          onPress={() =>
                            void savePreset(cam, `Vị trí ${presets.length + 1}`)
                              .then(() => listPresets(cam).then(setPresets))
                              .then(() => toast('Đã lưu vị trí'))
                              .catch((e) => toast((e as Error).message, { tone: 'error' }))
                          }
                        />
                      </Chips>
                    </ScrollView>
                  </>
                ) : null}
              </View>
            </View>
          ) : null}
          <Row
            between
            style={{ padding: 16, borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface }}
          >
            <View style={{ flex: 1 }}>
              <T v="headline">Xem nổi khi rời app</T>
              <T v="caption" muted>
                Cửa sổ nhỏ trên màn hình khi bạn mở app khác
              </T>
            </View>
            <Toggle
              value={pipOnLeave}
              onChange={(v) => useMN.getState().setPipOnLeave(v)}
              label="Xem nổi khi rời app"
            />
          </Row>
          {cam.caps.playback !== 'none' ? (
            <Button
              title="Xem lại hôm nay"
              icon="rotate-ccw"
              variant="secondary"
              onPress={() => router.push({ pathname: '/(tabs)/playback', params: { cam: cam.id } })}
            />
          ) : null}
          <View style={{ height: 16 }} />
        </View>
      </Screen>
    </View>
  );
}

function Action({
  icon,
  label,
  onPress,
  disabled,
  danger,
  primary,
}: {
  icon: React.ComponentProps<typeof Icon>['name'];
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
  /** Nút chính (xanh đặc), như Đàm thoại. */
  primary?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{ alignItems: 'center', gap: 7, width: 66, opacity: disabled ? 0.4 : 1 }}
    >
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: 18,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: danger ? '#2a1416' : primary ? '#2d6bea' : c.surface2,
        }}
      >
        <Icon name={icon} size={22} color={danger ? '#ff5d5d' : primary ? '#ffffff' : c.ink} />
      </View>
      <T v="caption" center numberOfLines={2}>
        {label}
      </T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badges: { position: 'absolute', left: 10, top: 10, flexDirection: 'row', gap: 6 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 9,
    backgroundColor: 'rgba(7,9,13,0.62)',
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  corner: { position: 'absolute', right: 8, bottom: 8, flexDirection: 'row', gap: 6 },
  small: {
    minWidth: 44,
    height: 36,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(7,9,13,0.62)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  err: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 24,
    backgroundColor: 'rgba(14,17,22,0.8)',
  },
});
