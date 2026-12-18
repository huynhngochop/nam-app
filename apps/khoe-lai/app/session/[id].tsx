import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Share, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Icon,
  IconButton,
  Row,
  Screen,
  Sheet,
  T,
  radius,
  useTheme,
  useToast,
} from '@nam/ui';
import { conditionById } from '../../src/data/conditions';
import { exerciseById } from '../../src/data/exercises';
import { NOTES } from '../../src/data/tips';
import { programOf } from '../../src/lib/program';
import { useKL } from '../../src/store';
import { useDoneToday, useHighPainToday } from '../../src/hooks';
import { track } from '@nam/core';
import { PHASE_LABEL, PoseFigure, usePhase, useReduceMotion } from '../../src/figures';
import { Ring, Title } from '../../src/look';
import { FolkSeal, Note, SourceLine } from '../../src/components';
import { speak, stopSpeaking } from '../../src/voice';
import { openYouTube } from '../../src/links';
import { BottomAd } from '../../src/adSlots';

/** Một lần động tác (bài đếm số lần) kéo dài khoảng 4 giây. */
const REP_MS = 4000;

/** Màn đang tập: từng bài của giai đoạn hiện tại, đếm lần hoặc đếm giờ, giọng đọc, báo đau. */
export default function Session() {
  useKeepAwake();
  const { c, scheme } = useTheme();
  const { width } = useWindowDimensions();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const cond = conditionById(String(id));
  const stageIndex = useKL((s) => (s.conditionId === id ? s.stage : 0));
  const skipped = useKL((s) => s.skipped);
  const voiceOn = useKL((s) => s.voice);
  const bigText = useKL((s) => s.bigText);
  const skip = useKL((s) => s.skip);
  const logSession = useKL((s) => s.logSession);
  const setPainAfter = useKL((s) => s.setPainAfter);
  const highPain = useHighPainToday();
  const doneToday = useDoneToday(String(id));
  const [after, setAfter] = useState<number | null>(null);
  const list = useMemo(() => {
    if (!cond) return [];
    // Đau nhiều hôm nay: chỉ bài nhẹ của giai đoạn 1.
    const st = programOf(cond)[highPain ? 0 : Math.min(stageIndex, 3)];
    return st.exercises.map((e) => exerciseById(e)).filter((e) => !!e && !skipped.includes(e.id)) as NonNullable<
      ReturnType<typeof exerciseById>
    >[];
  }, [cond, stageIndex, skipped, highPain]);
  // Tập tiếp từ bài đang dở hôm nay (không bắt làm lại từ đầu).
  const [idx, setIdx] = useState(() => (doneToday > 0 && doneToday < list.length ? doneToday : 0));
  const [count, setCount] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [painOpen, setPainOpen] = useState(false);
  const [finished, setFinished] = useState(false);
  const logged = useRef(false);
  const ex = list[Math.min(idx, Math.max(list.length - 1, 0))];
  const target = ex ? (ex.reps > 0 ? ex.reps : Math.max(20, Math.min(ex.minutes * 60, 180))) : 0;

  // Đọc tên và các bước khi chuyển bài.
  useEffect(() => {
    if (ex && voiceOn && !finished) void speak(`${ex.name}. ${ex.steps.join(' ')}`);
    return stopSpeaking;
  }, [ex, voiceOn, finished]);

  // Nhịp hình động; bài đếm số lần: mỗi lần quay về tư thế đầu (hết pha "Về chậm") là xong một lần.
  const reduce = useReduceMotion();
  const running = playing && !finished && !painOpen;
  const ph = usePhase(running && !reduce);
  const prevStep = useRef(ph.step);
  useEffect(() => {
    if (ex?.reps && running && prevStep.current === 've' && ph.step === 'nghi')
      setCount((n) => Math.min(n + 1, target));
    prevStep.current = ph.step;
  }, [ph.step, ex, running, target]);
  // Bài theo thời gian (và khi bật Giảm chuyển động): đếm theo giây / theo nhịp 4 giây.
  useEffect(() => {
    if (!ex || !running) return;
    if (ex.reps > 0 && !reduce) return;
    const t = setInterval(() => setCount((n) => Math.min(n + 1, target)), ex.reps > 0 ? REP_MS : 1000);
    return () => clearInterval(t);
  }, [ex, running, reduce, target]);

  const finish = (done: number) => {
    if (!cond || logged.current) return;
    logged.current = true;
    logSession({ conditionId: cond.id, stage: highPain ? 0 : stageIndex, done, total: list.length });
    track('session_finished', { condition: cond.id, done, total: list.length });
    setFinished(true);
  };
  const next = () => {
    setCount(0);
    if (idx + 1 >= list.length) finish(list.length);
    else setIdx(idx + 1);
  };
  const prev = () => {
    setCount(0);
    setIdx(Math.max(0, idx - 1));
  };

  if (!cond || !list.length)
    return (
      <Screen>
        <EmptyState
          icon="activity"
          title="Chưa có bài để tập"
          body="Chọn một bệnh trong danh mục để bắt đầu."
          action="Về Hôm nay"
          onAction={() => router.replace('/(tabs)/today')}
        />
      </Screen>
    );

  if (finished)
    return (
      <Screen scroll footer={<Button title="Về Hôm nay" onPress={() => router.replace('/(tabs)/today')} />}>
        <EmptyState
          icon="check-circle"
          title="Xong buổi tập hôm nay"
          body="Cơ thể nhớ những gì bạn tập đều đặn. Hẹn bạn ngày mai."
        />
        <Card>
          <T v="headline">Sau khi tập, bạn đau mức nào?</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {Array.from({ length: 11 }, (_, n) => (
              <Pressable
                key={n}
                onPress={() => {
                  setAfter(n);
                  setPainAfter(n);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Mức đau ${n}`}
                accessibilityState={{ selected: after === n }}
                style={{
                  width: 48,
                  height: 44,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: after === n ? c.a : c.line,
                  backgroundColor: after === n ? c.a : c.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <T v="headline" color={after === n ? c.onAccent : c.ink}>
                  {n}
                </T>
              </Pressable>
            ))}
          </View>
          {after !== null && after >= 7 ? (
            <T v="caption" color={c.negative} weight="semibold">
              Đau nhiều sau khi tập: nghỉ một ngày. Nếu không đỡ hoặc tê lan thêm, hãy đi khám.
            </T>
          ) : after !== null ? (
            <T v="caption" muted>
              Đã ghi. Xem thay đổi ở tab Tiến độ.
            </T>
          ) : null}
        </Card>
        <Button
          title="Rủ người thân cùng tập"
          icon="share-2"
          variant="secondary"
          onPress={() => {
            track('share_app', { from: 'session_done' });
            Share.share({
              message: `Mình đang tập "${cond.name}" mỗi ngày 15 phút với app Khỏe Lại (miễn phí). Bạn thử cùng tập nhé!`,
            }).catch(() => {});
          }}
        />
      </Screen>
    );

  const reps = ex.reps > 0;
  const nextEx = list[idx + 1];
  const stepOn = ph.step === 'nghi' ? 0 : ph.step === 've' ? ex.steps.length - 1 : Math.min(1, ex.steps.length - 1);
  const phaseCol = ph.step === 'giu' ? '#b54708' : ph.step === 've' ? '#2f5b6b' : c.a;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 16 }}>
        {/* Sân khấu: hình động to, tràn ngang, nền dải màu. */}
        <View style={{ paddingTop: insets.top }}>
          <View
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: 0,
              height: insets.top + 8,
              backgroundColor: '#eef3e4',
            }}
          />
          <PoseFigure id={ex.id} size={width} animate stage phase={running ? ph : undefined} playing={running} />
          <Row gap={10} style={{ position: 'absolute', top: insets.top + 6, left: 12, right: 12 }}>
            <Pressable
              onPress={() => {
                finish(idx);
                router.back();
              }}
              accessibilityRole="button"
              accessibilityLabel="Thoát buổi tập"
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: c.surface,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="x" color={c.ink} />
            </Pressable>
            <View
              style={{ flex: 1, flexDirection: 'row', gap: 4 }}
              accessibilityLabel={`Bài ${idx + 1} trên ${list.length}`}
            >
              {list.map((e, i) => (
                <View
                  key={e.id}
                  style={{
                    flex: 1,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: i < idx ? c.a : i === idx ? c.a2 : 'rgba(43,29,20,0.15)',
                  }}
                />
              ))}
            </View>
            <View style={{ backgroundColor: c.surface, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
              <T v="caption" weight="bold">
                {idx + 1}/{list.length}
              </T>
            </View>
          </Row>
          <View
            style={{
              position: 'absolute',
              left: 16,
              bottom: 14,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              backgroundColor: c.surface,
              borderRadius: 999,
              paddingLeft: 8,
              paddingRight: 14,
              paddingVertical: 6,
            }}
            accessibilityLiveRegion="polite"
          >
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: phaseCol }} />
            <T v="headline" color={phaseCol}>
              {running ? PHASE_LABEL[ph.step] : 'Tạm dừng'}
            </T>
          </View>
          <View style={{ position: 'absolute', right: 14, bottom: -30 }}>
            <Ring
              value={target ? count / target : 0}
              label={reps ? `${count}` : `${Math.max(target - count, 0)}`}
              sub={reps ? `/${target} lần` : 'giây'}
              color={c.a}
              track={c.at}
            />
          </View>
        </View>

        <View style={{ paddingHorizontal: 20, paddingTop: 14, gap: 12 }}>
          <View style={{ gap: 4, paddingRight: 86 }}>
            {ex.folk ? <FolkSeal /> : null}
            <Title size={bigText ? 30 : 25}>{ex.name}</Title>
            <Row gap={6} wrap>
              <Badge label={ex.dose} tone="accent" />
              {ex.equipment ? <Badge label={ex.equipment} /> : null}
            </Row>
          </View>
          <View style={{ gap: 8 }}>
            {ex.steps.map((s, i) => {
              const on = running && i === stepOn;
              return (
                <View
                  key={i}
                  style={{
                    flexDirection: 'row',
                    gap: 12,
                    padding: 12,
                    borderRadius: radius.md,
                    backgroundColor: on ? c.at : c.surface,
                    borderWidth: 1,
                    borderColor: on ? c.a : c.line,
                  }}
                >
                  <View
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 13,
                      backgroundColor: on ? c.a : c.surface2,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <T v="caption" weight="bold" color={on ? c.onAccent : c.inkMuted}>
                      {i + 1}
                    </T>
                  </View>
                  <T v={bigText ? 'title' : 'body'} style={{ flex: 1 }} weight={on ? 'semibold' : 'regular'}>
                    {s}
                  </T>
                </View>
              );
            })}
          </View>
          {ex.tips.map((t) => (
            <Row key={t} gap={8} style={{ alignItems: 'flex-start' }}>
              <Icon name="check" size={16} color={c.a} style={{ marginTop: 2 }} />
              <T v="body" muted style={{ flex: 1 }}>
                {t}
              </T>
            </Row>
          ))}
          <View
            style={{
              flexDirection: 'row',
              gap: 10,
              padding: 12,
              borderRadius: radius.md,
              backgroundColor: scheme === 'dark' ? '#3a2a14' : '#fef0c7',
            }}
          >
            <Icon name="alert-triangle" size={18} color={scheme === 'dark' ? '#f5c26b' : '#93370d'} />
            <T v="body" weight="semibold" color={scheme === 'dark' ? '#f5c26b' : '#93370d'} style={{ flex: 1 }}>
              {ex.stopIf}
            </T>
          </View>
          {ex.folk ? <Note text={NOTES.folkExercise} strong /> : null}
          {nextEx ? (
            <Card onPress={next} accessibilityLabel={`Bài tiếp theo: ${nextEx.name}`}>
              <Row gap={12}>
                <View
                  style={{
                    width: 72,
                    height: 57,
                    borderRadius: radius.sm,
                    backgroundColor: c.at,
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                  }}
                >
                  <PoseFigure id={nextEx.id} size={72} />
                </View>
                <View style={{ flex: 1 }}>
                  <T v="micro" muted>
                    Bài tiếp theo
                  </T>
                  <T v="headline">{nextEx.name}</T>
                  <T v="caption" muted>
                    {nextEx.dose}
                  </T>
                </View>
                <Icon name="chevron-right" color={c.inkMuted} />
              </Row>
            </Card>
          ) : null}
          <SourceLine ids={ex.sources} exerciseId={ex.id} />
          <Button
            title="Tìm video bài này trên YouTube"
            icon="youtube"
            variant="text"
            onPress={() => openYouTube(ex.name)}
          />
          <T v="caption" muted>
            Video do người khác đăng trên YouTube, Khỏe Lại chưa kiểm duyệt. Làm theo các bước trong app nếu khác nhau.
          </T>
          <Note text={NOTES.exercise} />
        </View>
      </ScrollView>
      <View
        style={{
          paddingHorizontal: 20,
          gap: 10,
          paddingTop: 10,
          borderTopWidth: 1,
          borderColor: c.line,
          backgroundColor: c.bg,
        }}
      >
        {count >= target ? (
          <Button title={idx + 1 >= list.length ? 'Xong buổi tập' : 'Xong, sang bài sau'} icon="check" onPress={next} />
        ) : (
          <Row gap={24} style={{ justifyContent: 'center' }}>
            <IconButton icon="skip-back" label="Bài trước" onPress={prev} />
            <Pressable
              onPress={() => setPlaying(!playing)}
              accessibilityRole="button"
              accessibilityLabel={playing ? 'Tạm dừng' : 'Tiếp tục'}
              style={{
                width: 68,
                height: 68,
                borderRadius: 34,
                backgroundColor: c.a,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name={playing ? 'pause' : 'play'} size={28} color={c.onAccent} />
            </Pressable>
            <IconButton icon="skip-forward" label={idx + 1 >= list.length ? 'Kết thúc' : 'Bài sau'} onPress={next} />
          </Row>
        )}
        <Button
          title="Dừng & báo đau / tê"
          icon="alert-octagon"
          variant="secondary"
          size="md"
          onPress={() => setPainOpen(true)}
        />
      </View>
      {/* Cách nút điều khiển một khoảng rõ để tránh bấm nhầm quảng cáo. */}
      <View style={{ height: 28, backgroundColor: c.bg }} />
      <BottomAd />
      <Sheet visible={painOpen} onClose={() => setPainOpen(false)} title="Bạn đang thấy thế nào?">
        <Card
          onPress={() => {
            skip(ex.id);
            setPainOpen(false);
            setCount(0);
            toast('Đã bỏ bài này khỏi buổi tập. Hỏi bác sĩ nếu tê kéo dài.');
          }}
        >
          <T v="headline">Tê lan xa hơn</T>
          <T v="caption" muted>
            Bỏ bài này, chuyển bài sau
          </T>
        </Card>
        <Card
          onPress={() => {
            setPainOpen(false);
            toast('Giảm biên độ, chỉ tập 5 lần, làm thật chậm.');
          }}
        >
          <T v="headline">Đau tăng rõ</T>
          <T v="caption" muted>
            Giảm biên độ, tập ít lần hơn
          </T>
        </Card>
        <Card onPress={() => setPainOpen(false)}>
          <T v="headline">Chỉ hơi căng, chịu được</T>
          <T v="caption" muted>
            Bình thường · tập tiếp
          </T>
        </Card>
        <Button
          title="Có dấu hiệu nặng? Kiểm tra lại an toàn"
          variant="text"
          onPress={() => {
            setPainOpen(false);
            router.replace({ pathname: '/safety/[id]', params: { id: cond.id } });
          }}
        />
      </Sheet>
    </View>
  );
}
