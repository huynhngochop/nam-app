import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppBar, Card, EmptyState, Row, T, Thumb, useTheme, useToast } from '@nam/ui';
import { learningOrder } from '../src/content';
import { dailyPlan } from '../src/plan';
import { itemsOf, templateItems, type StudyItem } from '../src/items';
import { maskSentence } from '../src/recall';
import { playLocal, speak, stopAudio } from '../src/audio';
import { useVoiceRecorder } from '../src/recorder';
import { previewDays, type Grade } from '../src/srs';
import { useBun } from '../src/store';
import type { Key } from '../src/i18n';
import { Btn, JpText, Lbl, Meaning, SpeakButton, StudyScreen, useT } from '../src/ui';

type Step = 1 | 2 | 3 | 4;
const STEP_KEYS: Key[] = ['step1', 'step2', 'step3', 'step4'];
const GUIDE: Record<Step, Key> = { 1: 'guide1', 2: 'guide2', 3: 'guide3', 4: 'guide4' };
const GRADES: { g: Grade; k: Key }[] = [
  { g: 1, k: 'gradeAgain' },
  { g: 2, k: 'gradeHard' },
  { g: 3, k: 'gradeGood' },
  { g: 4, k: 'gradeEasy' },
];

/**
 * 10 · Luyện nhớ câu 4 bước: Đọc theo → Điền câu → Nói lại → Chấm.
 * Học lần đầu đi đủ 4 bước; câu đang ôn bắt đầu từ bước 3. Chọn "Quên" thì câu quay lại cuối lượt.
 * Tham số: mode=review|new (theo kế hoạch hôm nay) · ids=câu1,câu2 · tpl=<văn mẫu>.
 */
