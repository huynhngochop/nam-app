import React, { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { dateKey } from '@nam/core';
import { Button, Card, Icon, Row, Screen, SearchField, SectionHeader, T, radius, useTheme } from '@nam/ui';
import { canStepUp, streak, useKL } from '../../src/store';
import { startTraining, useCurrent, useDoneToday, useHighPainToday } from '../../src/hooks';
import { exerciseById } from '../../src/data/exercises';
import { conditionById } from '../../src/data/conditions';
import { tipsFor } from '../../src/data/tips';
import { stageMinutes } from '../../src/lib/program';
import { EvidenceBadge, TierBadge } from '../../src/components';
import { PoseFigure } from '../../src/figures';
import { GroupBadge, Ring, Title, painColor, useGroupStyle } from '../../src/look';

const POPULAR = [
  'dau-moi-co-vai-gay',
  'thoat-vi-dia-dem-that-lung',
  'thoai-hoa-khop-goi',
  'viem-quanh-khop-vai',
  'viem-can-gan-chan',
  'phong-nga',
];

function greeting(h: number) {
  if (h < 11) return 'Chào buổi sáng';
  if (h < 14) return 'Chào buổi trưa';
  if (h < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

function painNote(n: number) {
  if (n >= 7) return 'Đau nhiều: hôm nay chỉ tập bài nhẹ giai đoạn 1. Nếu đau tăng nhanh, hãy đi khám.';
  if (n >= 4) return 'Đau vừa: giữ nhịp chậm, dừng bài nào làm tê lan xa hơn.';
  return 'Đau nhẹ: tiếp tục lộ trình như bình thường.';
}

function PopularCard({ id }: { id: string }) {
  const cd = conditionById(id);
  const g = useGroupStyle(cd?.group ?? '');
  if (!cd) return null;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/condition/[id]', params: { id } })}
      accessibilityRole="button"
      accessibilityLabel={cd.name}
      style={{ width: 156, minHeight: 150, padding: 14, gap: 8, borderRadius: radius.lg, backgroundColor: g.tint }}
    >
      <GroupBadge group={cd.group} size={36} />
      <T v="headline" numberOfLines={3} color={g.ink}>
        {cd.name}
      </T>
      <View style={{ flex: 1 }} />
      <TierBadge tier={cd.tier} />
    </Pressable>
  );
}

const WEEKDAY = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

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
  const nextId = stage.exercises[Math.min(done, total - 1)];
  const nextEx = exerciseById(nextId);
  const now = new Date();
  // Mẹo hôm nay: đổi mỗi ngày, lấy trong mẹo của bệnh đang theo.
  const tip = useMemo(() => {
    const all = tipsFor(condition);
    const n = Number(dateKey(new Date()).replace(/-/g, ''));
    return all.length ? all[n % all.length] : undefined;
  }, [condition]);
  const allDone = done >= total;
  return (
    <Screen scroll>
      <Row between style={{ paddingTop: 12 }}>
        <View style={{ flex: 1 }}>
          <T v="caption" muted>
            {`${WEEKDAY[now.getDay()]}, ${now.getDate()}/${now.getMonth() + 1}`}
          </T>
          <Title size={28}>{greeting(now.getHours())}</Title>
        </View>
        {days > 0 ? (
          <Pressable
            onPress={() => router.push('/(tabs)/progress')}
            accessibilityRole="button"
            accessibilityLabel={`${days} ngày tập liên tiếp`}
            style={{
              backgroundColor: c.at,
              borderRadius: 999,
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

      {/* Khối chính: lộ trình hôm nay, hình bài kế tiếp, vòng tiến độ. */}
      <View style={{ borderRadius: radius.lg, backgroundColor: c.a, overflow: 'hidden' }}>
        <Row between style={{ padding: 18, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: 4, paddingRight: 8 }}>
            <T v="micro" color="rgba(255,255,255,0.8)">
              Lộ trình hôm nay · giai đoạn {stageIndex + 1}/{program.length}
            </T>
            <Title size={21} color="#ffffff">
              {condition.name}
            </Title>
            <T v="caption" color="rgba(255,255,255,0.85)">
              {stage.name} · {total} bài · {stageMinutes(stage)} phút
            </T>
          </View>
          <Ring
            value={total ? done / total : 0}
            size={64}
            label={`${Math.min(done, total)}`}
            sub={`/${total} bài`}
            color={c.a2}
            track="#e7eed9"
          />
        </Row>
        <View style={{ backgroundColor: '#f6efe2', marginHorizontal: 12, borderRadius: radius.md }}>
          <Row gap={4} style={{ padding: 8 }}>
            <PoseFigure id={nextId} size={120} />
            <View style={{ flex: 1, gap: 2 }}>
              <T v="micro" color="#6a5644">
                {allDone ? 'Đã xong hôm nay' : done > 0 ? 'Tập tiếp' : 'Bài đầu tiên'}
              </T>
              <T v="headline" color="#2b1d14">
                {nextEx?.name ?? ''}
              </T>
              <T v="caption" color="#6a5644">
                {nextEx?.dose ?? ''}
              </T>
            </View>
          </Row>
        </View>
        <View style={{ padding: 12, gap: 4 }}>
          <Button
            title={allDone ? 'Tập lại' : done > 0 ? 'Tập tiếp' : 'Bắt đầu buổi tập'}
            icon="play"
            variant="secondary"
            onPress={() => startTraining(condition.id)}
          />
          <Pressable
            onPress={() => router.push({ pathname: '/condition/[id]', params: { id: condition.id } })}
            style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
            accessibilityRole="link"
          >
            <T v="caption" weight="semibold" color="#ffffff">
              Xem cả lộ trình 4 giai đoạn →
            </T>
          </Pressable>
        </View>
      </View>

      <Card>
        <T v="headline">Hôm nay bạn đau mức nào?</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {Array.from({ length: 11 }, (_, n) => {
            const on = pain === n;
            const col = painColor(n);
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
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: on ? col : c.line,
                  borderBottomWidth: 4,
                  borderBottomColor: col,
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
        <T v="caption" muted>
          {pain !== undefined ? painNote(pain) : '0 = không đau · 10 = đau nhất. Ghi mỗi ngày để thấy mình tiến bộ.'}
        </T>
      </Card>

      {tip ? (
        <Card
          onPress={() => router.push({ pathname: '/tips/[id]', params: { id: condition.id } })}
          accessibilityLabel={`Mẹo hôm nay: ${tip.title}`}
        >
          <Row between>
            <Row gap={8}>
              <Icon name="sun" size={18} color={c.a} />
              <T v="micro" accent>
                Mẹo hôm nay
              </T>
            </Row>
            <EvidenceBadge level={tip.level} />
          </Row>
          <T v="headline">{tip.title}</T>
          <T v="body" muted numberOfLines={2}>
            {tip.body}
          </T>
          <T v="caption" accent weight="semibold">
            Xem mẹo, thuốc, dân gian →
          </T>
        </Card>
      ) : null}

      <Card
        onPress={() => router.push('/(tabs)/body')}
        accessibilityLabel="Đau chỗ khác? Chạm vào vùng đau trên cơ thể"
      >
        <Row gap={12}>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: c.at,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="crosshair" size={22} color={c.a} />
          </View>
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
        {POPULAR.map((id) => (
          <PopularCard key={id} id={id} />
        ))}
      </ScrollView>
    </Screen>
  );
}
