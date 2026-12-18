import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppBar, Badge, Banner, Button, EmptyState, Row, Screen, Slider, T, useTheme } from '@nam/ui';
import { track } from '@nam/core';
import { useHair } from '../src/store';
import { styleById, LENGTH_NAMES } from '../src/data/styles';
import { colorById } from '../src/data/colors';
import { HAIR3D } from '../src/data/hair3d';
import { bytesToFetch, ensureViewer } from '../src/hair3d';
import { HairViewer3D } from '../src/components/HairViewer3D';
import { Swatch } from '../src/components/Swatch';
import { ActionBar } from '../src/components/ActionBar';
import { BottomAd } from '../src/adSlots';
import { goBack } from '../src/nav';
import { visionReady } from '../src/vision';
import { licenseName } from '../src/credits';

// Màu xem mặc định: nâu đen tự nhiên (texture gốc của vài mẫu là màu nhuộm lạ như xanh, hồng).
const DEFAULT_COLOR = 'c04';
const PALETTE = ['c01', 'c04', 'c05', 'c07', 'c11', 'c14', 'c09', 'c10', 'c19', 'c22', 'c24', 'c28', 'c29', 'c33']
  .map((id) => colorById(id))
  .filter((x): x is NonNullable<typeof x> => x != null);

const kb = (b: number) => `${Math.max(1, Math.round(b / 1024))} KB`;

/** Xem một kiểu tóc 3D trên đầu mẫu: xoay 360 độ, phóng to, đổi màu. Tải mẫu lần đầu mở (vài chục KB). */
export default function View3D() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { c } = useTheme();
  const portrait = useHair((s) => s.portrait);
  const setTry = useHair((s) => s.setTry);
  const style = styleById(id);
  const entry = id ? HAIR3D[id] : undefined;
  const [files, setFiles] = useState<{ mesh: string; texture: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [colorId, setColorId] = useState<string | null>(DEFAULT_COLOR);
  const [strength, setStrength] = useState(0.9);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!id || !entry) return;
    let live = true;
    setError(null);
    ensureViewer(id)
      .then((f) => live && setFiles(f))
      .catch((e: unknown) => live && setError((e as Error).message));
    track('hair3d_open', { style: id });
    return () => {
      live = false;
    };
  }, [id, entry, attempt]);

  if (!style || !entry) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <Screen>
          <AppBar onBack={goBack} title="Xem 3D" />
          <EmptyState icon="box" title="Kiểu này chưa có mẫu 3D" body="Chọn kiểu khác trong danh sách." />
        </Screen>
        <BottomAd />
      </View>
    );
  }

  const color = colorById(colorId);
  const pending = files ? 0 : bytesToFetch(entry.id, ['mesh', 'tex']);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen padded={false}>
        <View style={{ paddingHorizontal: 16 }}>
          <AppBar onBack={goBack} title={style.name} />
        </View>
        <View
          style={{
            flex: 1,
            minHeight: 280,
            marginHorizontal: 16,
            borderRadius: 20,
            overflow: 'hidden',
            backgroundColor: c.surface2,
          }}
        >
          <HairViewer3D
            hair={files}
            color={color?.hex ?? null}
            strength={color ? strength : 0}
            background={c.surface2}
            autoRotate
            onLoad={() => setLoaded(true)}
            onLoadError={() => setError('Không mở được mẫu này. Thử lại sau.')}
            style={{ flex: 1 }}
          />
          <View style={{ position: 'absolute', top: 10, left: 10 }}>
            <Badge label="Kéo để xoay, chụm hai ngón để phóng to" />
          </View>
          {!files && !error ? (
            <View
              style={{ position: 'absolute', left: 0, right: 0, bottom: 14, alignItems: 'center', gap: 6 }}
              pointerEvents="none"
            >
              <ActivityIndicator color={c.a} />
              <T v="caption" muted>
                {pending ? `Đang tải mẫu (${kb(pending)})` : 'Đang mở mẫu'}
              </T>
            </View>
          ) : null}
        </View>
        <View style={{ paddingHorizontal: 16, gap: 10, paddingTop: 10 }}>
          {!visionReady ? <Banner text="Bản này chưa có bộ xem 3D. Cài bản APK để xem." /> : null}
          {error ? (
            <Banner
              tone="negative"
              icon="refresh-cw"
              text={`${error} Chạm để thử lại.`}
              onPress={() => setAttempt((n) => n + 1)}
            />
          ) : null}
          <Row gap={6}>
            <Badge label={LENGTH_NAMES[style.length]} />
            <Badge label={style.gender === 'm' ? 'Nam' : 'Nữ'} />
            {loaded ? <Badge label="3D" tone="accent" /> : null}
          </Row>
          <T v="caption" muted>
            {style.why}
          </T>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8 }}
          style={{ flexGrow: 0 }}
        >
          <Pressable
            onPress={() => setColorId(null)}
            accessibilityRole="button"
            accessibilityLabel="Màu của mẫu"
            style={{ width: 72, alignItems: 'center', justifyContent: 'center' }}
          >
            <T v="micro" center accent={colorId == null}>
              Màu mẫu
            </T>
          </Pressable>
          {PALETTE.map((x) => (
            <Swatch key={x.id} color={x} selected={x.id === colorId} onPress={() => setColorId(x.id)} />
          ))}
        </ScrollView>
        <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          {color ? <Slider value={strength} onChange={setStrength} label="Độ đậm màu" /> : null}
          <Pressable onPress={() => router.push('/credits')} accessibilityRole="link">
            <T v="micro" muted>
              Mẫu 3D: {entry.author}, {licenseName(entry.license)}. Xem ghi công
            </T>
          </Pressable>
        </View>
      </Screen>
      <ActionBar>
        <Button
          title={portrait ? 'Thử kiểu này lên ảnh của tôi' : 'Chụp ảnh để thử kiểu này'}
          icon="user"
          full
          onPress={() => {
            setTry({ styleId: style.id, ...(color ? { colorId: color.id, strength } : {}) });
            router.push(portrait ? '/studio' : '/(tabs)/try');
          }}
        />
      </ActionBar>
      <BottomAd />
    </View>
  );
}
