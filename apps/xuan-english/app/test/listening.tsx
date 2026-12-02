import React, { useCallback, useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import { AppBar, Button, Card, Dialog, Row, Screen, StepBar, T } from '@nam/ui';
import { LEVEL_VI, LISTENING, scoreSection, type Answers } from '../../src/assessment';
import { useXuan } from '../../src/store';
import { answeredCount, QuestionView } from '../../src/test-ui';
import { speakScript } from '../../src/voice';

const MAX_PLAYS = 2;

/** Phần Nghe: 3 đoạn dễ → khó. Đọc bằng giọng có sẵn trong máy, mỗi đoạn nghe tối đa 2 lần. */
export default function ListeningTest() {
  const accent = useXuan((s) => s.settings.accent);
  const patchTest = useXuan((s) => s.patchTest);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [plays, setPlays] = useState<number[]>(() => LISTENING.map(() => 0));
  const [playing, setPlaying] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const stop = useRef<(() => void) | null>(null);

  const part = LISTENING[i];
  const last = i === LISTENING.length - 1;
  const left = MAX_PLAYS - plays[i];
  const offset = LISTENING.slice(0, i).reduce((n, p) => n + p.questions.length, 0);

  const halt = useCallback(() => {
    stop.current?.();
    stop.current = null;
    setPlaying(false);
  }, []);
  useEffect(() => halt, [halt]);

  const play = () => {
    if (playing) return halt();
    if (left <= 0) return;
    setPlays((p) => p.map((n, k) => (k === i ? n + 1 : n)));
    setPlaying(true);
    stop.current = speakScript(part.script, accent, () => setPlaying(false));
  };
  const onChange = useCallback((id: string, v: string | number) => setAnswers((a) => ({ ...a, [id]: v })), []);

  const finish = () => {
    halt();
    patchTest({ L: scoreSection('L', LISTENING, answers) });
    router.replace('/test');
  };
  const goNext = () => {
    halt();
    if (last) {
      const all = LISTENING.flatMap((p) => p.questions);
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
          {i > 0 ? (
            <Button
              title="Đoạn trước"
              variant="secondary"
              onPress={() => {
                halt();
                setI(i - 1);
              }}
            />
          ) : null}
          <Button title={last ? 'Nộp bài' : 'Đoạn tiếp'} icon={last ? 'check' : 'arrow-right'} onPress={goNext} />
        </Row>
      }
    >
      <AppBar
        title="Nghe"
        onBack={() => {
          halt();
          router.back();
        }}
      />
      <StepBar count={LISTENING.length} index={i} />
      <T v="caption" muted>
        Đoạn {i + 1}/{LISTENING.length} · {LEVEL_VI[part.level]}
      </T>
      <T v="title">{part.title}</T>
      <T v="body" muted>
        {part.intro} Đọc câu hỏi trước rồi bấm nghe.
      </T>
      <Card variant="fill">
        <Button
          title={playing ? 'Dừng' : left > 0 ? `Nghe đoạn này · còn ${left} lần` : 'Đã hết lượt nghe'}
          icon={playing ? 'pause' : 'play'}
          variant={playing ? 'secondary' : 'primary'}
          disabled={!playing && left <= 0}
          onPress={play}
        />
      </Card>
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
