import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Card, EmptyState, Icon, IconButton, ProgressBar, Row, Screen, T, useTheme } from '@nam/ui';
import { useXuan } from '../../src/store';
import { GRAMMAR, grammarById } from '../../src/grammar';

/** 22 · Luyện ngữ pháp: chọn đáp án → biết ngay đúng/sai và vì sao. Màn đang làm bài: không quảng cáo. */
export default function GrammarQuiz() {
  const { c } = useTheme();
  const p = useLocalSearchParams<{ id?: string; lesson?: string }>();
  const l = grammarById(p.id ?? '') ?? GRAMMAR[0];
  const setGrammarDone = useXuan((s) => s.setGrammarDone);
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const q = l.quiz[i];

  if (!q) {
    const score = right / l.quiz.length;
    return (
      <Screen>
        <EmptyState
          icon={score >= 0.8 ? 'award' : 'repeat'}
          title={`Đúng ${right}/${l.quiz.length} câu`}
          body={
            score >= 0.8
              ? 'Tốt lắm. Cấu trúc này sẽ được gài lại khi bạn nói và viết.'
              : 'Nên làm lại một lần nữa vào ngày mai.'
          }
          action="Xong"
          onAction={() => {
            setGrammarDone(l.id, score);
            if (p.lesson) useXuan.getState().markDone(p.lesson);
            router.back();
          }}
        />
      </Screen>
    );
  }

  const answered = pick !== null;
  const ok = pick === q.answer;
  const choose = (k: number) => {
    if (answered) return;
    setPick(k);
    if (k === q.answer) setRight((n) => n + 1);
  };

  return (
    <Screen
      scroll
      footer={
        <Button
          title={i === l.quiz.length - 1 ? 'Xem kết quả' : 'Câu tiếp'}
          disabled={!answered}
          onPress={() => {
            setPick(null);
            setI(i + 1);
          }}
        />
      }
    >
      <Row gap={12} style={{ marginTop: 8 }}>
        <IconButton icon="x" label="Đóng" onPress={() => router.back()} />
        <View style={{ flex: 1 }}>
          <ProgressBar value={i / l.quiz.length} />
        </View>
        <T v="caption" weight="semibold" muted>
          {i + 1}/{l.quiz.length}
        </T>
      </Row>
      <T v="caption" muted>
        {l.title.toUpperCase()}
      </T>
      <Card>
        <T v="title">{q.q}</T>
      </Card>
      {q.options.map((o, k) => {
        const isRight = answered && k === q.answer;
        const isWrong = answered && k === pick && !ok;
        return (
          <Pressable
            key={k}
            accessibilityRole="button"
            accessibilityState={{ selected: pick === k }}
            onPress={() => choose(k)}
            style={{
              minHeight: 56,
              borderRadius: 14,
              borderWidth: isRight || isWrong ? 2 : 1,
              borderColor: isRight ? c.positive : isWrong ? c.negative : c.line,
              backgroundColor: c.surface,
              paddingHorizontal: 14,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <T v="body" weight={isRight ? 'semibold' : undefined} style={{ flex: 1 }}>
              {o}
            </T>
            {isRight ? <Icon name="check" color={c.positive} /> : isWrong ? <Icon name="x" color={c.negative} /> : null}
          </Pressable>
        );
      })}
      {answered ? (
        <Card variant={ok ? 'tint' : 'danger'}>
          <T v="headline" color={ok ? c.positive : c.negative}>
            {ok ? 'Đúng rồi' : 'Chưa đúng'}
          </T>
          <T v="body">{q.why}</T>
        </Card>
      ) : null}
    </Screen>
  );
}
