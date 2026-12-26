import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import * as Sharing from 'expo-sharing';
import {
  AppBar,
  Badge,
  Banner,
  Button,
  EmptyState,
  IconButton,
  Row,
  Screen,
  Segmented,
  Slider,
  T,
  useTheme,
  useToast,
} from '@nam/ui';
import { track, uid } from '@nam/core';
import { useHair, type TryState } from '../src/store';
import { STYLES, styleById, type HairStyle } from '../src/data/styles';
import { colorById, salonCode } from '../src/data/colors';
import { recommendColors, scoreStyle } from '../src/lib/recommend';
import { NO_ADJUST, type Adjust } from '../src/lib/transform';
import { canFitRealHair, lookOptions } from '../src/look';
import { has3D, hasRealHair } from '../src/data/real';
import { renderLook, visionMessage, visionReady } from '../src/vision';
import { keep } from '../src/files';
import { aiEnabled, aiLeft, makeAiPhoto } from '../src/ai';
import { StyleThumb } from '../src/components/StyleThumb';
import { Swatch } from '../src/components/Swatch';
import { ActionBar } from '../src/components/ActionBar';
import { BottomAd } from '../src/adSlots';
import { goBack } from '../src/nav';

type Tab = 'style' | 'color' | 'adjust';

const StyleCell = React.memo(function StyleCell({
  style,
  score,
  selected,
  onPress,
}: {
  style: HairStyle;
  score: number | null;
  selected: boolean;
  onPress: (id: string) => void;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={() => onPress(style.id)}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={style.name}
      style={{
        width: 92,
        marginRight: 8,
        padding: 4,
        borderRadius: 14,
        borderWidth: 2,
        borderColor: selected ? c.a : 'transparent',
        gap: 4,
      }}
    >
      <View style={{ borderRadius: 10, overflow: 'hidden' }}>
        <StyleThumb style={style} size={80} />
      </View>
      <T v="micro" numberOfLines={2}>
        {style.name}
      </T>
      {score != null ? (
        <T v="micro" muted>
          Hợp {Math.round(score * 100)}%
        </T>
      ) : null}
    </Pressable>
  );
});

