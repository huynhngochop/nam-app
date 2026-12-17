import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppBar, Button, Card, EmptyState, Icon, Row, Screen, T, radius, useTheme } from '@nam/ui';
import { conditionById, TIER_LABEL } from '../../src/data/conditions';
import { exerciseById } from '../../src/data/exercises';
import { programOf, stageMinutes } from '../../src/lib/program';
import { Note, ReviewerLine, SourceLine, TierBadge } from '../../src/components';
import { NOTES } from '../../src/data/tips';
import { PoseFigure } from '../../src/figures';
import { startTraining } from '../../src/hooks';
import { useKL } from '../../src/store';
import { goBack } from '../../src/nav';
import { BottomAd } from '../../src/adSlots';

/** Lộ trình 4 giai đoạn của một bệnh. */
export default function ConditionScreen() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const cond = conditionById(String(id));
  const current = useKL((s) => (s.conditionId === id ? s.stage : 0));
  const setStageStore = useKL((s) => s.setStage);
  const choose = useKL((s) => s.choose);
  const skipped = useKL((s) => s.skipped);
  const unskip = useKL((s) => s.unskip);
  const [st, setSt] = useState(current);
  const program = useMemo(() => (cond ? programOf(cond) : []), [cond]);
  if (!cond)
    return (
      <Screen>
        <AppBar onBack={goBack} />
        <EmptyState
          icon="search"
          title="Không tìm thấy bệnh này"
          action="Mở danh mục"
          onAction={() => router.replace('/catalog')}
        />
      </Screen>
    );
  const stage = program[st];
  const sources = [...new Set(stage.exercises.flatMap((e) => exerciseById(e)?.sources ?? []))];
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen
        scroll
        edges={['top']}
        footer={
          <Button
            title={`Bắt đầu buổi tập · ${stageMinutes(stage)} phút`}
            icon="play"
            onPress={() => {
              choose(cond.id);
              setStageStore(st);
              startTraining(cond.id);
            }}
          />
        }
      >
        <AppBar onBack={goBack} />
        <T v="micro" accent>
          {cond.group}
        </T>
        <T v="display" accessibilityRole="header">
          {cond.name}
        </T>
        <TierBadge tier={cond.tier} />
        {cond.intro ? (
          <T v="body" muted>
            {cond.intro}
          </T>
        ) : null}
        {cond.tier !== 'tu' ? (
          <Card variant="danger">
            <Row gap={8} style={{ alignItems: 'flex-start' }}>
              <Icon name="alert-triangle" size={18} color={c.negative} />
              <T v="body" style={{ flex: 1 }}>
                <T v="body" weight="bold">
                  {TIER_LABEL[cond.tier].label}.
                </T>{' '}
                {TIER_LABEL[cond.tier].note}
              </T>
            </Row>
          </Card>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 6 }}>
          {program.map((s, i) => {
            const on = i === st;
            return (
              <Pressable
                key={s.name}
                onPress={() => setSt(i)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={{
                  flex: 1,
                  minHeight: 56,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: on ? c.a : c.line,
                  backgroundColor: on ? c.a : c.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 4,
                }}
              >
                <T v="caption" weight="bold" center color={on ? c.onAccent : c.ink}>
                  {i + 1}
                </T>
                <T v="caption" center color={on ? c.onAccent : c.ink} numberOfLines={2}>
                  {s.name}
                </T>
              </Pressable>
            );
          })}
        </View>
        <Row between>
          <T v="headline">
            Giai đoạn {st + 1} · {stage.name}
          </T>
          <T v="caption" muted>
            {stage.weeks} · {stage.exercises.length} bài
          </T>
        </Row>
        {stage.exercises.map((eid) => {
          const e = exerciseById(eid);
          if (!e) return null;
          return (
            <Card
              key={eid}
              onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: eid } })}
              accessibilityLabel={`${e.name}, ${e.dose}`}
            >
              <Row gap={12}>
                <View
                  style={{
                    width: 64,
                    height: 48,
                    borderRadius: radius.sm,
                    backgroundColor: c.at,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <PoseFigure pose={e.pose} size={64} />
                </View>
                <View style={{ flex: 1 }}>
                  <T v="headline">{e.name}</T>
                  <T v="caption" muted>
                    {e.dose}
                  </T>
                </View>
                <Icon name="chevron-right" color={c.inkMuted} />
              </Row>
            </Card>
          );
        })}

        {stage.exercises.some((e) => skipped.includes(e)) ? (
          <Card variant="fill">
            <T v="headline">Bài bạn đã bỏ vì tê lan</T>
            <T v="caption" muted>
              Các bài này không có trong buổi tập. Khi bác sĩ cho phép, bấm để tập lại.
            </T>
            {stage.exercises
              .filter((e) => skipped.includes(e))
              .map((e) => (
                <Button
                  key={e}
                  title={`Tập lại: ${exerciseById(e)?.name ?? e}`}
                  size="sm"
                  variant="secondary"
                  onPress={() => unskip(e)}
                />
              ))}
          </Card>
        ) : null}
        <Card variant="tint">
          <Row gap={8} style={{ alignItems: 'flex-start' }}>
            <Icon name="alert-triangle" size={18} color="#b54708" />
            <T v="body" style={{ flex: 1 }}>
              <T v="body" weight="bold">
                Quy tắc khi tập:
              </T>{' '}
              tê rút dần lên phía lưng hay tay là dấu hiệu tốt. Tê lan xa hơn, hoặc đau tăng hơn 2 mức → dừng bài đó và
              báo trong app.
            </T>
          </Row>
        </Card>
        <Card
          onPress={() => router.push({ pathname: '/tips/[id]', params: { id: cond.id } })}
          accessibilityLabel="Mẹo và thuốc"
        >
          <Row gap={12}>
            <Icon name="sun" size={22} color={c.a} />
            <View style={{ flex: 1 }}>
              <T v="headline">Mẹo &amp; thuốc: đã kiểm chứng chưa?</T>
              <T v="caption" muted>
                Chườm, ngủ, thuốc, mẹo dân gian
              </T>
            </View>
            <Icon name="chevron-right" color={c.inkMuted} />
          </Row>
        </Card>
        <SourceLine ids={sources} />
        <ReviewerLine />
        <Note text={NOTES.exercise} />
      </Screen>
      <BottomAd />
    </View>
  );
}
