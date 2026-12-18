import React, { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { uid } from '@nam/core';
import { Button, Slider, T, radius, useTheme } from '@nam/ui';
import { DEFAULT_STYLE_ID, STYLE_PRESETS, findStyle, styleImage, type ImageResult } from '../../src/ai';
import { STYLE_THUMBS } from '../../src/ai/styleThumbs';
import { buildImageProject } from '../../src/ai/projects';
import { saveAiProject } from '../../src/ai/files';
import {
  BeforeAfter,
  BusyCard,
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

const THUMB = 76;

/** Một ô mẫu tranh: ảnh nhỏ + tên, viền màu nhấn khi đang chọn. */
function StyleTile({
  id,
  name,
  selected,
  onPress,
}: {
  id: string;
  name: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => ({ width: THUMB, gap: 4, opacity: pressed ? 0.8 : 1 })}
    >
      <View
        style={{
          width: THUMB,
          height: THUMB,
          borderRadius: radius.md,
          overflow: 'hidden',
          borderWidth: 2,
          borderColor: selected ? c.a : 'transparent',
          backgroundColor: c.surface2,
        }}
      >
        <Image source={STYLE_THUMBS[id]} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
      </View>
      <T v="caption" center numberOfLines={1} weight={selected ? 'semibold' : undefined} accent={selected}>
        {name}
      </T>
    </Pressable>
  );
}

/**
 * Phong cách tranh: vẽ lại ảnh theo mẫu tranh (mạng chuyển phong cách Magenta chạy trên máy). Kết quả mở trong trình
 * sửa có nhãn "Tạo bằng AI" (tạo hình mới). Màn công cụ không có quảng cáo.
 */
export default function StyleScreen() {
  const { busy, error, setError, run } = useAiRun();
  const { saving, save } = useSaveImage();
  const [photo, setPhoto] = useState<Picked | null>(null);
  const [styleId, setStyleId] = useState(DEFAULT_STYLE_ID);
  // Thanh trượt 0..1 ứng với độ đậm 0,2..1.
  const [level, setLevel] = useState(1);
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
    const r = await run(() => styleImage(photo.uri, styleId, { strength: 0.2 + 0.8 * level }));
    if (r) setResult(r);
  }, [photo, styleId, level, run]);

  const open = useCallback(() => {
    if (!result) return;
    const now = Date.now();
    const id = saveAiProject(
      buildImageProject({ id: uid(), name: aiName('style', now), now, image: result, kind: 'style' }),
    );
    router.replace({ pathname: '/editor/[id]', params: { id } });
  }, [result]);

  const chosen = findStyle(styleId);

  return (
    <ToolScreen
      title={ai.tools.style.title}
      footer={
        result ? null : <Button title={ai.style.run} icon="feather" onPress={go} loading={busy} disabled={!photo} />
      }
    >
      <PhotoSlot label={ai.style.photo} photo={photo} onPick={pick} />
      <View style={{ gap: 8 }}>
        <T v="headline">{ai.style.style}</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {STYLE_PRESETS.map((s) => (
            <StyleTile
              key={s.id}
              id={s.id}
              name={s.name}
              selected={s.id === styleId}
              onPress={() => {
                setStyleId(s.id);
                setResult(null);
              }}
            />
          ))}
        </ScrollView>
        {chosen ? (
          <T v="caption" muted>
            {ai.style.source(chosen.source)}
          </T>
        ) : null}
      </View>
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T v="headline">{ai.style.strength}</T>
          <T muted>{`${Math.round((0.2 + 0.8 * level) * 100)}%`}</T>
        </View>
        <Slider
          label={ai.style.strength}
          value={level}
          onChange={(v) => {
            setLevel(v);
            setResult(null);
          }}
        />
      </View>
      {busy ? <BusyCard /> : null}
      <ErrorCard text={error} />
      {result && photo ? (
        <>
          <BeforeAfter before={photo.uri} after={result} />
          <ResultActions
            kind="style"
            onOpen={open}
            onSave={() => save(result.uri, aiFileName('style', Date.now()))}
            saving={saving}
          />
        </>
      ) : null}
    </ToolScreen>
  );
}
