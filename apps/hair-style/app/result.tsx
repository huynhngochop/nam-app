import React, { useMemo, useState } from 'react';
import { Image, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppBar, Badge, Banner, Button, Card, EmptyState, ListItem, Row, Screen, Sheet, T, useTheme } from '@nam/ui';
import { useHair } from '../src/store';
import { SHAPES, SHAPE_NAMES, SHAPE_TIPS, type FaceShape } from '../src/lib/face';
import {
  ASK_VEIN_BELOW,
  DEPTH_NAMES,
  UNDERTONE_NAMES,
  VEIN_QUESTION,
  type SkinDepth,
  type Undertone,
} from '../src/lib/skin';
import { recommendStyles, stylesToAvoid } from '../src/lib/recommend';
import { StyleThumb } from '../src/components/StyleThumb';
import { styleById } from '../src/data/styles';
import { hasRealHair } from '../src/data/real';
import { BottomAd } from '../src/adSlots';
import { ActionBar } from '../src/components/ActionBar';
import { goBack } from '../src/nav';

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Kết quả phân tích: dáng mặt (kèm độ chắc chắn, dáng gần thứ hai), tông và ánh da. Mỗi mục sửa được. */
export default function Result() {
  const { w } = useLocalSearchParams<{ w?: string }>();
  const { c } = useTheme();
  const portrait = useHair((s) => s.portrait);
  const face = useHair((s) => s.face);
  const skin = useHair((s) => s.skin);
  const gender = useHair((s) => s.gender);
  const length = useHair((s) => s.length);
  const texture = useHair((s) => s.texture);
  const setFace = useHair((s) => s.setFace);
  const setSkin = useHair((s) => s.setSkin);
  const setTry = useHair((s) => s.setTry);
  const chosenId = useHair((s) => s.tryState.styleId);
  const [edit, setEdit] = useState<'face' | 'skin' | null>(null);
  const warnings = (w ?? '').split('\n').filter(Boolean);

  const top = useMemo(
    () => recommendStyles(face?.shape ?? null, { gender, length, texture }, 3),
    [face?.shape, gender, length, texture],
  );
  const avoid = useMemo(() => stylesToAvoid(face?.shape ?? null, gender, 2), [face?.shape, gender]);
  // Người dùng đã chọn kiểu (từ Gợi ý hay Xem 3D) trước khi chụp thì thử kiểu đó, không thì kiểu hợp nhất.
  const chosen = hasRealHair(chosenId) ? styleById(chosenId) : undefined;
  const first = chosen ?? top[0]?.style;

  if (!portrait) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <Screen>
          <AppBar onBack={goBack} title="Kết quả" />
          <EmptyState
            icon="user"
            title="Chưa có ảnh nào được phân tích"
            body="Chụp hoặc chọn một ảnh chân dung ở tab Thử tóc."
            action="Về Thử tóc"
            onAction={() => router.replace('/(tabs)/try')}
          />
        </Screen>
        <BottomAd />
      </View>
    );
  }

  const chooseShape = (shape: FaceShape) => {
    setFace({ shape, second: face?.shape && face.shape !== shape ? face.shape : shape, confidence: 1, manual: true });
    setEdit(null);
  };
  const chooseSkin = (p: { depth?: SkinDepth; undertone?: Undertone }) => {
    setSkin({
      depth: p.depth ?? skin?.depth ?? 'trung-binh',
      undertone: p.undertone ?? skin?.undertone ?? 'trung-tinh',
      confidence: 1,
      manual: true,
    });
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen scroll>
        <AppBar onBack={goBack} title="Kết quả" />
        <Row gap={12}>
          <Image source={{ uri: portrait.photo }} style={{ width: 96, height: 120, borderRadius: 16 }} />
          <View style={{ flex: 1, gap: 4 }}>
            <T v="caption" muted>
              Dáng mặt
            </T>
            <T v="display">{face ? SHAPE_NAMES[face.shape] : 'Chưa rõ'}</T>
            {face && !face.manual ? (
              <T v="caption" muted>
                Chắc chắn {pct(face.confidence)} · gần với {SHAPE_NAMES[face.second].toLowerCase()}
              </T>
            ) : face?.manual ? (
              <Badge label="Bạn tự chọn" tone="accent" />
            ) : null}
          </View>
        </Row>
        {warnings.map((x) => (
          <Banner key={x} text={x} icon="info" />
        ))}
        <Card>
          <Row between>
            <T v="headline">Dáng mặt</T>
            <Button title="Sửa" size="sm" variant="text" onPress={() => setEdit('face')} />
          </Row>
          <T v="body">{face ? SHAPE_TIPS[face.shape] : 'App chưa đo được dáng mặt. Bạn có thể tự chọn.'}</T>
        </Card>
        <Card>
          <Row between>
            <T v="headline">Tông da</T>
            <Button title="Sửa" size="sm" variant="text" onPress={() => setEdit('skin')} />
          </Row>
          <T v="body">
            {skin
              ? `Da ${DEPTH_NAMES[skin.depth].toLowerCase()}, ánh ${UNDERTONE_NAMES[skin.undertone].toLowerCase()}`
              : 'Chưa đo được tông da (ảnh thiếu sáng hoặc ám màu).'}
          </T>
          {!skin || (!skin.manual && skin.confidence < ASK_VEIN_BELOW) ? (
            <View style={{ gap: 8, paddingTop: 4 }}>
              <T v="caption" muted>
                {VEIN_QUESTION.q}
              </T>
              <Row wrap gap={8}>
                {VEIN_QUESTION.options.map((o) => (
                  <Button
                    key={o.label}
                    title={o.label}
                    size="sm"
                    variant="secondary"
                    onPress={() => chooseSkin({ undertone: o.undertone })}
                  />
                ))}
              </Row>
            </View>
          ) : null}
        </Card>
        {top.length ? (
          <View style={{ gap: 8 }}>
            <T v="headline">Hợp với bạn nhất</T>
            {top.map((s) => (
              <ListItem
                key={s.style.id}
                left={<StyleThumb style={s.style} size={56} />}
                title={s.style.name}
                subtitle={s.reasons[0] ?? s.style.why}
                right={<Badge label={pct(s.score)} tone="positive" />}
                onPress={() => {
                  setTry({ styleId: s.style.id });
                  router.push('/studio');
                }}
              />
            ))}
            <Button title="Xem tất cả gợi ý" variant="text" onPress={() => router.push('/(tabs)/suggest')} />
          </View>
        ) : null}
        {face && avoid.length ? (
          <Card variant="fill">
            <T v="headline">Nên tránh</T>
            {avoid.map((s) => (
              <T key={s.id} v="body">
                • {s.name}
              </T>
            ))}
          </Card>
        ) : null}
      </Screen>
      <ActionBar>
        <Button
          title={first ? `Thử ngay: ${first.name}` : 'Thử tóc trên ảnh'}
          icon="scissors"
          full
          onPress={() => {
            if (first) setTry({ styleId: first.id });
            router.push('/studio');
          }}
        />
      </ActionBar>
      <BottomAd />
      <Sheet visible={edit === 'face'} onClose={() => setEdit(null)} title="Chọn dáng mặt">
        {SHAPES.map((s) => (
          <ListItem key={s} title={SHAPE_NAMES[s]} subtitle={SHAPE_TIPS[s]} onPress={() => chooseShape(s)} />
        ))}
      </Sheet>
      <Sheet visible={edit === 'skin'} onClose={() => setEdit(null)} title="Chọn tông da">
        <T v="headline">Độ sáng</T>
        <Row wrap gap={8}>
          {(Object.keys(DEPTH_NAMES) as SkinDepth[]).map((d) => (
            <Button
              key={d}
              title={DEPTH_NAMES[d]}
              size="sm"
              variant={skin?.depth === d ? 'primary' : 'secondary'}
              onPress={() => chooseSkin({ depth: d })}
            />
          ))}
        </Row>
        <T v="headline">Ánh da</T>
        <Row wrap gap={8}>
          {(Object.keys(UNDERTONE_NAMES) as Undertone[]).map((u) => (
            <Button
              key={u}
              title={UNDERTONE_NAMES[u]}
              size="sm"
              variant={skin?.undertone === u ? 'primary' : 'secondary'}
              onPress={() => chooseSkin({ undertone: u })}
            />
          ))}
        </Row>
        <Button title="Xong" full onPress={() => setEdit(null)} />
      </Sheet>
    </View>
  );
}
