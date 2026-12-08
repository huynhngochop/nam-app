import React from 'react';
import { Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { useKids } from '../config';
import { useKid } from '../store';
import { HIRAGANA } from '../content';
import type { ValueId } from '../content/types';
import { VALUES } from '../logic/rules';
import { Mascot } from '../ui/art';
import { Bob } from '../ui/scene';
import { Card, KScreen, KText, SettingsGear } from '../ui/kit';

const ICON: Record<ValueId, React.ComponentProps<typeof Feather>['name']> = {
  good: 'heart',
  self: 'trending-up',
  listen: 'headphones',
  share: 'gift',
  speak: 'message-circle',
  brave: 'sun',
};

/**
 * Vườn giá trị: mỗi truyện đọc xong tặng sticker giá trị của truyện đó. Sticker chưa nhận vẫn hiện đúng hình nhưng
 * mờ đi (không dùng ổ khoá), để bé biết mình sắp nhận được gì.
 */
export function StickersScreen() {
  const cfg = useKids();
  const { c } = cfg;
  const stickers = useKid((s) => s.stickers);
  const stars = useKid((s) => s.stars);
  const kana = useKid((s) => s.kanaDone);
  return (
    <KScreen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <KText v="h1" style={{ flex: 1 }}>
          Sticker của bé
        </KText>
        <SettingsGear />
      </View>
      <Card
        bg={c.accent}
        style={{ borderBottomColor: c.accentDark, flexDirection: 'row', alignItems: 'center', gap: 14 }}
      >
        <Bob>
          <Mascot kind={cfg.mascot} size={96} />
        </Bob>
        <View style={{ flex: 1 }}>
          <KText v="small" color="#E8ECFF">
            Bé đã có
          </KText>
          <KText v="h1" color="#fff">
            {stars} ngôi sao
          </KText>
          <KText v="small" color="#E8ECFF">
            Đọc truyện, học từ và tự nói để nhận thêm sao
          </KText>
        </View>
      </Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <KText v="h2">Vườn giá trị</KText>
        <KText v="small" muted>
          {stickers.length} / {VALUES.length}
        </KText>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {VALUES.map((v) => {
          const on = stickers.includes(v.id);
          return (
            <View
              key={v.id}
              accessibilityLabel={`Sticker ${v.vi}${on ? ', đã nhận' : ', chưa nhận'}`}
              style={{
                width: '31%',
                borderRadius: 22,
                paddingVertical: 12,
                alignItems: 'center',
                gap: 6,
                backgroundColor: c.card,
                borderBottomWidth: on ? 4 : 0,
                borderBottomColor: c.line,
                borderWidth: on ? 0 : 2,
                borderColor: c.line,
                borderStyle: on ? 'solid' : 'dashed',
              }}
            >
              <View
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: 30,
                  backgroundColor: c.soft,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: on ? 1 : 0.3,
                }}
              >
                <Feather name={ICON[v.id]} size={28} color={on ? c.accent : c.muted} />
              </View>
              <KText v="tiny" center muted={!on}>
                {v.vi}
              </KText>
              <KText v="tiny" center color={on ? c.green : c.muted}>
                {on ? 'Đã nhận' : 'Chưa nhận'}
              </KText>
            </View>
          );
        })}
      </View>
      {cfg.lang === 'ja' ? (
        <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <KText v="h2">Tem chữ đã sưu tầm</KText>
            <KText v="small" muted>
              {kana.length} / {HIRAGANA.length}
            </KText>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {HIRAGANA.map(({ k }) => {
              const got = kana.includes(k);
              return (
                <View
                  key={k}
                  accessibilityLabel={`Tem ${k}${got ? ', đã sưu tầm' : ', chưa sưu tầm'}`}
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 12,
                    borderWidth: 2,
                    borderColor: got ? c.accent : c.line,
                    borderStyle: got ? 'solid' : 'dashed',
                    backgroundColor: '#fff',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text
                    style={{
                      fontSize: 22,
                      fontWeight: '800',
                      color: got ? c.accent : c.muted,
                      opacity: got ? 1 : 0.35,
                    }}
                  >
                    {k}
                  </Text>
                </View>
              );
            })}
          </View>
        </>
      ) : null}
      {stickers.length < VALUES.length ? (
        <KText v="small" muted center>
          Sticker mờ là sticker bé chưa nhận. Đọc xong một truyện của chủ đề đó là nhận được ngay!
        </KText>
      ) : null}
    </KScreen>
  );
}
