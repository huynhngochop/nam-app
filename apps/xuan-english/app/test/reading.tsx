import React, { useCallback, useState } from 'react';
import { router } from 'expo-router';
import { AppBar, Button, Card, Dialog, Row, Screen, StepBar, T } from '@nam/ui';
import { LEVEL_VI, READING, scoreSection, type Answers } from '../../src/assessment';
import { useXuan } from '../../src/store';
import { answeredCount, QuestionView } from '../../src/test-ui';

/** Phần Đọc: 3 bài dễ → khó, câu hỏi ngay dưới bài đọc. */
export default function ReadingTest() {
  const patchTest = useXuan((s) => s.patchTest);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [confirm, setConfirm] = useState(false);

  const part = READING[i];
  const last = i === READING.length - 1;
  const offset = READING.slice(0, i).reduce((n, p) => n + p.questions.length, 0);
  const onChange = useCallback((id: string, v: string | number) => setAnswers((a) => ({ ...a, [id]: v })), []);

  const finish = () => {
    patchTest({ R: scoreSection('R', READING, answers) });
    router.replace('/test');
  };
  const goNext = () => {
    if (last) {
      const all = READING.flatMap((p) => p.questions);
      if (answeredCount(all, answers) < all.length) return setConfirm(true);
      return finish();
    }
    setI(i + 1);
  };

  return (
    <Screen
      scroll
      footer={
        <Row gap={10}>
          {i > 0 ? <Button title="Bài trước" variant="secondary" onPress={() => setI(i - 1)} /> : null}
          <Button title={last ? 'Nộp bài' : 'Bài tiếp'} icon={last ? 'check' : 'arrow-right'} onPress={goNext} />
        </Row>
      }
    >
      <AppBar title="Đọc" onBack={() => router.back()} />
      <StepBar count={READING.length} index={i} />
      <T v="caption" muted>
        Bài {i + 1}/{READING.length} · {LEVEL_VI[part.level]}
      </T>
      <T v="title">{part.title}</T>
      <Card variant="fill">
        <T v="body" style={{ lineHeight: 24 }}>
          {part.text}
        </T>
      </Card>
      {part.questions.some((q) => q.kind === 'tfng') ? (
        <T v="caption" muted>
          True: đúng với bài · False: trái với bài · Not Given: bài không nói tới.
        </T>
      ) : null}
      {part.questions.map((q, k) => (
        <QuestionView key={q.id} q={q} n={offset + k + 1} value={answers[q.id]} onChange={onChange} />
      ))}
      <Dialog
        visible={confirm}
        title="Còn câu chưa làm"
        body="Câu bỏ trống được tính sai. Vẫn nộp bài?"
        confirm="Nộp bài"
        onConfirm={() => {
          setConfirm(false);
          finish();
        }}
        cancel="Làm tiếp"
        onCancel={() => setConfirm(false)}
      />
    </Screen>
  );
}
