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
import { GroupBadge, Title, useGroupStyle } from '../../src/look';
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
  const g = useGroupStyle(cond?.group ?? '');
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
        <View
          style={{
            marginHorizontal: -20,
            marginTop: -8,
            paddingHorizontal: 20,
            paddingBottom: 18,
            gap: 8,
            backgroundColor: g.tint,
            borderBottomLeftRadius: radius.lg,
            borderBottomRightRadius: radius.lg,
          }}
        >
          <AppBar onBack={goBack} />
          <Row gap={12} style={{ alignItems: 'flex-start' }}>
            <GroupBadge group={cond.group} size={48} />
            <View style={{ flex: 1, gap: 4 }}>
              <T v="micro" color={g.ink}>
                {cond.group}
              </T>
              <Title size={26} color={g.ink} accessibilityRole="header">
                {cond.name}
              </Title>
            </View>
          </Row>
          <Row gap={8} wrap>
            <TierBadge tier={cond.tier} />
            <View
              style={{
                backgroundColor: 'rgba(255,255,255,0.7)',
                borderRadius: 999,
                paddingHorizontal: 10,
                paddingVertical: 3,
              }}
            >
              <T v="caption" color={g.ink} weight="semibold">
                4 giai đoạn · {program.reduce((n, x) => n + x.exercises.length, 0)} lượt bài
              </T>
            </View>
          </Row>
        </View>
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

        <View style={{ flexDirection: 'row' }}>
          {program.map((s, i) => {
            const on = i === st;
            const passed = i < current;
            return (
              <Pressable
                key={s.name}
                onPress={() => setSt(i)}
                accessibilityRole="tab"
                accessibilityLabel={`Giai đoạn ${i + 1}: ${s.name}`}
                accessibilityState={{ selected: on }}
                style={{ flex: 1, alignItems: 'center', gap: 6, minHeight: 64 }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' }}>
                  <View
                    style={{
                      flex: 1,
                      height: 3,
                      backgroundColor: i === 0 ? 'transparent' : i <= current ? c.a : c.line,
                    }}
                  />
                  <View
                    style={{
                      width: on ? 34 : 28,
                      height: on ? 34 : 28,
                      borderRadius: 17,
                      backgroundColor: on ? c.a : passed ? c.at : c.surface,
                      borderWidth: 2,
                      borderColor: on || passed ? c.a : c.line,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {passed && !on ? (
                      <Icon name="check" size={14} color={c.a} />
                    ) : (
                      <T v="caption" weight="bold" color={on ? c.onAccent : c.ink}>
                        {i + 1}
                      </T>
                    )}
                  </View>
                  <View
                    style={{
                      flex: 1,
                      height: 3,
                      backgroundColor: i === program.length - 1 ? 'transparent' : i < current ? c.a : c.line,
                    }}
                  />
                </View>
                <T v="micro" center color={on ? c.a : c.inkMuted} numberOfLines={2}>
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
        {stage.exercises.map((eid, n) => {
          const e = exerciseById(eid);
          if (!e) return null;
          return (
            <Card
              key={eid}
              onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: eid } })}
              accessibilityLabel={`Bài ${n + 1}: ${e.name}, ${e.dose}`}
            >
              <Row gap={12}>
                <View
                  style={{
                    width: 92,
                    height: 72,
                    borderRadius: radius.md,
                    backgroundColor: g.tint,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <PoseFigure id={e.id} size={90} />
                  <View
                    style={{
                      position: 'absolute',
                      top: 4,
                      left: 4,
                      width: 22,
                      height: 22,
                      borderRadius: 11,
                      backgroundColor: c.surface,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <T v="micro" weight="bold">
                      {n + 1}
                    </T>
                  </View>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T v="headline">{e.name}</T>
                  <Row gap={6}>
                    <Icon name="clock" size={12} color={c.inkMuted} />
                    <T v="caption" muted>
                      {e.dose}
                    </T>
                  </Row>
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
