import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { dateKey } from '@nam/core';
import { AppBar, Badge, Button, Card, EmptyState, IconButton, ProgressBar, Row, Screen, T, useTheme } from '@nam/ui';
import { CRITERIA, CRITERION_VI, overallOf, phaseOf, weekIndexOf } from '../../src/plan';
import { useXuan } from '../../src/store';
import { allocate4, fillBands, levelOf, skillsInPlan } from '../../src/plan4';
import { SKILLS, SKILL_VI } from '../../src/assessment';
import { writingRequired } from '../../src/writing';

/** 2 · Lộ trình cá nhân hoá: band dự kiến theo tuần, phân bổ thời gian, 4 giai đoạn. */
export default function Roadmap() {
  const { c } = useTheme();
  const plan = useXuan((s) => s.plan);
  const goal = useXuan((s) => s.goal);
  if (!plan || !goal)
    return (
      <Screen>
        <EmptyState icon="map" title="Chưa có lộ trình" action="Đặt mục tiêu" onAction={() => router.push('/goals')} />
      </Screen>
    );
  const wi = weekIndexOf(plan, dateKey(new Date()));
  const current = phaseOf(plan, wi);
  const maxBand = Math.max(plan.target, ...plan.weekly);
  const minBand = Math.min(plan.start, ...plan.weekly) - 0.5;
  // gom các tuần thành tối đa 12 cột cho dễ nhìn
  const step = Math.ceil(plan.weekly.length / 12);
  const cols = plan.weekly.filter((_, k) => k % step === step - 1 || k === plan.weekly.length - 1);
  const colors = [c.a, '#7e95f0', c.a2, c.positive];

  return (
    <Screen scroll>
      <AppBar
        large
        title={`${plan.weeks} tuần · ${plan.start.toFixed(1)} → ${plan.target.toFixed(1)}`}
        right={<IconButton icon="sliders" label="Chỉnh mục tiêu" onPress={() => router.push('/goals')} />}
      />
      {plan.feasibility !== 'ok' ? (
        <Card variant="danger">
          <T v="headline" color={c.negative}>
            {plan.feasibility === 'tight' ? 'Lộ trình hơi gấp' : 'Khó đạt kịp ngày thi'}
          </T>
          {plan.suggestions.map((s) => (
            <T key={s} v="body">
              • {s}
            </T>
          ))}
        </Card>
      ) : null}

      <Card style={{ backgroundColor: '#121826', borderColor: '#121826' }}>
        <Row between>
          <T v="caption" color="#c9d0e3">
            Band dự kiến theo tuần
          </T>
          <T v="caption" color="#9aa4bd">
            Thi {goal.examDate.split('-').reverse().join('/')}
          </T>
        </Row>
        <Row gap={6} style={{ alignItems: 'flex-end', height: 100 }}>
          {cols.map((b, k) => (
            <View key={k} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
              <T v="caption" color="#c9d0e3">
                {b.toFixed(1)}
              </T>
              <View
                style={{
                  width: '100%',
                  height: 12 + ((b - minBand) / Math.max(0.5, maxBand - minBand)) * 64,
                  borderRadius: 6,
                  backgroundColor: b >= plan.target ? '#f5a524' : '#7e95f0',
                }}
              />
            </View>
          ))}
        </Row>
      </Card>

      <SkillPlan />

      <T v="headline">Trong phần Nói: chia theo tiêu chí yếu</T>
      <View style={{ flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden' }}>
        {CRITERIA.map((k, n) => (
          <View key={k} style={{ flex: plan.allocation[k], backgroundColor: colors[n] }} />
        ))}
      </View>
      <Row wrap gap={12}>
        {CRITERIA.map((k, n) => (
          <Row key={k} gap={6}>
            <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: colors[n] }} />
            <T v="caption">
              {CRITERION_VI[k]} · {Math.round(plan.allocation[k] * 100)}%
            </T>
          </Row>
        ))}
      </Row>

      {plan.phases.map((ph, n) => {
        const isNow = ph.key === current.key;
        const progress = isNow
          ? (wi + 1 - ph.fromWeek + 0.5) / (ph.toWeek - ph.fromWeek + 1)
          : wi + 1 > ph.toWeek
            ? 1
            : 0;
        return (
          <Card key={ph.key} variant={isNow ? 'outlineAccent' : 'default'}>
            <Row between>
              <T v="headline">
                {n + 1} · {ph.name}
              </T>
              <Badge
                label={isNow ? `Đang học · T${ph.fromWeek}–${ph.toWeek}` : `T${ph.fromWeek}–${ph.toWeek}`}
                tone={isNow ? 'accent' : 'neutral'}
              />
            </Row>
            <T v="caption" muted>
              {ph.focus} · mục tiêu {ph.targetBand.toFixed(1)}
            </T>
            {isNow || progress === 1 ? <ProgressBar value={Math.min(1, progress)} /> : null}
          </Card>
        );
      })}
      <Button title="Bắt đầu bài hôm nay" onPress={() => router.navigate('/(tabs)/today')} />
    </Screen>
  );
}

