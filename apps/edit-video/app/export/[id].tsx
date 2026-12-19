/**
 * Xuất video: chọn chất lượng, xuất bằng bộ máy native (H.264 phần cứng), tự lưu vào thư viện ảnh, rồi chia sẻ.
 * 720p và 1080p 30 khung hình miễn phí; 2K và 60 khung hình mở bằng quảng cáo có thưởng (src/monetize.ts).
 * Quảng cáo (chủ app đã duyệt): khung vừa giữa màn khi lượt xuất chạy quá 5 giây, nút Dừng ở trên cùng, xa khung quảng
 * cáo; quảng cáo xen kẽ khi bấm Đóng hoặc Chia sẻ sau khi video đã lưu, bỏ qua 2 video đầu, cách nhau ít nhất 3 phút.
 */
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Sharing from 'expo-sharing';
import { AdMediumRect, preloadInterstitial, shouldShowInterstitial, showInterstitial } from '@nam/ads';
import { AppBar, Button, Card, EmptyState, ListItem, ProgressBar, Screen, Segmented, T, useTheme } from '@nam/ui';
import {
  VideoEngineError,
  capabilities,
  engineAvailable,
  exportVideo,
  type ExportJob,
  type ExportResult,
} from '../../src/engine';
import { estimateExportMb, formatMs, projectMs } from '../../src/editor/ops';
import { useProjects, useSettings } from '../../src/store/projects';
import { t } from '../../src/i18n';
import { saveVideoToGallery } from '../../src/ui/gallery';
import { UnlockSheet, perksNow, usePerks } from '../../src/ui/perks';
import {
  AFTER_EXPORT_INTERSTITIAL,
  EXPORT_MREC_AFTER_MS,
  isPremiumExport,
  type ExportQuality,
} from '../../src/monetize';

type Phase =
  | { k: 'idle' }
  | { k: 'running'; percent: number; startedAt: number }
  | { k: 'done'; result: ExportResult; saved: boolean }
  | { k: 'error'; message: string };

const KEEP_AWAKE_TAG = 'ev-export';

/** Lời nhắn tiếng Việt theo mã lỗi của bộ máy. */
function errorText(e: unknown): string {
  const code = e instanceof VideoEngineError ? e.code : 'UNKNOWN';
  switch (code) {
    case 'NO_SPACE':
      return 'Máy hết dung lượng trống. Xoá bớt file rồi thử lại.';
    case 'OUT_OF_MEMORY':
      return 'Máy không đủ bộ nhớ. Thử xuất 720p hoặc đóng bớt app khác.';
    case 'FILE_NOT_FOUND':
      return 'Có file ảnh hoặc video trong dự án đã bị xoá khỏi máy.';
    case 'UNSUPPORTED_FORMAT':
    case 'DECODER_ERROR':
      return 'Máy không đọc được một file trong dự án. Thử thay file đó.';
    case 'ENCODER_ERROR':
      return 'Máy không mã hoá được video. Thử xuất 720p.';
    case 'BUSY':
      return 'Đang xuất một video khác, đợi xong rồi thử lại.';
    case 'UNAVAILABLE':
      return t.exportScreen.engineMissing;
    default:
      return t.exportScreen.failed;
  }
}

