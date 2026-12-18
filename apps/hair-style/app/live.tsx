import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Button, EmptyState, IconButton, Screen, Slider, T } from '@nam/ui';
import { HairCamera, type HairCameraHandle } from '../src/components/HairCamera';
import { Swatch } from '../src/components/Swatch';
import { COLORS, colorById } from '../src/data/colors';
import { recommendColors } from '../src/lib/recommend';
import { useHair } from '../src/store';
import { visionReady } from '../src/vision';
import { goBack } from '../src/nav';
import { pickFromLibrary } from '../src/pick';

type Perm = 'checking' | 'granted' | 'ask' | 'denied';

/**
 * Camera. mode=photo: chụp chân dung với khung oval canh mặt rồi phân tích.
 * Mặc định: thử màu tóc trực tiếp trên khung hình. Không đặt quảng cáo ở màn này.
 */
export default function Live() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const photoMode = mode === 'photo';
  const insets = useSafeAreaInsets();
  const cam = useRef<HairCameraHandle>(null);
  const skin = useHair((s) => s.skin);
  const portrait = useHair((s) => s.portrait);
  const tryState = useHair((s) => s.tryState);
  const setTry = useHair((s) => s.setTry);
  const [perm, setPerm] = useState<Perm>('checking');
  const [focused, setFocused] = useState(true);
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [colorId, setColorId] = useState<string | null>(photoMode ? null : (tryState.colorId ?? 'c06'));
  const [strength, setStrength] = useState(tryState.strength);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Chưa có quyền thì giải thích trước rồi mới hiện hộp thoại xin quyền của hệ thống.
  useEffect(() => {
    let alive = true;
    void ImagePicker.getCameraPermissionsAsync().then((r: { granted?: boolean; canAskAgain?: boolean }) => {
      if (alive) setPerm(r?.granted ? 'granted' : r?.canAskAgain === false ? 'denied' : 'ask');
    });
    return () => {
      alive = false;
    };
  }, []);
  const askPermission = async () => {
    const r: { granted?: boolean } = await ImagePicker.requestCameraPermissionsAsync();
    setPerm(r?.granted ? 'granted' : 'denied');
  };

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const colors = useMemo(() => {
    const top = recommendColors(
      { depth: skin?.depth ?? null, undertone: skin?.undertone ?? null, hairLevel: portrait?.hairLevel ?? null },
      COLORS.length,
    );
    return top.map((a) => a.color);
  }, [skin, portrait?.hairLevel]);

  const shoot = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const uri = await cam.current?.takePhoto();
      if (!uri) return;
      if (!photoMode) setTry({ colorId, strength });
      router.replace({ pathname: '/analyze', params: { uri } });
    } catch {
      setError('Không chụp được. Thử lại sau giây lát.');
    } finally {
      setBusy(false);
    }
  };

  if (visionReady && perm === 'ask') {
    return (
      <Screen>
        <View style={{ paddingTop: 16 }}>
          <IconButton icon="x" label="Đóng" onPress={() => goBack()} />
        </View>
        <EmptyState
          icon="camera"
          title="Cho Tóc Hợp dùng camera"
          body="Khung hình chỉ xử lý trên máy để tìm vùng tóc, không ghi lại và không gửi đi đâu."
          action="Cho phép dùng camera"
          onAction={() => void askPermission()}
        />
      </Screen>
    );
  }

  if (!visionReady || perm === 'denied') {
    return (
      <Screen>
        <View style={{ paddingTop: 16 }}>
          <IconButton icon="x" label="Đóng" onPress={() => goBack()} />
        </View>
        <EmptyState
          icon="camera-off"
          title={visionReady ? 'Chưa có quyền dùng camera' : 'Bản này chưa có camera thử tóc'}
          body={
            visionReady
              ? 'Mở Cài đặt của máy, cho Tóc Hợp dùng camera. Hoặc chọn một ảnh có sẵn trong máy.'
              : 'Cài bản APK của app để dùng camera.'
          }
          action="Chọn ảnh từ máy"
          onAction={() => void pickFromLibrary()}
        />
      </Screen>
    );
  }

  const color = colorById(colorId);
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {perm === 'granted' ? (
        <HairCamera
          ref={cam}
          style={{ flex: 1 }}
          color={photoMode ? null : (color?.hex ?? null)}
          strength={strength}
          facing={facing}
          active={focused}
          onCameraError={(e) => setError(e.nativeEvent.message)}
        />
      ) : (
        <View style={{ flex: 1 }} />
      )}
      {photoMode ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View
            style={{
              width: '62%',
              aspectRatio: 0.72,
              borderRadius: 999,
              borderWidth: 3,
              borderColor: 'rgba(255,255,255,0.85)',
              borderStyle: 'dashed',
            }}
          />
        </View>
      ) : null}
      <View
        style={{
          position: 'absolute',
          top: insets.top + 8,
          left: 12,
          right: 12,
          flexDirection: 'row',
          justifyContent: 'space-between',
        }}
      >
        <IconButton icon="x" label="Đóng" onPress={() => goBack()} color="#fff" bg="rgba(0,0,0,0.35)" />
        <IconButton
          icon="refresh-cw"
          label="Đổi camera trước sau"
          onPress={() => setFacing(facing === 'front' ? 'back' : 'front')}
          color="#fff"
          bg="rgba(0,0,0,0.35)"
        />
      </View>
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          paddingBottom: insets.bottom + 12,
          paddingTop: 12,
          gap: 10,
          backgroundColor: 'rgba(0,0,0,0.45)',
        }}
      >
        {photoMode ? (
          <T v="caption" center color="#fff">
            Đưa mặt vào khung, nhìn thẳng, vén tóc khỏi trán, đứng nơi đủ sáng.
          </T>
        ) : (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 12 }}
            >
              {colors.map((c) => (
                <Swatch key={c.id} color={c} size={36} selected={c.id === colorId} onPress={() => setColorId(c.id)} />
              ))}
            </ScrollView>
            <View style={{ paddingHorizontal: 16 }}>
              <Slider value={strength} onChange={setStrength} label="Độ đậm màu" />
            </View>
          </>
        )}
        {error ? (
          <T v="caption" center color="#ffd2d2">
            {error}
          </T>
        ) : null}
        <View style={{ paddingHorizontal: 16 }}>
          <Button
            title={photoMode ? 'Chụp và phân tích' : 'Chụp ảnh này để thử kiểu'}
            icon="aperture"
            full
            loading={busy}
            onPress={() => void shoot()}
          />
        </View>
      </View>
    </View>
  );
}
