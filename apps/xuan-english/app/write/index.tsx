import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import {
  AppBar,
  Banner,
  BarChart,
  Button,
  Card,
  Chip,
  Chips,
  Icon,
  Row,
  Screen,
  Segmented,
  T,
  TextField,
  useTheme,
} from '@nam/ui';
import { ApiError, assessWriting, serverEnabled } from '../../src/api';
import { wordCount } from '../../src/assessment';
import { useXuan } from '../../src/store';
import { currentStep, nextTask, STEPS, TASK_SPEC, taskById, TASK1, TASK2, type WritingTask } from '../../src/writing';

const mmss = (s: number) =>
  `${s < 0 ? '-' : ''}${Math.floor(Math.abs(s) / 60)}:${String(Math.abs(s) % 60).padStart(2, '0')}`;

/**
 * 23 · Viết Task 1 & Task 2: đồng hồ, đếm từ, khung từng đoạn (tắt khi thi thử), tự lưu nháp → AI chấm.
 * Màn đang làm bài: không quảng cáo.
 */
export default function Write() {
  useKeepAwake();
  const { c } = useTheme();
  const p = useLocalSearchParams<{ id?: string; lesson?: string; exam?: string; short?: string }>();
  const exam = p.exam === '1';
  const short = p.short === '1';
  const writings = useXuan((s) => s.writings);
  const authed = useXuan((s) => !!s.auth);
  const target = useXuan((s) => s.goal?.target ?? 7);
  const ai = serverEnabled() && authed;

  const [task, setTask] = useState<WritingTask>(
    () => taskById(p.id ?? '') ?? nextTask(useXuan.getState().writings.map((w) => w.taskId)),
  );
  const [text, setText] = useState(() => useXuan.getState().drafts[task.id] ?? '');
  const [secs, setSecs] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const spec = TASK_SPEC[task.task];
  const words = wordCount(text);
  const step = currentStep(text, task.task);
  const minWords = 40;

  // đồng hồ chạy khi bắt đầu gõ
  const started = text.length > 0;
  useEffect(() => {
    if (!started) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [started]);

  // tự lưu nháp mỗi 10 giây (không ghi kho mỗi lần gõ phím)
  const latest = useRef(text);
  latest.current = text;
  useEffect(() => {
    const t = setInterval(() => useXuan.getState().setDraft(task.id, latest.current), 10_000);
    return () => {
      clearInterval(t);
      if (latest.current) useXuan.getState().setDraft(task.id, latest.current);
    };
  }, [task.id]);

  const switchTask = (n: 1 | 2) => {
    if (n === task.task) return;
    useXuan.getState().setDraft(task.id, text);
    const done = writings.map((w) => w.taskId);
    const list = n === 1 ? TASK1 : TASK2;
    const t = list.find((x) => !done.includes(x.id)) ?? list[0];
    setTask(t);
    setText(useXuan.getState().drafts[t.id] ?? '');
    setSecs(0);
  };

  const data = useMemo(
    () => (task.task === 1 ? task.series.map((d) => `${d.label}: ${d.value} ${task.unit}`).join('; ') : undefined),
    [task],
  );

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      const scores = await assessWriting(task.text, text, { task: task.task, target, data });
      const id = `w-${Date.now()}`;
      const st = useXuan.getState();
      st.saveWriting({ id, taskId: task.id, task: task.task, text, scores, at: Date.now() });
      if (exam) st.patchSkill('W', scores.overall);
      if (p.lesson) st.markDone(p.lesson);
      router.replace({ pathname: '/write/review', params: { id } });
    } catch (e) {
      setErr(e instanceof ApiError ? e.messageVi : 'Chưa chấm được, thử lại nhé.');
    } finally {
      setBusy(false);
    }
  };

  const left = spec.minutes * 60 - secs;
  return (
    <Screen
      scroll
      footer={
        <Button
          title={words < minWords ? `Cần ít nhất ${minWords} từ để chấm` : 'Nộp để AI chấm'}
          icon="send"
          loading={busy}
          disabled={!ai || busy || words < minWords}
          onPress={submit}
        />
      }
    >
      <AppBar
        title={exam ? 'Thi thử · Viết' : 'Viết'}
        onBack={() => router.back()}
        right={
          <T v="headline" color={left < 0 ? c.negative : c.a2}>
            {exam ? mmss(left) : mmss(secs)}
          </T>
        }
      />
      {!ai ? <Banner text="Chấm bài viết cần kết nối mạng và đăng nhập. Bài nháp vẫn được lưu trên máy." /> : null}
      {!exam ? (
        <Segmented
          options={[
            { key: '1', label: `Task 1 · ${TASK_SPEC[1].minutes}'` },
            { key: '2', label: `Task 2 · ${TASK_SPEC[2].minutes}'` },
          ]}
          value={String(task.task) as '1' | '2'}
          onChange={(k) => switchTask(k === '1' ? 1 : 2)}
        />
      ) : null}

      <Card variant="fill">
        <T v="caption" muted>
          ĐỀ · {task.task === 1 ? 'Task 1' : `Task 2 · ${task.type}`} · {task.title}
        </T>
        <T v="body">{task.text}</T>
        {task.task === 1 ? (
          <View style={{ gap: 4 }}>
            <BarChart data={task.series} height={120} format={(v) => `${v} ${task.unit}`} />
            <T v="caption" muted>
              Đơn vị: {task.unit} · chạm cột để xem số
            </T>
          </View>
        ) : null}
      </Card>

      <Chips scroll>
        {STEPS[task.task].map((s, k) => (
          <Chip key={s.key} label={k < step ? `${s.label} ✓` : s.label} selected={k === step} />
        ))}
      </Chips>

      <TextField
        multiline
        value={text}
        onChangeText={setText}
        placeholder={
          short
            ? 'Viết vài câu tiếng Anh về đề này. Viết tới đâu chấm tới đó.'
            : 'Viết bài của bạn… (cách một dòng trống giữa các đoạn)'
        }
        autoCapitalize="sentences"
        style={{ minHeight: 260, textAlignVertical: 'top' }}
        accessibilityLabel="Bài viết"
      />

      {!exam ? (
        <Card variant="tint">
          <Row gap={8} style={{ alignItems: 'flex-start' }}>
            <Icon name="zap" size={18} color={c.a} />
            <T v="caption" style={{ flex: 1 }}>
              {STEPS[task.task][step].label}: {STEPS[task.task][step].frame}
            </T>
          </Row>
        </Card>
      ) : null}

      <Row between>
        <T v="caption" muted={words >= spec.words} accent={words < spec.words}>
          {words} / {spec.words} từ
        </T>
        <T v="caption" muted>
          Tự lưu nháp mỗi 10 giây
        </T>
      </Row>
      {err ? <Banner tone="negative" text={err} /> : null}
    </Screen>
  );
}
