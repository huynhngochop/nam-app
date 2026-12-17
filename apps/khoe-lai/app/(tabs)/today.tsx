import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { dateKey } from '@nam/core';
import { Button, Card, Icon, ProgressBar, Row, Screen, SearchField, SectionHeader, T, radius, useTheme } from '@nam/ui';
import { canStepUp, streak, useKL } from '../../src/store';
import { startTraining, useCurrent, useDoneToday, useHighPainToday } from '../../src/hooks';
import { exerciseById } from '../../src/data/exercises';
import { conditionById } from '../../src/data/conditions';
import { stageMinutes } from '../../src/lib/program';
import { TierBadge } from '../../src/components';

const POPULAR = [
  'dau-moi-co-vai-gay',
  'thoat-vi-dia-dem-that-lung',
  'thoai-hoa-khop-goi',
  'viem-quanh-khop-vai',
  'viem-can-gan-chan',
];

function painNote(n: number) {
  if (n >= 7) return 'Đau nhiều: hôm nay chỉ tập bài nhẹ giai đoạn 1. Nếu đau tăng nhanh, hãy đi khám.';
  if (n >= 4) return 'Đau vừa: giữ nhịp chậm, dừng bài nào làm tê lan xa hơn.';
  return 'Đau nhẹ: tiếp tục lộ trình như bình thường.';
}

export default function Today() {
  const { c } = useTheme();
  const { condition, stage, stageIndex, program } = useCurrent();
  const done = useDoneToday(condition.id);
  const sessions = useKL((s) => s.sessions);
  const pain = useKL((s) => s.painLogs.find((p) => p.day === dateKey(new Date()))?.level);
  const logPain = useKL((s) => s.logPain);
  const highPain = useHighPainToday();
  const stepUp = useKL((s) => canStepUp(s, program.length));
  const setStage = useKL((s) => s.setStage);
  const dismissStageHint = useKL((s) => s.dismissStageHint);
  const total = stage.exercises.length;
  const days = streak(sessions);
  const next = stage.exercises[Math.min(done, total - 1)];
  const now = new Date();
  return (
    <Screen scroll>
      <Row between style={{ paddingTop: 12 }}>
        <View style={{ flex: 1 }}>
          <T v="caption" muted>
            {`${now.getDay() === 0 ? 'Chủ nhật' : `Thứ ${now.getDay() + 1}`}, ${now.getDate()}/${now.getMonth() + 1}`}
          </T>
          <T v="display" accessibilityRole="header">
            Hôm nay
          </T>
        </View>
        {days > 0 ? (
          <Pressable
            onPress={() => router.push('/(tabs)/progress')}
            accessibilityRole="button"
            accessibilityLabel={`${days} ngày tập liên tiếp`}
            style={{
              backgroundColor: c.at,
              borderRadius: radius.pill,
              paddingHorizontal: 12,
              minHeight: 36,
              justifyContent: 'center',
            }}
          >
            <Row gap={6}>
              <Icon name="trending-up" size={14} color={c.a} />
              <T v="caption" accent weight="semibold">
                {days} ngày
              </T>
            </Row>
          </Pressable>
        ) : null}
      </Row>
      <SearchField placeholder="Tìm bệnh hoặc bài tập…" onPress={() => router.push('/catalog')} />

      {stepUp ? (
        <Card variant="outlineAccent">
          <T v="headline">Bạn tiến bộ rồi!</T>
          <T v="body">
            Đã tập đủ 5 ngày ở giai đoạn {stageIndex + 1} và đau đã giảm. Thử lên giai đoạn {stageIndex + 2}:{' '}
            {program[stageIndex + 1].name}?
          </T>
          <Row gap={8}>
            <Button title="Lên giai đoạn" size="md" full={false} onPress={() => setStage(stageIndex + 1)} />
            <Button title="Chưa" size="md" variant="text" full={false} onPress={dismissStageHint} />
          </Row>
        </Card>
      ) : null}
      {highPain ? (
        <Card variant="danger">
          <T v="body">
            <T v="body" weight="bold">
              Hôm nay đau nhiều:
            </T>{' '}
            buổi tập chỉ gồm bài nhẹ của giai đoạn 1. Đau tăng nhanh hoặc tê lan thêm thì hãy đi khám.
          </T>
        </Card>
      ) : null}
      <Card variant="accent">
        <T v="micro">Lộ trình hôm nay</T>
        <T v="title">{condition.name}</T>
        <T v="caption">
          Giai đoạn {stageIndex + 1}/{program.length} · {stage.name} · {total} bài · {stageMinutes(stage)} phút
        </T>
        <ProgressBar value={total ? done / total : 0} color={c.onAccent} track="rgba(255,255,255,0.25)" />
        <T v="caption">
          {done >= total ? 'Đã xong buổi hôm nay. Mai tập tiếp nhé!' : `Tiếp theo: ${exerciseById(next)?.name ?? ''}`}
        </T>
        <Button
          title={done >= total ? 'Tập lại' : done > 0 ? 'Tập tiếp' : 'Bắt đầu'}
          icon="play"
          variant="secondary"
          onPress={() => startTraining(condition.id)}
        />
        <Pressable
          onPress={() => router.push({ pathname: '/condition/[id]', params: { id: condition.id } })}
          style={{ minHeight: 36, justifyContent: 'center' }}
        >
          <T v="caption" weight="semibold">
            Xem cả lộ trình →
          </T>
        </Pressable>
      </Card>

      <Card>
        <T v="headline">Hôm nay bạn đau mức nào?</T>
        <T v="caption" muted>
          0 = không đau · 10 = đau nhất
        </T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {Array.from({ length: 11 }, (_, n) => {
            const on = pain === n;
            const col = n <= 3 ? c.a : n <= 6 ? c.warning : c.negative;
            return (
              <Pressable
                key={n}
                onPress={() => logPain(n)}
                accessibilityRole="button"
                accessibilityLabel={`Mức đau ${n}`}
                accessibilityState={{ selected: on }}
                style={{
                  width: 48,
                  height: 44,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: on ? col : c.line,
                  backgroundColor: on ? col : c.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <T v="headline" color={on ? '#ffffff' : c.ink}>
                  {n}
                </T>
              </Pressable>
            );
          })}
        </View>
        {pain !== undefined ? (
          <T v="caption" muted>
            {painNote(pain)}
          </T>
        ) : null}
      </Card>

      <Card
        onPress={() => router.push('/(tabs)/body')}
        accessibilityLabel="Đau chỗ khác? Chạm vào vùng đau trên cơ thể"
      >
        <Row gap={12}>
          <Icon name="crosshair" size={28} color={c.a} />
          <View style={{ flex: 1 }}>
            <T v="headline">Đau chỗ khác?</T>
            <T v="caption" muted>
              Chạm vào vùng đau trên cơ thể
            </T>
          </View>
          <Icon name="chevron-right" color={c.inkMuted} />
        </Row>
      </Card>

      <SectionHeader title="Nhiều người đang tập" action="Danh mục bệnh" onAction={() => router.push('/catalog')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {POPULAR.map((id) => {
          const cd = conditionById(id);
          if (!cd) return null;
          return (
            <Card
              key={id}
              style={{ width: 150 }}
              onPress={() => router.push({ pathname: '/condition/[id]', params: { id } })}
              accessibilityLabel={cd.name}
            >
              <T v="micro" accent>
                {cd.group}
              </T>
              <T v="headline" numberOfLines={3}>
                {cd.name}
              </T>
              <TierBadge tier={cd.tier} />
            </Card>
          );
        })}
      </ScrollView>
    </Screen>
  );
}
