import React, { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { uid } from '@nam/core';
import { Button, Chip, Chips, T, useTheme, useToast } from '@nam/ui';
import { removeBackground, type BackgroundMode, type RemoveBackgroundResult } from '../../src/ai';
import { addCutoutSticker, buildImageProject } from '../../src/ai/projects';
import { persistAiMedia, saveAiProject } from '../../src/ai/files';
import { useProjects } from '../../src/store/projects';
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
  pickPhoto,
  useAiRun,
  useModels,
  useSaveImage,
  type Picked,
} from '../../src/ai/ui';
import { ai } from '../../src/i18n/ai';

const MODES: BackgroundMode[] = ['transparent', 'color', 'blur', 'image'];
const COLORS = ['#FFFFFF', '#111111', '#F4C542', '#E8492B', '#2E7DD7', '#2BB673', '#F2A7C3', '#8E5CF7'];

/**
 * Xoá phông: tách người khỏi nền, thay nền trong suốt / màu / làm mờ / ảnh khác.
 * Mở từ trình sửa với `?projectId=` thì có thêm nút đặt người đã tách vào dự án đó làm nhãn dán.
 */
export default function RemoveBg() {
  const { projectId } = useLocalSearchParams<{ projectId?: string }>();
  const target = useProjects((s) => (projectId ? s.byId[projectId] : undefined));
  const toast = useToast();
  const { c: theme } = useTheme();
  const models = useModels(['segment']);
  const { busy, error, setError, run } = useAiRun();
  const { saving, save } = useSaveImage();
  const [photo, setPhoto] = useState<Picked | null>(null);
  const [mode, setMode] = useState<BackgroundMode>('transparent');
  const [color, setColor] = useState(COLORS[0]);
  const [bgPhoto, setBgPhoto] = useState<Picked | null>(null);
  const [result, setResult] = useState<RemoveBackgroundResult | null>(null);

  const pick = useCallback(async () => {
    const p = await pickPhoto();
    if (!p) return;
    setPhoto(p);
    setResult(null);
    setError(null);
  }, [setError]);

  const pickBg = useCallback(async () => {
    const p = await pickPhoto();
    if (!p) return;
    setBgPhoto(p);
    setResult(null);
  }, []);

  const go = useCallback(async () => {
    if (!photo) return;
    const r = await run(() =>
      removeBackground(photo.uri, {
        mode,
        color: mode === 'color' ? color : undefined,
        backgroundUri: mode === 'image' ? bgPhoto?.uri : undefined,
      }),
    );
    if (r) setResult(r);
  }, [photo, mode, color, bgPhoto, run]);

  const open = useCallback(() => {
    if (!result) return;
    const now = Date.now();
    const id = saveAiProject(
      buildImageProject({ id: uid(), name: aiName('remove-bg', now), now, image: result, kind: 'remove-bg' }),
    );
    router.replace({ pathname: '/editor/[id]', params: { id } });
  }, [result]);

  const addToProject = useCallback(() => {
    if (!result || !target) return;
    const next = persistAiMedia(addCutoutSticker(target, result.subject, Date.now()));
    useProjects.getState().put(next);
    toast(ai.removeBg.added, { tone: 'success' });
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/editor/[id]', params: { id: target.id } });
  }, [result, target, toast]);

  const ready = !!photo && models.ready && (mode !== 'image' || !!bgPhoto);

  return (
    <ToolScreen
      title={ai.tools['remove-bg'].title}
      footer={
        result ? null : <Button title={ai.removeBg.run} icon="scissors" onPress={go} loading={busy} disabled={!ready} />
      }
    >
      <ModelCard m={models} />
      <PhotoSlot label={ai.removeBg.photo} photo={photo} onPick={pick} />
      {result ? null : (
        <View style={{ gap: 8 }}>
          <T v="headline">{ai.removeBg.mode}</T>
          <Chips>
            {MODES.map((m) => (
              <Chip key={m} label={ai.removeBg.modes[m]} selected={mode === m} onPress={() => setMode(m)} />
            ))}
          </Chips>
          {mode === 'color' ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {COLORS.map((c) => (
                <Pressable
                  key={c}
                  accessibilityRole="radio"
                  accessibilityLabel={c}
                  accessibilityState={{ selected: color === c }}
                  onPress={() => setColor(c)}
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: c,
                    borderWidth: color === c ? 3 : 1,
                    borderColor: color === c ? theme.a : theme.line,
                  }}
                />
              ))}
            </View>
          ) : null}
          {mode === 'image' ? <PhotoSlot label={ai.removeBg.pickBackground} photo={bgPhoto} onPick={pickBg} /> : null}
        </View>
      )}
      {busy ? <BusyCard /> : null}
      <ErrorCard text={error} />
      {result ? (
        <>
          <ResultImage image={result} />
          <ResultActions
            kind="remove-bg"
            onOpen={target ? undefined : open}
            onSave={() => save(result.uri, aiFileName('remove-bg', Date.now()))}
            saving={saving}
            extra={
              <>
                {target ? <Button title={ai.removeBg.addToProject} icon="plus" onPress={addToProject} /> : null}
                <Button title={ai.common.again} icon="refresh-cw" variant="text" onPress={() => setResult(null)} />
              </>
            }
          />
        </>
      ) : null}
    </ToolScreen>
  );
}
