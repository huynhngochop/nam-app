import React, { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { Badge, Card, Chip, Chips, Row, Screen, Segmented, T, useTheme } from '@nam/ui';
import { useHair } from '../../src/store';
import { SHAPES, SHAPE_NAMES, type FaceShape } from '../../src/lib/face';
import { recommendColors, recommendStyles, type ColorAdvice, type StyleScore } from '../../src/lib/recommend';
import { CARE_NAMES, LENGTH_NAMES, type Length } from '../../src/data/styles';
import { salonCode } from '../../src/data/colors';
import { DEPTH_NAMES, UNDERTONE_NAMES } from '../../src/lib/skin';
import { StyleThumb } from '../../src/components/StyleThumb';

type Tab = 'style' | 'color';
type Item = { k: 's'; s: StyleScore } | { k: 'c'; a: ColorAdvice };

const pct = (x: number) => `${Math.round(x * 100)}%`;

const StyleRow = React.memo(function StyleRow({ s, onPress }: { s: StyleScore; onPress: (id: string) => void }) {
  return (
    <Card onPress={() => onPress(s.style.id)} accessibilityLabel={s.style.name} style={{ marginBottom: 10 }}>
      <Row gap={12}>
        <View style={{ borderRadius: 12, overflow: 'hidden' }}>
          <StyleThumb style={s.style} size={72} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Row between>
            <T v="headline" style={{ flex: 1 }} numberOfLines={1}>
              {s.style.name}
            </T>
            <Badge label={`Hợp ${pct(s.score)}`} tone={s.score >= 0.75 ? 'positive' : 'neutral'} />
          </Row>
          <T v="caption" muted numberOfLines={2}>
            {s.reasons[0] ?? s.style.why}
          </T>
          <Row gap={6} wrap>
            <Badge label={LENGTH_NAMES[s.style.length]} />
            <Badge label={CARE_NAMES[s.style.care]} />
          </Row>
        </View>
      </Row>
    </Card>
  );
});

const ColorRow = React.memo(function ColorRow({ a, onPress }: { a: ColorAdvice; onPress: (id: string) => void }) {
  const { c } = useTheme();
  return (
    <Card onPress={() => onPress(a.color.id)} accessibilityLabel={a.color.name} style={{ marginBottom: 10 }}>
      <Row gap={12}>
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: 28,
            backgroundColor: a.color.hex,
            borderWidth: 1,
            borderColor: c.line,
          }}
        />
        <View style={{ flex: 1, gap: 4 }}>
          <Row between>
            <T v="headline" style={{ flex: 1 }} numberOfLines={1}>
              {a.color.name}
            </T>
            <Badge label={`Hợp ${pct(a.score)}`} tone={a.score >= 0.75 ? 'positive' : 'neutral'} />
          </Row>
          <T v="caption" muted>
            {a.reason} · {salonCode(a.color)}
          </T>
          <Row gap={6} wrap>
            {a.needsBleach ? <Badge label="Cần tẩy" tone="warning" /> : null}
            {a.color.office ? <Badge label="Đi làm được" /> : null}
          </Row>
        </View>
      </Row>
    </Card>
  );
});

