import React, { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { uid } from '@nam/core';
import { AppBar, Button, Icon, Screen, T, radius, useLayout, useTheme } from '@nam/ui';
import { cutFace, renderCostume, type ImageResult } from '../../src/ai';
import { COSTUME_SCENES, resolveSkin } from '../../src/ai/scenes';
import { faceSlotMatrix } from '../../src/ai/mesh';
import { buildCostumeProject } from '../../src/ai/projects';
import { saveAiProject } from '../../src/ai/files';
import { ScenePreview } from '../../src/ai/ScenePreview';
import type { CostumeScene } from '../../src/ai/types';
import {
  BusyCard,
  ErrorCard,
  ModelCard,
  PhotoSlot,
  ResultActions,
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

const MAX_PICK = 3;
type Rendered = ImageResult & { scene: CostumeScene };

const SceneTile = React.memo(function SceneTile({
  scene,
  width,
  index,
  onToggle,
}: {
  scene: CostumeScene;
  width: number;
  /** Thứ tự đã chọn (0, 1, 2) hoặc -1. */
  index: number;
  onToggle: (id: string) => void;
}) {
  const { c } = useTheme();
  const on = index >= 0;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={scene.name}
      onPress={() => onToggle(scene.id)}
      style={{ width, gap: 4 }}
    >
      <View
        style={{
          borderRadius: radius.sm,
          overflow: 'hidden',
          borderWidth: 2,
          borderColor: on ? c.a : 'transparent',
        }}
      >
        <ScenePreview scene={scene} width={width - 4} />
        {on ? (
          <View
            style={{
              position: 'absolute',
              top: 6,
              right: 6,
              width: 24,
              height: 24,
              borderRadius: 12,
              backgroundColor: c.a,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <T v="caption" color={c.onAccent} weight="bold">
              {index + 1}
            </T>
          </View>
        ) : null}
      </View>
      <T v="caption" numberOfLines={1} center>
        {scene.name}
      </T>
    </Pressable>
  );
});

/** Hoá thân: cắt mặt người dùng một lần, đặt vào tối đa 3 khung vẽ sẵn, ghép thành video có nhãn AI. */
export default function Costume() {
  const allowed = useFaceConsent('costume');
  const models = useModels(['face']);
  const layout = useLayout();
  const { width: winW } = useWindowDimensions();
  const { busy, error, setError, run } = useAiRun();
  const { saving, save } = useSaveImage();
  const [face, setFace] = useState<Picked | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [results, setResults] = useState<Rendered[]>([]);

  const contentW = Math.min(winW, layout.readableWidth) - layout.gutter * 2;
  const cols = contentW > 560 ? 4 : 3;
  const gap = 10;
  const tileW = Math.floor((contentW - gap * (cols - 1)) / cols);

  const toggle = useCallback((id: string) => {
    setPicked((cur) =>
      cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= MAX_PICK ? [...cur.slice(1), id] : [...cur, id],
    );
    setResults([]);
  }, []);

  const pickFace = useCallback(async () => {
    const p = await pickPhoto();
    if (!p) return;
    setFace(p);
    setResults([]);
    setError(null);
  }, [setError]);

  const go = useCallback(async () => {
    if (!face || !picked.length) return;
    const out = await run(async () => {
      const cut = await cutFace(face.uri);
      const list: Rendered[] = [];
      for (const id of picked) {
        const scene = COSTUME_SCENES.find((s) => s.id === id);
        if (!scene) continue;
        const img = await renderCostume(resolveSkin(scene, cut.skin), cut, faceSlotMatrix(cut, scene.face));
        list.push({ ...img, scene });
      }
      return list;
    });
    if (out) setResults(out);
  }, [face, picked, run]);

  const open = useCallback(() => {
    if (!results.length) return;
    const now = Date.now();
    const id = saveAiProject(
      buildCostumeProject({
        id: uid(),
        name: aiName('costume', now),
        now,
        images: results.map((r) => ({ uri: r.uri, title: r.scene.title, accent: r.scene.accent })),
      }),
    );
    router.replace({ pathname: '/editor/[id]', params: { id } });
  }, [results]);

  const saveAll = useCallback(
    () =>
      save(
        results.map((r) => r.uri),
        aiFileName('costume', Date.now()),
      ),
    [results, save],
  );

  if (!allowed) {
    return (
      <Screen>
        <AppBar title={ai.tools.costume.title} onBack={goBack} />
      </Screen>
    );
  }

  return (
    <ToolScreen
      title={ai.tools.costume.title}
      footer={
        results.length ? null : (
          <Button
            title={ai.costume.run}
            icon="zap"
            onPress={go}
            loading={busy}
            disabled={!face || !picked.length || !models.ready}
          />
        )
      }
    >
      <ModelCard m={models} />
      <PhotoSlot label={ai.costume.face} hint={ai.costume.faceHint} photo={face} onPick={pickFace} />
      {busy ? <BusyCard /> : null}
      <ErrorCard text={error} />
      {results.length ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {results.map((r) => (
              <Image
                key={r.scene.id}
                source={{ uri: r.uri }}
                style={{ width: 200, height: 200 * (r.height / Math.max(1, r.width)), borderRadius: radius.md }}
                accessibilityLabel={r.scene.name}
              />
            ))}
          </ScrollView>
          <ResultActions
            kind="costume"
            onOpen={open}
            openLabel={ai.costume.makeVideo}
            onSave={saveAll}
            saving={saving}
            extra={<Button title={ai.common.again} icon="refresh-cw" variant="text" onPress={() => setResults([])} />}
          />
        </>
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <T v="headline">{ai.costume.scenes}</T>
            {picked.length ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Icon name="check" size={16} />
                <T v="caption">{ai.costume.picked(picked.length)}</T>
              </View>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
            {COSTUME_SCENES.map((s) => (
              <SceneTile key={s.id} scene={s} width={tileW} index={picked.indexOf(s.id)} onToggle={toggle} />
            ))}
          </View>
        </>
      )}
    </ToolScreen>
  );
}