export default function Recall() {
  const { c } = useTheme();
  const { L, A } = useT();
  const toast = useToast();
  const params = useLocalSearchParams<{ mode?: string; ids?: string; tpl?: string }>();
  const grade = useBun((s) => s.grade);
  const goal = useBun((s) => s.goal);

  const [queue, setQueue] = useState<StudyItem[]>(() => {
    if (params.tpl) return templateItems(String(params.tpl));
    if (params.ids) return itemsOf(String(params.ids).split(','));
    const plan = dailyPlan(learningOrder(), useBun.getState().cards, goal, Date.now());
    return itemsOf(
      params.mode === 'new' ? plan.fresh : params.mode === 'review' ? plan.reviews : [...plan.reviews, ...plan.fresh],
    );
  });
  const [idx, setIdx] = useState(0);
  const startStep = (it: StudyItem | undefined): Step =>
    (useBun.getState().cards[it?.id ?? '']?.reps ?? 0) > 0 ? 3 : 1;
  const [step, setStep] = useState<Step>(() => startStep(queue[0]));
  const [revealed, setRevealed] = useState(false);
  const rec = useVoiceRecorder();

  const item = queue[idx];
  const masked = useMemo(() => (item ? maskSentence(item.ruby) : []), [item]);

  // Vào bước 1 thì tự đọc mẫu một lần.
  useEffect(() => {
    if (item && step === 1) speak(item.path, item.reading);
  }, [item, step]);
  useEffect(() => () => stopAudio(), []);
  useEffect(() => {
    if (rec.denied) toast(L('micDenied'));
  }, [rec.denied]); // eslint-disable-line react-hooks/exhaustive-deps

  const goStep = (s: Step) => {
    rec.reset();
    setRevealed(false);
    setStep(s);
  };
  const onGrade = (g: Grade) => {
    if (!item) return;
    grade(item.id, g);
    if (g === 1) setQueue((q) => [...q, item]);
    const next = queue[idx + 1] ?? (g === 1 ? item : undefined);
    setIdx(idx + 1);
    goStep(g === 1 && next === item ? 1 : startStep(next));
  };

  if (!queue.length || !item)
    return (
      <StudyScreen>
        <AppBar title={L('recallTitle')} onBack={() => router.back()} />
        <EmptyState
          icon={queue.length ? 'check-circle' : 'coffee'}
          title={queue.length ? L('sessionDone') : L('nothingDue')}
          action={A('back')}
          onAction={() => router.back()}
        />
      </StudyScreen>
    );

  const now = Date.now();
  const card = useBun.getState().cards[item.id];
  const recBtn = (
    <Btn
      title={rec.isRecording ? A('stop') : A('record')}
      icon={rec.isRecording ? 'square' : 'mic'}
      variant={rec.isRecording ? 'danger' : 'secondary'}
      size="md"
      onPress={() => void (rec.isRecording ? rec.stop() : rec.start())}
    />
  );

  return (
    <StudyScreen
      actions={
        step < 4 ? (
          <Row gap={8}>
            <SpeakButton path={item.path} reading={item.reading} />
            <SpeakButton path={item.path} reading={item.reading} rate={0.7} />
            {recBtn}
            <View style={{ flex: 1 }}>
              <Btn title={A('next')} icon="arrow-right" size="md" full onPress={() => goStep((step + 1) as Step)} />
            </View>
          </Row>
        ) : (
          <Row gap={6}>
            {GRADES.map(({ g, k }) => {
              const d = previewDays(card, g, now);
              return (
                <View key={g} style={{ flex: 1 }}>
                  <Btn
                    title={`${L(k)}\n${d === 0 ? L('inSession') : `${d} ${L('dayUnit')}`}`}
                    variant={g === 1 ? 'danger' : g === 3 ? 'primary' : 'secondary'}
                    size="sm"
                    full
                    onPress={() => onGrade(g)}
                  />
                </View>
              );
            })}
          </Row>
        )
      }
    >
      <AppBar
        title={`${L('recallTitle')} · ${Math.min(idx + 1, queue.length)}/${queue.length}`}
        onBack={() => router.back()}
      />
      <Row gap={6}>
        {STEP_KEYS.map((k, i) => {
          const n = (i + 1) as Step;
          const on = n === step;
          return (
            <View
              key={k}
              style={{
                flex: 1,
                paddingVertical: 8,
                borderRadius: 10,
                alignItems: 'center',
                backgroundColor: on ? c.ink : n < step ? c.at : c.surface,
                borderWidth: 1,
                borderColor: on ? c.ink : c.line,
              }}
            >
              <T v="caption" color={on ? c.bg : n < step ? c.a : c.inkMuted}>
                {n} · {L(k)}
              </T>
            </View>
          );
        })}
      </Row>

      <Card>
        <T v="caption" accent>
          {L(GUIDE[step])}
        </T>
        <Row gap={12}>
          <Thumb icon={item.icon} size={52} />
          <View style={{ flex: 1 }}>
            <Meaning pair={item} v="headline" />
          </View>
        </Row>

        {step === 1 || step === 4 || revealed ? <JpText ruby={item.ruby} size={26} /> : null}
        {step === 2 && !revealed ? <JpText ruby={item.ruby} size={26} masked={masked} /> : null}
        {step === 3 && !revealed ? (
          <View
            style={{
              borderWidth: 1.5,
              borderStyle: 'dashed',
              borderColor: c.line,
              borderRadius: 12,
              padding: 18,
              alignItems: 'center',
            }}
          >
            <Lbl k="hidden" muted />
          </View>
        ) : null}
        {(step === 2 || step === 3) && !revealed ? (
          <Btn title={A('reveal')} variant="text" size="sm" onPress={() => setRevealed(true)} />
        ) : null}

        {rec.uri && !rec.isRecording ? (
          <Btn title={A('playMine')} icon="play" variant="secondary" size="sm" onPress={() => playLocal(rec.uri!)} />
        ) : null}
        {step === 4 ? <View style={{ alignSelf: 'flex-start' }}>{recBtn}</View> : null}
      </Card>
    </StudyScreen>
  );
}