/** Thử trên ảnh: 3 thẻ Kiểu, Màu, Chỉnh. Giữ ảnh để xem ảnh gốc. Lưu, chia sẻ, tạo Ảnh như thật (khi được bật). */
export default function Studio() {
  const { c } = useTheme();
  const toast = useToast();
  const portrait = useHair((s) => s.portrait);
  const face = useHair((s) => s.face);
  const skin = useHair((s) => s.skin);
  const gender = useHair((s) => s.gender);
  const length = useHair((s) => s.length);
  const texture = useHair((s) => s.texture);
  const pro = useHair((s) => s.pro);
  // Đọc để vẽ lại số lượt còn lại sau mỗi lần tạo Ảnh như thật.
  useHair((s) => s.aiQuota);
  const tryState = useHair((s) => s.tryState);
  const setTry = useHair((s) => s.setTry);
  const addLook = useHair((s) => s.addLook);
  const [tab, setTab] = useState<Tab>('style');
  const [preview, setPreview] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [holding, setHolding] = useState(false);
  const [busy, setBusy] = useState<'save' | 'share' | 'ai' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  // Bấm Ảnh như thật lần đầu: sang màn đồng ý; đồng ý xong quay lại thì tự tạo ảnh luôn.
  const wantAi = useRef(false);
  const focused = useRef(true);
  const aiRef = useRef<() => Promise<void>>(async () => {});

  const styles = useMemo(() => {
    const list = STYLES.filter((s) => gender === 'all' || s.gender === gender);
    return (
      list
        .map((s) => ({ style: s, score: face ? scoreStyle(s, face.shape, { gender, length, texture }).score : null }))
        // Kiểu hợp mặt nhất đứng trước.
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    );
  }, [gender, face, length, texture]);

  const colors = useMemo(
    () =>
      recommendColors(
        { depth: skin?.depth ?? null, undertone: skin?.undertone ?? null, hairLevel: portrait?.hairLevel ?? null },
        40,
      ),
    [skin, portrait?.hairLevel],
  );

  // Dựng ảnh xem trước (nhỏ, nhanh) mỗi khi đổi lựa chọn; bỏ kết quả cũ nếu đã có lần dựng mới hơn.
  useEffect(() => {
    if (!portrait || !visionReady) return;
    const my = ++seq.current;
    const timer = setTimeout(() => {
      setRendering(true);
      lookOptions(portrait, tryState, { maxSide: 900, watermark: false })
        .then((o) => renderLook(o, () => my !== seq.current))
        .then((r) => {
          if (my === seq.current) {
            setPreview(r.uri);
            setError(null);
          }
        })
        .catch((e: unknown) => my === seq.current && setError(visionMessage(e)))
        .finally(() => my === seq.current && setRendering(false));
    }, 120);
    return () => clearTimeout(timer);
  }, [portrait, tryState]);

  const pickStyle = useCallback(
    (id: string) => {
      // Mã lạ (ảnh lưu từ bản cũ có kiểu vẽ tạm đã bỏ) thì bỏ qua.
      if (!hasRealHair(id)) return;
      setTry({ styleId: id, adjust: NO_ADJUST });
    },
    [setTry],
  );

  const renderFull = async (t: TryState) => {
    if (!portrait) throw new Error('no portrait');
    const opts = await lookOptions(portrait, t, { maxSide: 1600, watermark: !pro });
    return renderLook(opts);
  };

  const save = async () => {
    setBusy('save');
    try {
      const r = await renderFull(tryState);
      const uri = keep(r.uri, 'looks', 'jpg');
      addLook({
        id: uid(),
        uri,
        styleId: tryState.styleId,
        colorId: tryState.colorId,
        strength: tryState.strength,
        at: Date.now(),
      });
      track('look_save', { style: tryState.styleId ?? '', color: tryState.colorId ?? '' });
      toast('Đã lưu vào tab Đã lưu', { tone: 'success' });
    } catch (e) {
      toast(visionMessage(e), { tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const share = async () => {
    setBusy('share');
    try {
      const r = await renderFull(tryState);
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(r.uri, { mimeType: 'image/jpeg' });
    } catch (e) {
      toast(visionMessage(e), { tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const ai = async () => {
    if (!portrait || busy) return;
    if (!tryState.styleId && !tryState.colorId) {
      toast('Chọn một kiểu tóc hoặc màu tóc trước.', { tone: 'info' });
      return;
    }
    if (!useHair.getState().aiConsent) {
      wantAi.current = true;
      router.push('/ai-consent');
      return;
    }
    setBusy('ai');
    const r = await makeAiPhoto(portrait, tryState);
    setBusy(null);
    if (!r.ok) toast(r.message, { tone: r.quota ? 'info' : 'error' });
    // Đã rời màn này trong lúc chờ thì chỉ báo, không tự chuyển màn.
    else if (focused.current) router.push({ pathname: '/look/[id]', params: { id: r.look.id } });
    else toast('Ảnh như thật đã xong, xem ở tab Đã lưu.', { tone: 'success' });
  };
  aiRef.current = ai;

  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      if (wantAi.current) {
        wantAi.current = false;
        if (useHair.getState().aiConsent) void aiRef.current();
      }
      return () => {
        focused.current = false;
      };
    }, []),
  );

  const nudge = (p: Partial<Adjust>) => {
    const a = tryState.adjust;
    setTry({
      adjust: {
        dx: Math.max(-0.5, Math.min(0.5, a.dx + (p.dx ?? 0))),
        dy: Math.max(-0.5, Math.min(0.5, a.dy + (p.dy ?? 0))),
        scale: Math.max(0.7, Math.min(1.4, a.scale * (p.scale ?? 1))),
        rotate: Math.max(-25, Math.min(25, a.rotate + (p.rotate ?? 0))),
      },
    });
  };

  if (!portrait) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <Screen>
          <AppBar onBack={goBack} title="Thử trên ảnh" />
          <EmptyState
            icon="image"
            title="Chưa có ảnh để thử"
            body="Chụp hoặc chọn một ảnh chân dung trước."
            action="Về Thử tóc"
            onAction={() => router.replace('/(tabs)/try')}
          />
        </Screen>
        <BottomAd />
      </View>
    );
  }

  const style = hasRealHair(tryState.styleId) ? styleById(tryState.styleId) : undefined;
  const color = colorById(tryState.colorId);
  const colorAdvice = color ? colors.find((a) => a.color.id === color.id) : undefined;
  const shown = holding || !preview ? portrait.photo : preview;
  const aiOn = aiEnabled();
  const left = aiOn ? aiLeft() : 0;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen padded={false}>
        <View style={{ paddingHorizontal: 16 }}>
          <AppBar
            onBack={goBack}
            title="Thử trên ảnh"
            right={
              <Row gap={4}>
                {has3D(tryState.styleId) ? (
                  <IconButton
                    icon="rotate-cw"
                    label="Xem kiểu này dạng 3D"
                    onPress={() => router.push({ pathname: '/view3d', params: { id: tryState.styleId ?? '' } })}
                  />
                ) : null}
                <IconButton icon="share-2" label="Chia sẻ ảnh" onPress={() => void share()} />
              </Row>
            }
          />
        </View>
        <Pressable
          onPressIn={() => setHolding(true)}
          onPressOut={() => setHolding(false)}
          accessibilityLabel="Giữ để xem ảnh gốc"
          style={{
            flex: 1,
            minHeight: 240,
            marginHorizontal: 16,
            borderRadius: 20,
            overflow: 'hidden',
            backgroundColor: c.surface2,
          }}
        >
          <Image source={{ uri: shown }} style={{ flex: 1 }} resizeMode="contain" />
          <View style={{ position: 'absolute', top: 10, left: 10 }}>
            <Badge label={holding ? 'Ảnh gốc' : preview ? 'Xem nhanh · giữ để so ảnh gốc' : 'Ảnh gốc'} />
          </View>
          {busy === 'ai' ? (
            <View
              style={{
                position: 'absolute',
                inset: 0,
                backgroundColor: 'rgba(0,0,0,0.55)',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
                padding: 24,
              }}
              accessibilityLiveRegion="polite"
            >
              <ActivityIndicator color="#fff" size="large" />
              <T v="headline" center style={{ color: '#fff' }}>
                Đang làm tóc như thật
              </T>
              <T v="caption" center style={{ color: '#fff' }}>
                Thường mất 10 đến 30 giây. Giữ app mở nhé.
              </T>
            </View>
          ) : null}
          {rendering ? (
            <View style={{ position: 'absolute', top: 10, right: 10 }}>
              <ActivityIndicator color={c.a} />
            </View>
          ) : null}
        </Pressable>
        <View style={{ paddingHorizontal: 16, gap: 10, paddingTop: 10 }}>
          {!visionReady ? <Banner text="Bản này chưa có bộ xử lý ảnh, chỉ xem được gợi ý." /> : null}
          {!canFitRealHair(portrait) ? (
            <Banner text="Ảnh này cần phân tích lại để thử tóc thật. Chọn lại ảnh ở tab Thử tóc." />
          ) : null}
          {error ? <Banner tone="negative" text={error} /> : null}
          <Row between>
            <T v="headline" numberOfLines={1} style={{ flex: 1 }}>
              {style?.name ?? 'Tóc hiện tại'}
              {color ? ` · ${color.name}` : ''}
            </T>
            {color ? (
              <T v="caption" muted>
                {salonCode(color)}
              </T>
            ) : null}
          </Row>
          <Segmented<Tab>
            options={[
              { key: 'style', label: 'Kiểu' },
              { key: 'color', label: 'Màu' },
              { key: 'adjust', label: 'Chỉnh' },
            ]}
            value={tab}
            onChange={setTab}
          />
        </View>
        <View style={{ height: 150, paddingTop: 8 }}>
          {tab === 'style' ? (
            <FlashList
              horizontal
              data={styles}
              keyExtractor={(x) => x.style.id}
              extraData={tryState.styleId}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 16 }}
              ListHeaderComponent={
                <Pressable
                  onPress={() => setTry({ styleId: null })}
                  accessibilityRole="button"
                  accessibilityLabel="Giữ kiểu tóc hiện tại"
                  style={{
                    width: 92,
                    height: 92,
                    marginRight: 8,
                    borderRadius: 14,
                    borderWidth: 2,
                    borderColor: tryState.styleId == null ? c.a : c.line,
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 6,
                  }}
                >
                  <T v="micro" center>
                    Giữ kiểu hiện tại
                  </T>
                </Pressable>
              }
              renderItem={({ item }) => (
                <StyleCell
                  style={item.style}
                  score={item.score}
                  selected={item.style.id === tryState.styleId}
                  onPress={pickStyle}
                />
              )}
            />
          ) : tab === 'color' ? (
            <View style={{ gap: 6 }}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 16 }}
              >
                <Pressable
                  onPress={() => setTry({ colorId: null })}
                  accessibilityRole="button"
                  accessibilityLabel="Giữ màu tóc hiện tại"
                  style={{ width: 72, alignItems: 'center', justifyContent: 'center' }}
                >
                  <T v="micro" center accent={tryState.colorId == null}>
                    Màu gốc
                  </T>
                </Pressable>
                {colors.map((a) => (
                  <Swatch
                    key={a.color.id}
                    color={a.color}
                    selected={a.color.id === tryState.colorId}
                    onPress={() => setTry({ colorId: a.color.id })}
                    note={a.needsBleach ? 'Cần tẩy' : undefined}
                  />
                ))}
              </ScrollView>
              <View style={{ paddingHorizontal: 16 }}>
                {color ? (
                  <Slider value={tryState.strength} onChange={(v) => setTry({ strength: v })} label="Độ đậm màu" />
                ) : null}
                {colorAdvice ? (
                  <T v="caption" muted>
                    {colorAdvice.reason}
                    {colorAdvice.needsBleach ? '. Tóc bạn tối hơn màu này, thợ sẽ phải tẩy trước.' : ''}
                  </T>
                ) : null}
              </View>
            </View>
          ) : (
            <View style={{ paddingHorizontal: 16, gap: 8 }}>
              <Row between>
                <Row gap={6}>
                  <IconButton icon="arrow-left" label="Dời sang trái" onPress={() => nudge({ dx: -0.02 })} />
                  <IconButton icon="arrow-up" label="Dời lên" onPress={() => nudge({ dy: -0.02 })} />
                  <IconButton icon="arrow-down" label="Dời xuống" onPress={() => nudge({ dy: 0.02 })} />
                  <IconButton icon="arrow-right" label="Dời sang phải" onPress={() => nudge({ dx: 0.02 })} />
                </Row>
              </Row>
              <Row gap={6}>
                <IconButton icon="minus" label="Thu nhỏ tóc" onPress={() => nudge({ scale: 1 / 1.03 })} />
                <IconButton icon="plus" label="Phóng to tóc" onPress={() => nudge({ scale: 1.03 })} />
                <IconButton icon="rotate-ccw" label="Xoay trái" onPress={() => nudge({ rotate: -2 })} />
                <IconButton icon="rotate-cw" label="Xoay phải" onPress={() => nudge({ rotate: 2 })} />
                <Button title="Đặt lại" size="sm" variant="text" onPress={() => setTry({ adjust: NO_ADJUST })} />
              </Row>
            </View>
          )}
        </View>
      </Screen>
      <ActionBar>
        {aiOn ? (
          <T v="micro" muted center>
            Xem nhanh ghép tóc 3D ngay trên máy. Muốn ảnh giống ảnh chụp thật, bấm Ảnh như thật (còn {left} lượt hôm
            nay).
          </T>
        ) : null}
        <Row gap={8}>
          <View style={{ flex: aiOn ? 0.8 : 1 }}>
            <Button
              title="Lưu"
              icon="download"
              variant={aiOn ? 'secondary' : 'primary'}
              full
              disabled={busy === 'ai'}
              loading={busy === 'save'}
              onPress={() => void save()}
            />
          </View>
          {aiOn ? (
            <View style={{ flex: 1.4 }}>
              <Button
                title="Ảnh như thật"
                icon="zap"
                full
                disabled={left <= 0 || (busy != null && busy !== 'ai')}
                loading={busy === 'ai'}
                onPress={() => void ai()}
              />
            </View>
          ) : null}
        </Row>
      </ActionBar>
      <BottomAd />
    </View>
  );
}
