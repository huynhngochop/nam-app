/** Khung chung cho màn luyện Nghe và Đọc: chọn bài theo dạng câu, làm bài, chấm, giải thích đáp án. */
import React, { useCallback, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppBar, Banner, Button, Card, Chip, Chips, Dialog, Icon, Row, Screen, T, useTheme } from '@nam/ui';
import { isCorrect, LEVEL_VI, scoreSection, type Answers, type Question } from './assessment';
import {
  answerText,
  nextSet,
  QTYPE_TIP,
  QTYPE_VI,
  scoreSet,
  weakestType,
  type ListenSet,
  type ReadSet,
} from './practice';
import { useXuan } from './store';
import { answeredCount, QuestionView } from './test-ui';

type AnySet = ListenSet | ReadSet;

export function PracticeScreen<S extends AnySet>({
  skill,
  sets,
  exam,
  lesson,
  renderBody,
  onLeave,
}: {
  skill: 'L' | 'R';
  sets: S[];
  exam: boolean;
  lesson?: string;
  /** Phần bài nghe (nút phát) hoặc bài đọc, đặt trên câu hỏi. `checked`: đã chấm, được xem lời thoại. */
  renderBody: (set: S, checked: boolean) => ReactNode;
  onLeave?: () => void;
}) {
  const { c } = useTheme();
  const logs = useXuan((s) => s.practiceLogs);
  const [set, setSet] = useState<S>(() =>
    nextSet(sets, useXuan.getState().practiceLogs, weakestType(useXuan.getState().practiceLogs, skill)),
  );
  const [answers, setAnswers] = useState<Answers>({});
  const [checked, setChecked] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const types = useMemo(() => Array.from(new Set(sets.map((s) => s.type))), [sets]);
  const weak = useMemo(() => weakestType(logs, skill), [logs, skill]);
  const onChange = useCallback((id: string, v: string | number) => setAnswers((a) => ({ ...a, [id]: v })), []);
  const label = skill === 'L' ? 'Nghe' : 'Đọc';

  const pick = (s: S) => {
    onLeave?.();
    setSet(s);
    setAnswers({});
    setChecked(false);
  };
  const check = () => {
    setConfirm(false);
    const r = scoreSet(set.questions, answers);
    const st = useXuan.getState();
    st.logPractice({ set: set.id, skill, type: set.type, correct: r.correct, total: r.total, at: Date.now() });
    if (exam) st.patchSkill(skill, scoreSection(skill, [set], answers).band);
    if (lesson) st.markDone(lesson);
    setChecked(true);
    onLeave?.();
  };
  const result = checked ? scoreSet(set.questions, answers) : null;

  return (
    <Screen
      scroll
      footer={
        checked ? (
          <Row gap={10}>
            <Button title="Xong" variant="secondary" onPress={() => router.back()} />
            {!exam ? (
              <Button
                title="Bài tiếp"
                icon="arrow-right"
                onPress={() => pick(nextSet(sets, useXuan.getState().practiceLogs, weak))}
              />
            ) : null}
          </Row>
        ) : (
          <Button
            title="Kiểm tra đáp án"
            icon="check"
            onPress={() => (answeredCount(set.questions, answers) < set.questions.length ? setConfirm(true) : check())}
          />
        )
      }
    >
      <AppBar title={exam ? `Thi thử · ${label}` : label} onBack={() => router.back()} />
      {!exam && !checked ? (
        <Chips scroll>
          {types.map((t) => (
            <Chip
              key={t}
              label={t === weak ? `${QTYPE_VI[t]} · cần luyện` : QTYPE_VI[t]}
              selected={set.type === t}
              onPress={() => pick(sets.find((s) => s.type === t) ?? set)}
            />
          ))}
        </Chips>
      ) : null}
      <T v="caption" muted>
        {QTYPE_VI[set.type]} · {LEVEL_VI[set.level]}
      </T>
      <T v="title">{set.title}</T>
      {!exam && !checked ? <Banner text={QTYPE_TIP[set.type]} /> : null}

      {renderBody(set, checked)}

      {result ? (
        <Card variant={result.correct === result.total ? 'tint' : 'fill'}>
          <T v="headline">
            Đúng {result.correct}/{result.total} câu
          </T>
          <T v="caption" muted>
            Xem giải thích từng câu bên dưới.
          </T>
        </Card>
      ) : null}

      {set.questions.map((q, k) =>
        checked ? (
          <Explained key={q.id} q={q} n={k + 1} a={answers[q.id]} ok={c.positive} bad={c.negative} />
        ) : (
          <QuestionView key={q.id} q={q} n={k + 1} value={answers[q.id]} onChange={onChange} />
        ),
      )}

      <Dialog
        visible={confirm}
        title="Còn câu chưa làm"
        body="Câu bỏ trống được tính sai. Vẫn kiểm tra?"
        confirm="Kiểm tra"
        onConfirm={check}
        cancel="Làm tiếp"
        onCancel={() => setConfirm(false)}
      />
    </Screen>
  );
}

function Explained({
  q,
  n,
  a,
  ok,
  bad,
}: {
  q: Question;
  n: number;
  a: string | number | undefined;
  ok: string;
  bad: string;
}) {
  const right = isCorrect(q, a);
  const mine =
    a === undefined || a === ''
      ? '(bỏ trống)'
      : q.kind === 'mcq'
        ? q.options[a as number]
        : q.kind === 'tfng'
          ? answerText({ ...q, answer: a as 'T' })
          : String(a);
  return (
    <Card style={{ borderColor: right ? ok : bad }}>
      <Row gap={8} style={{ alignItems: 'flex-start' }}>
        <Icon name={right ? 'check-circle' : 'x-circle'} color={right ? ok : bad} />
        <View style={{ flex: 1, gap: 4 }}>
          <T v="body" weight="semibold">
            {n}. {q.prompt}
          </T>
          {!right ? (
            <T v="caption" color={bad}>
              Bạn chọn: {mine}
            </T>
          ) : null}
          <T v="caption" weight="semibold" color={ok}>
            Đáp án: {answerText(q)}
          </T>
          {q.explain ? <T v="caption">{q.explain}</T> : null}
        </View>
      </Row>
    </Card>
  );
}