/** 18 · Lộ trình 4 kỹ năng: hiện tại → mục tiêu từng kỹ năng, cách chia phút mỗi ngày, quy tắc Viết từ 5.0. */
function SkillPlan() {
  const { c } = useTheme();
  const goal = useXuan((s) => s.goal);
  const skills = useXuan((s) => s.skills);
  const bands = useXuan((s) => s.bands);
  if (!goal) return null;
  const known = skills?.bands ?? {};
  const level = levelOf(known, overallOf(bands));
  const b = fillBands(known, level);
  const inPlan = skillsInPlan(level);
  const alloc = allocate4(b, goal.target, inPlan);
  const base = Math.min(15, Math.max(8, Math.round(goal.minutesPerDay * 0.25)));
  const rest = goal.minutesPerDay - base;
  const lo = 3;
  const span = Math.max(1, 9 - lo);
  return (
    <Card>
      <T v="headline">Hiện tại → mục tiêu từng kỹ năng</T>
      {SKILLS.map((k) => {
        const opt = !inPlan.includes(k);
        return (
          <Row key={k} gap={10}>
            <T v="body" weight="semibold" style={{ width: 44 }} color={opt ? c.inkMuted : undefined}>
              {SKILL_VI[k]}
            </T>
            <View style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: c.surface2 }}>
              <View
                style={{
                  width: `${Math.max(4, ((b[k] - lo) / span) * 100)}%`,
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: opt ? c.line : c.a,
                }}
              />
              <View
                style={{
                  position: 'absolute',
                  left: `${((goal.target - lo) / span) * 100}%`,
                  top: -3,
                  width: 2,
                  height: 16,
                  backgroundColor: c.ink,
                }}
              />
            </View>
            <T v="caption" muted style={{ width: 70, textAlign: 'right' }}>
              {b[k].toFixed(1)} → {goal.target.toFixed(1)}
            </T>
          </Row>
        );
      })}
      <T v="caption" weight="semibold">
        Mỗi ngày {goal.minutesPerDay} phút: Từ vựng + Ngữ pháp {base} phút
        {inPlan.map((k) => ` · ${SKILL_VI[k]} ~${Math.round(rest * (alloc[k] ?? 0))} phút`).join('')}
      </T>
      <T v="caption" muted>
        {writingRequired(level)
          ? 'Kỹ năng thiếu nhiều nhận nhiều giờ hơn, không kỹ năng nào dưới 15%. Ngày 7 mỗi tuần thi thử một phần.'
          : 'Viết vào giáo án hằng ngày từ band 5.0. Dưới 5.0, Viết là tùy chọn, giờ đó dồn cho Từ vựng và Ngữ pháp.'}
      </T>
    </Card>
  );
}