/** Gợi ý: Kiểu tóc và Màu tóc, lọc theo giới, độ dài, dễ chăm, đi làm được. Mỗi thẻ có điểm hợp và lý do. */
export default function Suggest() {
  const { c } = useTheme();
  const portrait = useHair((s) => s.portrait);
  const face = useHair((s) => s.face);
  const skin = useHair((s) => s.skin);
  const gender = useHair((s) => s.gender);
  const length = useHair((s) => s.length);
  const texture = useHair((s) => s.texture);
  const care = useHair((s) => s.care);
  const setPrefs = useHair((s) => s.setPrefs);
  const setFace = useHair((s) => s.setFace);
  const setTry = useHair((s) => s.setTry);
  const [tab, setTab] = useState<Tab>('style');
  const [office, setOffice] = useState(false);

  const rows = useMemo<Item[]>(() => {
    if (tab === 'style') {
      return recommendStyles(face?.shape ?? null, { gender, length, texture, care, occasion: office ? 'l' : null }, 60)
        .filter((s) => !office || s.style.occasions.includes('l'))
        .map((s) => ({ k: 's' as const, s }));
    }
    return recommendColors(
      {
        depth: skin?.depth ?? null,
        undertone: skin?.undertone ?? null,
        hairLevel: portrait?.hairLevel ?? null,
        officeOnly: office,
      },
      40,
    ).map((a) => ({ k: 'c' as const, a }));
  }, [tab, face?.shape, gender, length, texture, care, office, skin, portrait?.hairLevel]);

  const open = useCallback(
    (patch: { styleId?: string; colorId?: string }) => {
      setTry(patch);
      router.push(portrait ? '/studio' : { pathname: '/live', params: { mode: 'photo' } });
    },
    [portrait, setTry],
  );
  const openStyle = useCallback((id: string) => open({ styleId: id }), [open]);
  const openColor = useCallback((id: string) => open({ colorId: id }), [open]);
  const chooseShape = (s: FaceShape) => setFace({ shape: s, second: s, confidence: 1, manual: true });

  const header = (
    <View style={{ gap: 10, paddingBottom: 10 }}>
      <T v="display" accessibilityRole="header" style={{ paddingTop: 16 }}>
        Gợi ý
      </T>
      <T v="body" muted>
        {tab === 'style'
          ? face
            ? `Theo khuôn mặt ${SHAPE_NAMES[face.shape].toLowerCase()} của bạn`
            : 'Chọn dáng mặt hoặc chụp ảnh để app tự đo'
          : skin
            ? `Theo da ${DEPTH_NAMES[skin.depth].toLowerCase()}, ánh ${UNDERTONE_NAMES[skin.undertone].toLowerCase()}`
            : 'Chụp ảnh để app đo tông da, gợi ý sẽ sát hơn'}
      </T>
      <Segmented<Tab>
        options={[
          { key: 'style', label: 'Kiểu tóc' },
          { key: 'color', label: 'Màu tóc' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'style' ? (
        <>
          <Chips scroll>
            {SHAPES.map((s) => (
              <Chip key={s} label={SHAPE_NAMES[s]} selected={face?.shape === s} onPress={() => chooseShape(s)} />
            ))}
          </Chips>
          <Chips scroll>
            <Chip label="Nữ" selected={gender === 'f'} onPress={() => setPrefs({ gender: 'f' })} />
            <Chip label="Nam" selected={gender === 'm'} onPress={() => setPrefs({ gender: 'm' })} />
            <Chip label="Cả hai" selected={gender === 'all'} onPress={() => setPrefs({ gender: 'all' })} />
            {(Object.keys(LENGTH_NAMES) as Length[]).map((k) => (
              <Chip
                key={k}
                label={LENGTH_NAMES[k]}
                selected={length === k}
                onPress={() => setPrefs({ length: length === k ? null : k })}
              />
            ))}
            <Chip label="Dễ chăm" selected={care === 1} onPress={() => setPrefs({ care: care === 1 ? null : 1 })} />
            <Chip label="Đi làm được" selected={office} onPress={() => setOffice(!office)} />
          </Chips>
        </>
      ) : (
        <Chips scroll>
          <Chip label="Đi làm được" selected={office} onPress={() => setOffice(!office)} />
        </Chips>
      )}
    </View>
  );

  return (
    <Screen padded={false}>
      <FlashList
        data={rows}
        keyExtractor={(r) => (r.k === 's' ? r.s.style.id : r.a.color.id)}
        getItemType={(r) => r.k}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
        renderItem={({ item }) =>
          item.k === 's' ? <StyleRow s={item.s} onPress={openStyle} /> : <ColorRow a={item.a} onPress={openColor} />
        }
        ListEmptyComponent={
          <T v="body" muted center style={{ color: c.inkMuted, paddingTop: 24 }}>
            Không có kiểu nào khớp bộ lọc. Bỏ bớt lọc thử xem.
          </T>
        }
      />
    </Screen>
  );
}
