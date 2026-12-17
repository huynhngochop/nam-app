import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, EmptyState, Icon, IconButton, Row, Screen, Sheet, T, radius, useTheme, useToast } from '@nam/ui';
import { conditionById } from '../../src/data/conditions';
import { exerciseById } from '../../src/data/exercises';
import { NOTES } from '../../src/data/tips';
import { programOf } from '../../src/lib/program';
import { useKL } from '../../src/store';
import { PoseFigure } from '../../src/figures';
import { FolkSeal, Note, SourceLine } from '../../src/components';
import { speak, stopSpeaking } from '../../src/voice';
import { BottomAd } from '../../src/adSlots';

/** Một lần động tác (bài đếm số lần) kéo dài khoảng 4 giây. */
const REP_MS = 4000;

/** Màn đang tập: từng bài của giai đoạn hiện tại, đếm lần hoặc đếm giờ, giọng đọc, báo đau. */
export default function Session() {
  useKeepAwake();
  const { c } = useTheme();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const cond = conditionById(String(id));
  const stageIndex = useKL((s) => (s.conditionId === id ? s.stage : 0));
  const skipped = useKL((s) => s.skipped);
  const voiceOn = useKL((s) => s.voice);
  const skip = useKL((s) => s.skip);
  const logSession = useKL((s) => s.logSession);
  const list = useMemo(() => {
    if (!cond) return [];
    const st = programOf(cond)[Math.min(stageIndex, 3)];
    return st.exercises.map((e) => exerciseById(e)).filter((e) => !!e && !skipped.includes(e.id)) as NonNullable<
      ReturnType<typeof exerciseById>
    >[];
  }, [cond, stageIndex, skipped]);
  const [idx, setIdx] = useState(0);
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

  // Đếm: bài theo số lần tăng mỗi REP_MS; bài theo thời gian tăng mỗi giây.
  useEffect(() => {
    if (!ex || !playing || finished || painOpen) return;
    const t = setInterval(() => setCount((n) => Math.min(n + 1, target)), ex.reps > 0 ? REP_MS : 1000);
    return () => clearInterval(t);
  }, [ex, playing, finished, painOpen, target]);

  const finish = (done: number) => {
    if (!cond || logged.current) return;
    logged.current = true;
    logSession({ conditionId: cond.id, stage: stageIndex, done, total: list.length });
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
      <Screen footer={<Button title="Về Hôm nay" onPress={() => router.replace('/(tabs)/today')} />}>
        <EmptyState
          icon="check-circle"
          title="Xong buổi tập hôm nay"
          body="Ghi lại mức đau ở màn Hôm nay để theo dõi tiến bộ. Nếu đau tăng sau khi tập, nghỉ một ngày và hỏi bác sĩ."
        />
      </Screen>
    );

  const reps = ex.reps > 0;
  const label = reps ? `${count}/${target}` : `${Math.max(target - count, 0)} giây`;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <Row gap={10} style={{ paddingHorizontal: 12, paddingVertical: 6 }}>
        <IconButton
          icon="x"
          label="Thoát buổi tập"
          onPress={() => {
            finish(idx);
            router.back();
          }}
        />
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
                backgroundColor: i < idx ? c.a : i === idx ? c.a2 : c.line,
              }}
            />
          ))}
        </View>
        <T v="caption" muted>
          {idx + 1}/{list.length}
        </T>
      </Row>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, gap: 12, paddingBottom: 12 }}>
        <View
          style={{
            borderRadius: radius.lg,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.line,
            alignItems: 'center',
            paddingVertical: 12,
          }}
        >
          <PoseFigure pose={ex.pose} size={280} />
        </View>
        <Row between style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: 4 }}>
            {ex.folk ? <FolkSeal /> : null}
            <T v="title" accessibilityRole="header">
              {ex.name}
            </T>
            <T v="caption" muted>
              {ex.dose}
              {ex.equipment ? ` · cần ${ex.equipment.toLowerCase()}` : ''}
            </T>
          </View>
          <View
            style={{
              backgroundColor: c.at,
              borderRadius: radius.md,
              paddingHorizontal: 12,
              paddingVertical: 8,
              alignItems: 'center',
            }}
          >
            <T v="title" accent accessibilityLiveRegion="polite">
              {label}
            </T>
            <T v="micro" muted>
              {reps ? 'Lần' : 'Còn lại'}
            </T>
          </View>
        </Row>
        {ex.steps.map((s, i) => (
          <T key={i} v="body">
            {i + 1}. {s}
          </T>
        ))}
        {ex.tips.map((t) => (
          <T key={t} v="caption" muted>
            • {t}
          </T>
        ))}
        <T v="caption" color="#b54708" weight="semibold">
          {ex.stopIf}
        </T>
        {ex.folk ? <Note text={NOTES.folkExercise} strong /> : null}
        <SourceLine ids={ex.sources} exerciseId={ex.id} />
        <Note text={NOTES.exercise} />
      </ScrollView>
      <View style={{ paddingHorizontal: 20, gap: 12, paddingTop: 8 }}>
        <Row gap={28} style={{ justifyContent: 'center' }}>
          <IconButton icon="skip-back" label="Bài trước" onPress={prev} />
          <Pressable
            onPress={() => setPlaying(!playing)}
            accessibilityRole="button"
            accessibilityLabel={playing ? 'Tạm dừng' : 'Tiếp tục'}
            style={{
              width: 72,
              height: 72,
              borderRadius: 36,
              backgroundColor: c.a,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name={playing ? 'pause' : 'play'} size={30} color={c.onAccent} />
          </Pressable>
          <IconButton icon="skip-forward" label={idx + 1 >= list.length ? 'Kết thúc' : 'Bài sau'} onPress={next} />
        </Row>
        {count >= target ? (
          <Button title={idx + 1 >= list.length ? 'Xong buổi tập' : 'Xong, sang bài sau'} onPress={next} />
        ) : null}
        <Button title="Dừng & báo đau / tê" variant="secondary" onPress={() => setPainOpen(true)} />
      </View>
      {/* Cách nút điều khiển một khoảng rõ để tránh bấm nhầm quảng cáo. */}
      <View style={{ height: 28 }} />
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
