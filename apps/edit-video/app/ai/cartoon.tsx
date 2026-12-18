import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { uid } from '@nam/core';
import { Button, Chip, Chips, T } from '@nam/ui';
import { cartoonize, type CartoonStyle, type ImageResult } from '../../src/ai';
import { buildImageProject } from '../../src/ai/projects';
import { saveAiProject } from '../../src/ai/files';
import {
  BusyCard,
  ErrorCard,
  PhotoSlot,
  ResultActions,
  ResultImage,
  ToolScreen,
  aiFileName,
  aiName,
  pickPhoto,
  useAiRun,
  useSaveImage,
  type Picked,
} from '../../src/ai/ui';
import { ai } from '../../src/i18n/ai';

const STYLES: CartoonStyle[] = ['toon', 'sketch', 'comic'];

/** Hoạt hình hoá: lọc ảnh trên CPU, không cần tải bộ nhận diện. */
export default function Cartoon() {
  const { busy, error, setError, run } = useAiRun();
  const { saving, save } = useSaveImage();
  const [photo, setPhoto] = useState<Picked | null>(null);
  const [style, setStyle] = useState<CartoonStyle>('toon');
  const [result, setResult] = useState<ImageResult | null>(null);

  const pick = useCallback(async () => {
    const p = await pickPhoto();
    if (!p) return;
    setPhoto(p);
    setResult(null);
    setError(null);
  }, [setError]);

  const go = useCallback(async () => {
    if (!photo) return;
    const r = await run(() => cartoonize(photo.uri, style));
    if (r) setResult(r);
  }, [photo, style, run]);

  const open = useCallback(() => {
    if (!result) return;
    const now = Date.now();
    const id = saveAiProject(
      buildImageProject({ id: uid(), name: aiName('cartoon', now), now, image: result, kind: 'cartoon' }),
    );
    router.replace({ pathname: '/editor/[id]', params: { id } });
  }, [result]);

  return (
    <ToolScreen
      title={ai.tools.cartoon.title}
      footer={
        result ? null : <Button title={ai.cartoon.run} icon="feather" onPress={go} loading={busy} disabled={!photo} />
      }
    >
      <PhotoSlot label={ai.cartoon.photo} photo={photo} onPick={pick} />
      <View style={{ gap: 8 }}>
        <T v="headline">{ai.cartoon.style}</T>
        <Chips>
          {STYLES.map((s) => (
            <Chip
              key={s}
              label={ai.cartoon.styles[s]}
              selected={style === s}
              onPress={() => {
                setStyle(s);
                setResult(null);
              }}
            />
          ))}
        </Chips>
      </View>
      {busy ? <BusyCard /> : null}
      <ErrorCard text={error} />
      {result ? (
        <>
          <ResultImage image={result} />
          <ResultActions
            kind="cartoon"
            onOpen={open}
            onSave={() => save(result.uri, aiFileName('cartoon', Date.now()))}
            saving={saving}
          />
        </>
      ) : null}
      <T v="caption" muted>
        {ai.cartoon.videoTip}
      </T>
    </ToolScreen>
  );
}
