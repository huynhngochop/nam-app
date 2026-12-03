import React, { memo, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { AppBar, Segmented, T, useTheme, useToast } from '@nam/ui';
import { kanaBasic, kanaVoiced, type KanaCell } from '../src/kana';
import { audioPath, kanjiList, type Kanji } from '../src/content';
import { speak } from '../src/audio';
import { StudyScreen, useT } from '../src/ui';

type Tab = 'hira' | 'kata' | 'kanji';

const KanjiRow = memo(function KanjiRow({ k }: { k: Kanji }) {
  const { c } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 14,
        alignItems: 'center',
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderColor: c.line,
      }}
    >
      <Text style={{ fontSize: 34, color: c.ink, width: 44, textAlign: 'center' }}>{k.ch}</Text>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="headline">
          {k.hv} · {k.vi}
        </T>
        <T v="caption" muted>
          On: {k.on} · Kun: {k.kun || '—'}
        </T>
      </View>
    </View>
  );
});

/** 6 · Bảng chữ cái: chạm chữ để nghe. Kanji N5 kèm âm On, Kun và Hán Việt. */
export default function Kana() {
  const { c } = useTheme();
  const { L } = useT();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('hira');
  const [voiced, setVoiced] = useState(false);
  const cells = useMemo(() => (tab === 'kanji' ? [] : voiced ? kanaVoiced(tab) : kanaBasic(tab)), [tab, voiced]);

  const hear = (cell: KanaCell) => {
    if (!cell.ch) return;
    if (!speak(audioPath('kana', cell.ro), cell.ch)) toast(`${cell.ch} · ${cell.ro}`);
  };

  const header = (
    <>
      <AppBar title={L('alphabet')} onBack={() => router.back()} />
      <Segmented<Tab>
        options={[
          { key: 'hira', label: 'Hiragana' },
          { key: 'kata', label: 'Katakana' },
          { key: 'kanji', label: 'Kanji N5' },
        ]}
        value={tab}
        onChange={setTab}
      />
    </>
  );

  if (tab === 'kanji')
    return (
      <StudyScreen scroll={false}>
        {header}
        <View style={{ flex: 1 }}>
          <FlashList data={kanjiList()} keyExtractor={(k) => k.ch} renderItem={({ item }) => <KanjiRow k={item} />} />
        </View>
      </StudyScreen>
    );

  return (
    <StudyScreen>
      {header}
      <Segmented<'basic' | 'voiced'>
        options={[
          { key: 'basic', label: tab === 'hira' ? 'あ い う' : 'ア イ ウ' },
          { key: 'voiced', label: tab === 'hira' ? 'が ぱ' : 'ガ パ' },
        ]}
        value={voiced ? 'voiced' : 'basic'}
        onChange={(v) => setVoiced(v === 'voiced')}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 }}>
        {cells.map((cell, i) => (
          <View key={`${tab}-${i}`} style={{ width: '20%', padding: 3 }}>
            <Pressable
              onPress={() => hear(cell)}
              disabled={!cell.ch}
              accessibilityRole="button"
              accessibilityLabel={cell.ch ? `${cell.ch} ${cell.ro}` : undefined}
              style={({ pressed }) => ({
                height: 58,
                borderRadius: 10,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: cell.ch ? (pressed ? c.at : c.surface) : 'transparent',
                borderWidth: cell.ch ? 1 : 0,
                borderColor: c.line,
              })}
            >
              <Text style={{ fontSize: 22, color: c.ink }}>{cell.ch}</Text>
              <T v="caption" muted>
                {cell.ro}
              </T>
            </Pressable>
          </View>
        ))}
      </View>
    </StudyScreen>
  );
}
