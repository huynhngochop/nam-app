import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { uid } from '@nam/core';
import { Banner, Button, Card, ProgressBar, T } from '@nam/ui';
import { cancelEnhance, enhanceImage, type EnhanceResult } from '../../src/ai';
import { buildImageProject } from '../../src/ai/projects';
import { saveAiProject } from '../../src/ai/files';
import {
  BeforeAfter,
  ErrorCard,
  PhotoSlot,
  ResultActions,
  ToolScreen,
  aiFileName,
  aiName,
  pickPhoto,
  useAiRun,
  useSaveImage,
  type Picked,
} from '../../src/ai/ui';
import { ai } from '../../src/i18n/ai';

/**
 * Làm nét ảnh: phóng 4 lần bằng Real-ESRGAN trên máy (chia ô, có tiến độ, dừng được). Máy không có bộ chạy AI thì
 * native làm nét thường và màn báo rõ. Làm nét không đổi nội dung nên dự án tạo từ đây không gắn nhãn AI.
 */
export default function EnhanceScreen() {
  const { busy, error, setError, run } = useAiRun();
  const { saving, save } = useSaveImage();
  const [photo, setPhoto] = useState<Picked | null>(null);
  const [percent, setPercent] = useState(0);
  const [result, setResult] = useState<EnhanceResult | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      // Rời màn khi đang chạy: dừng để không chiếm máy vô ích.
      cancelEnhance();
    };
  }, []);

  const pick = useCallback(async () => {
    const p = await pickPhoto();
    if (!p) return;
    setPhoto(p);
    setResult(null);
    setError(null);
  }, [setError]);

  const go = useCallback(async () => {
    if (!photo) return;
    setPercent(0);
    const r = await run(() => enhanceImage(photo.uri, (p) => alive.current && setPercent(p)));
    if (r && alive.current) setResult(r);
  }, [photo, run]);

  const open = useCallback(() => {
    if (!result) return;
    const now = Date.now();
    const id = saveAiProject(
      buildImageProject({ id: uid(), name: aiName('enhance', now), now, image: result, kind: 'enhance' }),
    );
    router.replace({ pathname: '/editor/[id]', params: { id } });
  }, [result]);

  return (
    <ToolScreen
      title={ai.tools.enhance.title}
      footer={
        result ? null : (
          <Button title={ai.enhance.run} icon="maximize" onPress={go} loading={busy} disabled={!photo} />
        )
      }
    >
      <PhotoSlot label={ai.enhance.photo} hint={ai.enhance.photoHint} photo={photo} onPick={pick} />
      {busy ? (
        <Card variant="fill">
          <T v="headline">{ai.enhance.progress(percent)}</T>
          <T v="caption" muted>
            {ai.enhance.progressSub}
          </T>
          <ProgressBar value={Math.max(0.03, percent / 100)} />
          <Button title={ai.enhance.cancel} icon="x" variant="secondary" onPress={cancelEnhance} />
        </Card>
      ) : null}
      <ErrorCard text={error} />
      {result && photo ? (
        <>
          {result.method === 'basic' ? <Banner tone="warning" icon="info" text={ai.enhance.basic} /> : null}
          <BeforeAfter before={photo.uri} after={result} />
          <View style={{ gap: 2 }}>
            {photo.width > 0 && photo.height > 0 ? (
              <T v="caption" muted center>
                {ai.enhance.size(photo.width, photo.height, result.width, result.height)}
              </T>
            ) : null}
            {result.method === 'ai' ? (
              <T v="caption" muted center>
                {result.gpu ? ai.enhance.gpu : ai.enhance.cpu}
              </T>
            ) : null}
          </View>
          <ResultActions
            kind="enhance"
            onOpen={open}
            onSave={() => save(result.uri, aiFileName('enhance', Date.now()))}
            saving={saving}
          />
        </>
      ) : null}
    </ToolScreen>
  );
}
