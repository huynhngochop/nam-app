/**
 * Xuất video: chọn 720p hoặc 1080p, xuất bằng bộ máy native (H.264 phần cứng), tự lưu vào thư viện ảnh, rồi chia sẻ.
 * Không có quảng cáo ở màn này (đang xuất, nút Dừng nằm gần đáy).
 */
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { AppBar, Button, Card, EmptyState, ListItem, ProgressBar, Screen, Segmented, T, useTheme } from '@nam/ui';
import {
  VideoEngineError,
  capabilities,
  engineAvailable,
  exportVideo,
  type ExportJob,
  type ExportResult,
} from '../../src/engine';
import type { ExportHeight } from '../../src/editor/model';
import { estimateExportMb, formatMs, projectMs } from '../../src/editor/ops';
import { useProjects, useSettings } from '../../src/store/projects';
import { t } from '../../src/i18n';

type Phase =
  | { k: 'idle' }
  | { k: 'running'; percent: number }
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
  const [height, setHeight] = useState<ExportHeight>(defHeight);
  const [phase, setPhase] = useState<Phase>({ k: 'idle' });
  const [lowEnd, setLowEnd] = useState(false);
  const job = useRef<ExportJob | null>(null);

  useEffect(() => {
    if (!engineAvailable) return;
    capabilities()
      .then((cap) => {
        if (cap.lowEndDevice) {
          setLowEnd(true);
          setHeight(720);
        }
      })
      .catch(() => {});
  }, []);

  // Rời màn khi đang xuất: dừng lượt xuất, tắt giữ màn hình sáng.
  useEffect(
    () => () => {
      job.current?.cancel().catch(() => {});
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    },
    [],
  );

  const close = () => (router.canGoBack() ? router.back() : router.replace('/home'));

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

  const save = async (result: ExportResult): Promise<boolean> => {
    try {
      const perm = await MediaLibrary.requestPermissionsAsync(true, ['video']);
      if (!perm.granted) return false;
      await MediaLibrary.saveToLibraryAsync(result.uri);
      return true;
    } catch {
      return false;
    }
  };

  const start = async () => {
    if (!engineAvailable) {
      setPhase({ k: 'error', message: t.exportScreen.engineMissing });
      return;
    }
    setPhase({ k: 'running', percent: 0 });
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    try {
      const j = exportVideo(project, { resolution: height === 1080 ? '1080p' : '720p', fps: project.fps ?? 30 }, (p) =>
        setPhase((cur) => (cur.k === 'running' ? { k: 'running', percent: Math.max(0, p.percent) } : cur)),
      );
      job.current = j;
      const result = await j.done;
      job.current = null;
      const saved = await save(result);
      setPhase({ k: 'done', result, saved });
    } catch (e) {
      job.current = null;
      if (e instanceof VideoEngineError && e.code === 'CANCELLED') setPhase({ k: 'idle' });
      else setPhase({ k: 'error', message: errorText(e) });
    } finally {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    }
  };

  const share = async (uri: string) => {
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
              <Segmented
                options={[
                  { key: '720', label: '720p' },
                  { key: '1080', label: '1080p' },
                ]}
                value={String(height) as '720' | '1080'}
                onChange={(k) => !running && setHeight(Number(k) as ExportHeight)}
              />
              {lowEnd ? (
                <T v="caption" muted>
                  Máy này xuất 720p sẽ nhanh và ổn định hơn.
                </T>
              ) : null}
            </View>
          </Card>
          <Card>
            <ListItem title={t.exportScreen.duration} right={<T>{formatMs(total)}</T>} />
            <ListItem title={t.exportScreen.size} right={<T>~{estimateExportMb(total, height)} MB</T>} />
            <ListItem title={t.exportScreen.fps} divider={false} />
          </Card>

          {phase.k === 'running' ? (
            <Card>
              <View style={{ gap: 12 }}>
                <T v="headline">
                  {t.exportScreen.exporting} {phase.percent > 0 ? `${Math.round(phase.percent)}%` : ''}
                </T>
                <ProgressBar value={Math.max(0.02, phase.percent / 100)} />
                <T v="caption" muted>
                  {t.exportScreen.keepOpen}
                </T>
                <Button
                  title={t.exportScreen.cancel}
                  variant="secondary"
                  onPress={() => job.current?.cancel().catch(() => {})}
                />
              </View>
            </Card>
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
    </Screen>
  );
}
