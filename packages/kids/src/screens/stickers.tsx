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
import { Card, KScreen, KText } from '../ui/kit';

const ICON: Record<ValueId, React.ComponentProps<typeof Feather>['name']> = {
  good: 'heart',
  self: 'trending-up',
  listen: 'headphones',
  share: 'gift',
  speak: 'message-circle',
  brave: 'sun',
};

/** Vườn giá trị: mỗi truyện đọc xong tặng sticker giá trị của truyện đó. */
export function StickersScreen() {
  const cfg = useKids();
  const { c } = cfg;
  const stickers = useKid((s) => s.stickers);
  const stars = useKid((s) => s.stars);
  const kana = useKid((s) => s.kanaDone);
  return (
    <KScreen scroll>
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
              accessibilityLabel={`${v.vi}${on ? ', đã nhận' : ', chưa nhận'}`}
              style={{
                width: '31%',
                borderRadius: 22,
                paddingVertical: 12,
                alignItems: 'center',
                gap: 6,
                backgroundColor: on ? c.card : '#F1EBDD',
                borderBottomWidth: on ? 4 : 0,
                borderBottomColor: c.line,
              }}
            >
              <View
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: 30,
                  backgroundColor: on ? c.soft : '#E2D9C6',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Feather name={on ? ICON[v.id] : 'lock'} size={28} color={on ? c.accent : '#9C8F78'} />
              </View>
              <KText v="tiny" center muted={!on}>
                {v.vi}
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
            {kana.map((k) => (
              <View
                key={k}
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 12,
                  borderWidth: 2,
                  borderColor: c.line,
                  borderStyle: 'dashed',
                  backgroundColor: '#fff',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontSize: 22, fontWeight: '800', color: c.accent }}>{k}</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}
      {stickers.length < VALUES.length ? (
        <KText v="small" muted center>
          Đọc xong một truyện của chủ đề còn khoá để mở sticker đó nhé!
        </KText>
      ) : null}
    </KScreen>
  );
}