export default function ExportScreen() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const project = useProjects((s) => s.byId[String(id)]);
  const defHeight = useSettings((s) => s.exportHeight);
  const [height, setHeight] = useState<ExportQuality>(defHeight);
  const [fps60, setFps60] = useState(false);
  const [phase, setPhase] = useState<Phase>({ k: 'idle' });
  const [lowEnd, setLowEnd] = useState(false);
  const [can2k, setCan2k] = useState(false);
  const [showMrec, setShowMrec] = useState(false);
  const [unlock, setUnlock] = useState<{ what: string; then: () => void } | null>(null);
  const perks = usePerks();
  const job = useRef<ExportJob | null>(null);
  /** Quảng cáo xen kẽ chỉ một lần cho mỗi video đã xuất. */
  const interstitialTried = useRef(false);

  useEffect(() => {
    if (!engineAvailable) return;
    capabilities()
      .then((cap) => {
        if (cap.lowEndDevice) {
          setLowEnd(true);
          setHeight(720);
        } else if (cap.maxExportResolution === '1440p' || cap.maxExportResolution === '2160p') setCan2k(true);
      })
      .catch(() => {});
  }, []);

  // Khung quảng cáo giữa màn: chỉ khi lượt xuất chạy quá 5 giây (video ngắn xuất xong là thôi), mỗi lượt một lần.
  const runningSince = phase.k === 'running' ? phase.startedAt : 0;
  useEffect(() => {
    if (!runningSince) {
      setShowMrec(false);
      return;
    }
    const id = setTimeout(() => setShowMrec(true), EXPORT_MREC_AFTER_MS);
    return () => clearTimeout(id);
  }, [runningSince]);

  // Rời màn khi đang xuất: dừng lượt xuất, tắt giữ màn hình sáng.
  useEffect(
    () => () => {
      job.current?.cancel().catch(() => {});
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    },
    [],
  );

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  /** Sau khi video đã lưu: có thể hiện một quảng cáo xen kẽ (theo luật tần suất) trước khi đóng hoặc chia sẻ. */
  const maybeInterstitial = async () => {
    if (phase.k !== 'done' || !phase.saved || interstitialTried.current) return;
    interstitialTried.current = true;
    const st = useSettings.getState();
    const now = Date.now();
    if (
      !shouldShowInterstitial(
        AFTER_EXPORT_INTERSTITIAL,
        { done: st.exportsDone, lastShownAt: st.lastInterstitialAt },
        now,
      )
    )
      return;
    if (await showInterstitial()) st.markInterstitial(Date.now());
  };

  const close = async () => {
    await maybeInterstitial();
    leave();
  };

  if (!project) {
    return (
      <Screen>
        <AppBar title={t.exportScreen.title} onBack={close} backIcon="x" />
        <EmptyState
          icon="film"
          title={t.common.notFound}
          body={t.common.notFoundBody}
          action={t.common.goHome}
          onAction={() => router.replace('/home')}
        />
      </Screen>
    );
  }

  const total = projectMs(project);
  const running = phase.k === 'running';

  const save = (result: ExportResult): Promise<boolean> => saveVideoToGallery(result.uri, project.name ?? '');

  const fps = fps60 ? 60 : Math.min(project.fps ?? 30, 30);

  /** Chọn tuỳ chọn cao cấp: đang có quyền lợi thì chọn luôn, chưa có thì hỏi xem quảng cáo để mở. */
  const choosePremium = (what: string, apply: () => void) => {
    if (perksNow()) apply();
    else setUnlock({ what, then: apply });
  };

  const start = async () => {
    if (!engineAvailable) {
      setPhase({ k: 'error', message: t.exportScreen.engineMissing });
      return;
    }
    if (isPremiumExport(height, fps) && !perksNow()) {
      setUnlock({ what: height > 1080 ? 'xuất 2K' : 'xuất 60 khung hình/giây', then: () => void start() });
      return;
    }
    interstitialTried.current = false;
    setPhase({ k: 'running', percent: 0, startedAt: Date.now() });
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    preloadInterstitial();
    try {
      const resolution = height === 1440 ? '1440p' : height === 1080 ? '1080p' : '720p';
      const j = exportVideo(project, { resolution, fps }, (p) =>
        setPhase((cur) => (cur.k === 'running' ? { ...cur, percent: Math.max(0, p.percent) } : cur)),
      );
      job.current = j;
      const result = await j.done;
      job.current = null;
      const saved = await save(result);
      useSettings.getState().countExport();
      setPhase({ k: 'done', result, saved });
    } catch (e) {
      job.current = null;
      if (e instanceof VideoEngineError && e.code === 'CANCELLED') setPhase({ k: 'idle' });
      else {
        console.warn('[VideoEngine] export', e);
        setPhase({ k: 'error', message: errorText(e) });
      }
    } finally {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    }
  };

  const share = async (uri: string) => {
    await maybeInterstitial();
    try {
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'video/mp4' });
    } catch {
      // Người dùng đóng bảng chia sẻ: không cần báo.
    }
  };

  return (
    <Screen scroll>
      <AppBar title={t.exportScreen.title} onBack={running ? undefined : close} backIcon="x" />
      {project.main.length === 0 ? (
        <EmptyState icon="film" title={t.exportScreen.emptyProject} action={t.common.back} onAction={close} />
      ) : (
        <>
          <Card>
            <View style={{ gap: 12 }}>
              <T v="caption" muted weight="semibold">
                {t.exportScreen.quality}
              </T>
              <Segmented<'720' | '1080' | '1440'>
                options={[
                  { key: '720', label: '720p' },
                  { key: '1080', label: '1080p' },
                  ...(can2k ? [{ key: '1440' as const, label: '2K' }] : []),
                ]}
                value={String(height) as '720' | '1080' | '1440'}
                onChange={(k) => {
                  if (running) return;
                  const h = Number(k) as ExportQuality;
                  if (h > 1080) choosePremium('xuất 2K', () => setHeight(h));
                  else setHeight(h);
                }}
              />
              {lowEnd ? null : (
                <Segmented<'30' | '60'>
                  options={[
                    { key: '30', label: t.exportScreen.fps30 },
                    { key: '60', label: t.exportScreen.fps60 },
                  ]}
                  value={fps60 ? '60' : '30'}
                  onChange={(k) => {
                    if (running) return;
                    if (k === '60') choosePremium('xuất 60 khung hình/giây', () => setFps60(true));
                    else setFps60(false);
                  }}
                />
              )}
              {lowEnd ? (
                <T v="caption" muted>
                  Máy này xuất 720p sẽ nhanh và ổn định hơn.
                </T>
              ) : !perks.active ? (
                <T v="caption" muted>
                  {can2k ? t.exportScreen.premiumHint2k : t.exportScreen.premiumHint60}
                </T>
              ) : null}
            </View>
          </Card>
          <Card>
            <ListItem title={t.exportScreen.duration} right={<T>{formatMs(total)}</T>} />
            <ListItem title={t.exportScreen.size} right={<T>~{estimateExportMb(total, height, fps)} MB</T>} />
            <ListItem title={`${fps} ${t.exportScreen.fpsCodec}`} divider={false} />
          </Card>

          {phase.k === 'running' ? (
            <Card>
              <View style={{ gap: 12 }}>
                {/* Nút Dừng ở trên cùng, xa khung quảng cáo bên dưới để không bấm nhầm. */}
                <Button
                  title={t.exportScreen.cancel}
                  variant="secondary"
                  icon="x"
                  onPress={() => job.current?.cancel().catch(() => {})}
                />
                <T v="headline">
                  {t.exportScreen.exporting} {phase.percent > 0 ? `${Math.round(phase.percent)}%` : ''}
                </T>
                <ProgressBar value={Math.max(0.02, phase.percent / 100)} />
                <T v="caption" muted>
                  {t.exportScreen.keepOpen}
                </T>
              </View>
            </Card>
          ) : null}
          {phase.k === 'running' && showMrec ? (
            <View style={{ paddingVertical: 16 }}>
              <AdMediumRect />
            </View>
          ) : null}

          {phase.k === 'done' ? (
            <Card variant="tint">
              <View style={{ gap: 12 }}>
                <T v="headline">{t.exportScreen.done}</T>
                <T v="caption" muted>
                  {phase.result.width}×{phase.result.height} · {(phase.result.sizeBytes / 1048576).toFixed(1)} MB
                  {phase.saved ? ` · ${t.exportScreen.saved}` : ''}
                </T>
                {!phase.saved ? (
                  <Button
                    title={t.exportScreen.saveGallery}
                    icon="download"
                    onPress={async () => {
                      const ok = await save(phase.result);
                      setPhase({ ...phase, saved: ok });
                    }}
                  />
                ) : null}
                <Button
                  title={t.exportScreen.share}
                  icon="share-2"
                  variant={phase.saved ? 'primary' : 'secondary'}
                  onPress={() => share(phase.result.uri)}
                />
              </View>
            </Card>
          ) : null}

          {phase.k === 'error' ? (
            <Card variant="danger">
              <T color={c.negative}>{phase.message}</T>
            </Card>
          ) : null}

          {phase.k === 'idle' || phase.k === 'error' ? (
            <Button title={t.exportScreen.start} icon="upload" onPress={start} disabled={!engineAvailable} />
          ) : null}
          {!engineAvailable && phase.k === 'idle' ? (
            <T v="caption" muted center>
              {t.exportScreen.engineMissing}
            </T>
          ) : null}
        </>
      )}
      <UnlockSheet
        visible={!!unlock}
        what={unlock?.what ?? ''}
        onClose={() => setUnlock(null)}
        onUnlocked={() => unlock?.then()}
      />
    </Screen>
  );
}
