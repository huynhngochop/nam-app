import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Chip, Chips, Icon, Row, Screen, StepDots, T, useTheme } from '@nam/ui';
import { useHair } from '../src/store';
import { LENGTH_NAMES, STYLES, TEXTURE_NAMES, type Gender, type Length, type Texture } from '../src/data/styles';
import { COLORS } from '../src/data/colors';

const PAGES = [
  {
    icon: 'scissors' as const,
    title: 'Thử tóc trước khi cắt',
    body: `Chụp một tấm ảnh, ướm ${STYLES.length} kiểu tóc 3D và ${COLORS.length} màu nhuộm ngay trên máy. Muốn ảnh giống thật, bấm Ảnh như thật.`,
  },
  {
    icon: 'lock' as const,
    title: 'Ảnh không rời khỏi máy',
    body: 'Nhận diện khuôn mặt và tách tóc chạy trên điện thoại, không cần mạng. Chỉ khi bạn bấm Ảnh như thật (AI) thì ảnh mới được gửi đi, và app sẽ hỏi trước.',
  },
  {
    icon: 'smile' as const,
    title: 'Gợi ý theo khuôn mặt',
    body: 'App đo dáng mặt và tông da để gợi ý kiểu và màu hợp với bạn. Bạn luôn sửa lại được nếu thấy chưa đúng.',
  },
];

/** Giới thiệu lần đầu: 3 trang ngắn rồi chọn Nam / Nữ / Cả hai và độ dài mong muốn. Bỏ qua được. */
export default function Onboarding() {
  const { c } = useTheme();
  const finish = useHair((s) => s.finishOnboarding);
  const [page, setPage] = useState(0);
  const [gender, setGender] = useState<Gender | 'all'>('f');
  const [length, setLength] = useState<Length | null>(null);
  const [texture, setTexture] = useState<Texture | null>(null);
  const done = (skip = false) => {
    finish(skip ? { gender: 'all', length: null, texture: null } : { gender, length, texture });
    router.replace('/(tabs)/try');
  };
  const last = page === PAGES.length;
  return (
    <Screen
      scroll
      footer={
        <View style={{ gap: 8 }}>
          <Button title={last ? 'Bắt đầu' : 'Tiếp'} full onPress={() => (last ? done() : setPage(page + 1))} />
          <Button title="Bỏ qua" variant="text" full onPress={() => done(true)} />
        </View>
      }
    >
      <View style={{ alignItems: 'center', paddingTop: 24 }}>
        <StepDots count={PAGES.length + 1} index={page} />
      </View>
      {!last ? (
        <View style={{ alignItems: 'center', gap: 16, paddingTop: 32 }}>
          <View
            style={{
              width: 120,
              height: 120,
              borderRadius: 60,
              backgroundColor: c.at,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name={PAGES[page].icon} size={48} color={c.a} />
          </View>
          <T v="display" center accessibilityRole="header">
            {PAGES[page].title}
          </T>
          <T v="body" center muted>
            {PAGES[page].body}
          </T>
        </View>
      ) : (
        <View style={{ gap: 16, paddingTop: 16 }}>
          <T v="display" accessibilityRole="header">
            Bạn muốn xem kiểu tóc nào?
          </T>
          <Chips>
            <Chip label="Nữ" selected={gender === 'f'} onPress={() => setGender('f')} />
            <Chip label="Nam" selected={gender === 'm'} onPress={() => setGender('m')} />
            <Chip label="Cả hai" selected={gender === 'all'} onPress={() => setGender('all')} />
          </Chips>
          <T v="headline">Độ dài mong muốn</T>
          <Row wrap gap={8}>
            {(Object.keys(LENGTH_NAMES) as Length[]).map((k) => (
              <Chip
                key={k}
                label={LENGTH_NAMES[k]}
                selected={length === k}
                onPress={() => setLength(length === k ? null : k)}
              />
            ))}
          </Row>
          <T v="headline">Tóc bạn đang là</T>
          <Row wrap gap={8}>
            {(Object.keys(TEXTURE_NAMES) as Texture[]).map((k) => (
              <Chip
                key={k}
                label={TEXTURE_NAMES[k]}
                selected={texture === k}
                onPress={() => setTexture(texture === k ? null : k)}
              />
            ))}
          </Row>
          <T v="caption" muted>
            Đổi lại bất cứ lúc nào trong tab Gợi ý.
          </T>
        </View>
      )}
    </Screen>
  );
}
