import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { AppBar, Card, Row, StepBar, T, Thumb, useTheme } from '@nam/ui';
import { audioPath, sentence, words } from '../src/content';
import { readingOf } from '../src/ruby';
import { previewDays, type Grade } from '../src/srs';
import { useBun } from '../src/store';
import { pick, type Key } from '../src/i18n';
import { sentenceItem } from '../src/items';
import { Btn, JpText, Meaning, SpeakButton, StudyScreen, useT } from '../src/ui';

const GRADES: { g: Grade; k: Key }[] = [
  { g: 1, k: 'gradeAgain' },
  { g: 2, k: 'gradeHard' },
  { g: 3, k: 'gradeGood' },
  { g: 4, k: 'gradeEasy' },
];

/** 8 · Từ vựng: thẻ có hình, chạm để lật, câu ví dụ có giọng đọc, chấm mức nhớ (thẻ ôn riêng "w:<id>"). */
export default function Vocab() {
  const { c } = useTheme();
  const { lang, L, A } = useT();
  const cards = useBun((s) => s.cards);
  const grade = useBun((s) => s.grade);
  // Thẻ chưa học hoặc đến hạn sớm nhất lên trước. Chỉ xếp một lần khi mở màn, không xếp lại sau mỗi lần chấm.
  const deck = useMemo(() => {
    const due = (id: string) => cards[`w:${id}`]?.due ?? 0;
    return [...words()].sort((a, b) => due(a.id) - due(b.id));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const w = deck[idx % deck.length];
  const ex = sentence(w.example);
  const exItem = sentenceItem(w.example);
  const now = Date.now();

  const onGrade = (g: Grade) => {
    grade(`w:${w.id}`, g);
    setFlipped(false);
    setIdx(idx + 1);
  };

  return (
    <StudyScreen
      actions={
        flipped ? (
          <Row gap={6}>
            {GRADES.map(({ g, k }) => {
              const d = previewDays(cards[`w:${w.id}`], g, now);
              return (
                <View key={g} style={{ flex: 1 }}>
                  <Btn
                    title={`${L(k)} · ${d === 0 ? L('inSession') : `${d} ${L('dayUnit')}`}`}
                    variant={g === 3 ? 'primary' : g === 1 ? 'danger' : 'secondary'}
                    size="sm"
                    full
                    onPress={() => onGrade(g)}
                  />
                </View>
              );
            })}
          </Row>
        ) : (
          <Btn title={A('reveal')} full onPress={() => setFlipped(true)} />
        )
      }
    >
      <AppBar
        title={L('vocab')}
        onBack={() => router.back()}
        right={<T v="caption" muted>{`${(idx % deck.length) + 1}/${deck.length}`}</T>}
      />
      <StepBar count={Math.min(deck.length, 20)} index={idx % Math.min(deck.length, 20)} />
      <Pressable onPress={() => setFlipped(!flipped)} accessibilityRole="button" accessibilityHint={A('reveal')}>
        <Card>
          <View
            style={{
              height: 150,
              borderRadius: 14,
              backgroundColor: c.at,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Thumb icon={exItem?.icon ?? 'book'} size={80} bg="transparent" />
          </View>
          <Row gap={12}>
            <View style={{ flex: 1 }}>
              <JpText ruby={w.ruby} size={34} />
            </View>
            <SpeakButton path={audioPath('word', w.id)} reading={readingOf(w.ruby)} />
          </Row>
          {flipped ? (
            <View style={{ gap: 10 }}>
              <Meaning pair={w} v="title" />
              {w.tip ? (
                <Card variant="tint">
                  <T v="caption">{w.tip}</T>
                </Card>
              ) : null}
              {ex && exItem ? (
                <View style={{ gap: 6 }}>
                  <JpText ruby={ex.ruby} size={18} />
                  <T v="caption" muted>
                    {pick(lang, ex)}
                  </T>
                  <Row gap={8}>
                    <SpeakButton path={exItem.path} reading={exItem.reading} />
                    <SpeakButton path={exItem.path} reading={exItem.reading} rate={0.7} />
                  </Row>
                </View>
              ) : null}
            </View>
          ) : (
            <T v="caption" muted>
              {L('reveal')}
            </T>
          )}
        </Card>
      </Pressable>
    </StudyScreen>
  );
}
