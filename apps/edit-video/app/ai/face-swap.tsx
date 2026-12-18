import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { uid } from '@nam/core';
import { AppBar, Button, Chip, Chips, Screen, T } from '@nam/ui';
import { detectFaces, swapFace, type ImageResult } from '../../src/ai';
import { buildImageProject } from '../../src/ai/projects';
import { saveAiProject } from '../../src/ai/files';
import {
  BusyCard,
  ErrorCard,
  ModelCard,
  PhotoSlot,
  ResultActions,
  ResultImage,
  ToolScreen,
  aiFileName,
  aiName,
  goBack,
  pickPhoto,
  useAiRun,
  useFaceConsent,
  useModels,
  useSaveImage,
  type Picked,
} from '../../src/ai/ui';
import { ai } from '../../src/i18n/ai';

/** Thay mặt: mặt của người dùng (đã đồng ý) vào một ảnh khác. Kết quả luôn có nhãn AI không gỡ được. */
export default function FaceSwap() {
  const allowed = useFaceConsent('face-swap');
  const models = useModels(['face']);
  const { busy, error, setError, run } = useAiRun();
  const { saving, save } = useSaveImage();
  const [source, setSource] = useState<Picked | null>(null);
  const [target, setTarget] = useState<Picked | null>(null);
  const [faces, setFaces] = useState(0);
  const [faceIndex, setFaceIndex] = useState(-1);
  const [result, setResult] = useState<ImageResult | null>(null);

  const pickSource = useCallback(async () => {
    const p = await pickPhoto();
    if (!p) return;
    setSource(p);
    setResult(null);
    setError(null);
  }, [setError]);

  const pickTarget = useCallback(async () => {
    const p = await pickPhoto();
    if (!p) return;
    setTarget(p);
    setResult(null);
    setError(null);
    setFaces(0);
    setFaceIndex(-1);
    if (!models.ready) return;
    const det = await run(() => detectFaces(p.uri));
    if (det) {
      setFaces(det.faces.length);
      // Mặc định mặt lớn nhất (giống swapFace khi không chọn).
      let best = -1;
      let area = 0;
      det.faces.forEach((f, i) => {
        const a = f.box[2] * f.box[3];
        if (a > area) {
          area = a;
          best = i;
        }
      });
      setFaceIndex(best);
    }
  }, [models.ready, run, setError]);

  const go = useCallback(async () => {
    if (!source || !target) return;
    const r = await run(() =>
      swapFace(source.uri, target.uri, { targetFaceIndex: faceIndex >= 0 ? faceIndex : undefined }),
    );
    if (r) setResult(r);
  }, [source, target, faceIndex, run]);

  const open = useCallback(() => {
    if (!result) return;
    const now = Date.now();
    const id = saveAiProject(
      buildImageProject({ id: uid(), name: aiName('face-swap', now), now, image: result, kind: 'face-swap' }),
    );
    router.replace({ pathname: '/editor/[id]', params: { id } });
  }, [result]);

  if (!allowed) {
    return (
      <Screen>
        <AppBar title={ai.tools['face-swap'].title} onBack={goBack} />
      </Screen>
    );
  }

  return (
    <ToolScreen
      title={ai.tools['face-swap'].title}
      footer={
        result ? null : (
          <Button
            title={ai.faceSwap.run}
            icon="zap"
            onPress={go}
            loading={busy}
            disabled={!source || !target || !models.ready}
          />
        )
      }
    >
      <ModelCard m={models} />
      <PhotoSlot label={ai.faceSwap.source} hint={ai.faceSwap.sourceHint} photo={source} onPick={pickSource} />
      <PhotoSlot label={ai.faceSwap.target} hint={ai.faceSwap.targetHint} photo={target} onPick={pickTarget} />
      {faces > 1 && !result ? (
        <View style={{ gap: 8 }}>
          <T v="headline">{ai.faceSwap.whichFace}</T>
          <Chips>
            {Array.from({ length: faces }, (_, i) => (
              <Chip key={i} label={ai.faceSwap.face(i)} selected={faceIndex === i} onPress={() => setFaceIndex(i)} />
            ))}
          </Chips>
        </View>
      ) : null}
      {busy ? <BusyCard /> : null}
      <ErrorCard text={error} />
      {result ? (
        <>
          <ResultImage image={result} />
          <ResultActions
            kind="face-swap"
            onOpen={open}
            onSave={() => save(result.uri, aiFileName('face-swap', Date.now()))}
            saving={saving}
            extra={<Button title={ai.common.again} icon="refresh-cw" variant="text" onPress={() => setResult(null)} />}
          />
        </>
      ) : null}
    </ToolScreen>
  );
}
