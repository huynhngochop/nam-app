import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { uid } from '@nam/core';
import { Button, Chip, Chips, T } from '@nam/ui';
import { removeBackground } from '../../src/ai';
import { buildPhoto3dProject } from '../../src/ai/projects';
import { saveAiProject } from '../../src/ai/files';
import {
  BusyCard,
  ErrorCard,
  ModelCard,
  PhotoSlot,
  ToolScreen,
  aiName,
  pickPhoto,
  useAiRun,
  useModels,
  type Picked,
} from '../../src/ai/ui';
import { ai } from '../../src/i18n/ai';

const DURATIONS = [5, 6, 8];

/**
 * Ảnh động 3D: tách người khỏi nền, lấp chỗ trống trên nền, rồi cho hai lớp trôi ngược nhau trong trình sửa.
 * Kết quả là dự án video, mở thẳng trình sửa (không có ảnh để lưu).
 */
export default function Photo3d() {
  const models = useModels(['segment']);
  const { busy, error, setError, run } = useAiRun();
  const [photo, setPhoto] = useState<Picked | null>(null);
  const [direction, setDirection] = useState<'left' | 'right'>('left');
  const [seconds, setSeconds] = useState(6);

  const pick = useCallback(async () => {
    const p = await pickPhoto();
    if (!p) return;
    setPhoto(p);
    setError(null);
  }, [setError]);

  const go = useCallback(async () => {
    if (!photo) return;
    const r = await run(() => removeBackground(photo.uri, { mode: 'transparent', plate: true }));
    if (!r) return;
    const now = Date.now();
    const id = saveAiProject(
      buildPhoto3dProject({
        id: uid(),
        name: aiName('photo-3d', now),
        now,
        photo: { width: r.width, height: r.height },
        plateUri: r.plate ?? photo.uri,
        cutoutUri: r.cutout,
        durationMs: seconds * 1000,
        direction,
      }),
    );
    router.replace({ pathname: '/editor/[id]', params: { id } });
  }, [photo, seconds, direction, run]);

  return (
    <ToolScreen
      title={ai.tools['photo-3d'].title}
      footer={
        <Button title={ai.photo3d.run} icon="layers" onPress={go} loading={busy} disabled={!photo || !models.ready} />
      }
    >
      <ModelCard m={models} />
      <PhotoSlot label={ai.photo3d.photo} photo={photo} onPick={pick} />
      <View style={{ gap: 8 }}>
        <T v="headline">{ai.photo3d.direction}</T>
        <Chips>
          <Chip
            label={ai.photo3d.left}
            icon="arrow-left"
            selected={direction === 'left'}
            onPress={() => setDirection('left')}
          />
          <Chip
            label={ai.photo3d.right}
            icon="arrow-right"
            selected={direction === 'right'}
            onPress={() => setDirection('right')}
          />
        </Chips>
      </View>
      <View style={{ gap: 8 }}>
        <T v="headline">{ai.photo3d.duration}</T>
        <Chips>
          {DURATIONS.map((s) => (
            <Chip key={s} label={ai.photo3d.seconds(s)} selected={seconds === s} onPress={() => setSeconds(s)} />
          ))}
        </Chips>
      </View>
      {busy ? <BusyCard /> : null}
      <ErrorCard text={error} />
      <T v="caption" muted>
        {ai.common.aiLabelNote}
      </T>
    </ToolScreen>
  );
}
