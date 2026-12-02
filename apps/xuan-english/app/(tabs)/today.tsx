import React, { useMemo } from 'react';
import { router } from 'expo-router';
import { dateKey } from '@nam/core';
import { Badge, Card, EmptyState, Icon, ListItem, ProgressBar, Row, Screen, T, Thumb, useTheme } from '@nam/ui';
import { daysBetween, overallOf, phaseOf, weekIndexOf } from '../../src/plan';
import { dailyLesson4, fillBands, levelOf, progress4, type Item4 } from '../../src/plan4';
import { dueCount, toRepair } from '../../src/loop';
import { streakDays, useXuan } from '../../src/store';
import { pickTopic } from '../../src/topics';
import { vocabStats } from '../../src/vocab';
import { recommendGrammar } from '../../src/grammar';
import { QTYPE_VI, weakestType } from '../../src/practice';
import { weakestSkill } from '../../src/assessment';
import { writingRequired } from '../../src/writing';
import { SkillBoxes } from '../../src/ui-bits';

const ICON: Record<Item4['kind'], React.ComponentProps<typeof Icon>['name']> = {
  vocab: 'layers',
  grammar: 'book-open',
  repair: 'rotate-ccw',
  listen: 'headphones',
  read: 'file-text',
  write: 'edit-3',
  speak: 'mic',
  mock: 'clock',
};

/** 16 · Hôm nay: giáo án trộn đủ 4 kỹ năng + từ vựng, ngữ pháp, sửa lỗi; Viết tùy chọn khi dưới 5.0. */
export default function Today() {
  const { c } = useTheme();
  const plan = useXuan((s) => s.plan);
  const goal = useXuan((s) => s.goal);
  const bands = useXuan((s) => s.bands);
  const skills = useXuan((s) => s.skills);
  const errors = useXuan((s) => s.errors);
  const done = useXuan((s) => s.done);
  const practiced = useXuan((s) => s.practiced);
  const cards = useXuan((s) => s.cards);
  const grammarDone = useXuan((s) => s.grammarDone);
  const logs = useXuan((s) => s.practiceLogs);
  const name = useXuan((s) => s.name);
  const today = dateKey(new Date());

  const repairs = useMemo(() => toRepair(errors), [errors]);
  const due = useMemo(() => dueCount(errors), [errors]);
  const known = useMemo(() => skills?.bands ?? {}, [skills]);
  const speaking = overallOf(bands);
  const level = levelOf(known, speaking);
  const shown = fillBands(known, level);
  const vocabDue = useMemo(() => vocabStats(cards).due, [cards]);
  const gram = useMemo(() => recommendGrammar(errors, grammarDone, level), [errors, grammarDone, level]);

  const items = useMemo(() => {
    if (!plan || !goal) return [];
    const wi = weekIndexOf(plan, today);
    const ph = phaseOf(plan, wi).part;
    const dayIndex = daysBetween(plan.createdAt, today);
    const wl = weakestType(logs, 'L');
    const wr = weakestType(logs, 'R');
    return dailyLesson4({
      dayIndex,
      minutes: goal.minutesPerDay,
      target: goal.target,
      known,
      speakingOverall: speaking,
      speakPart: ph === 'mock' ? (((dayIndex % 3) + 1) as 1 | 2 | 3) : ph,
      vocabDue,
      grammar: { id: gram.lesson.id, title: gram.lesson.title, fromErrors: gram.fromErrors },
      newErrors: repairs.length,
      dueRecalls: due,
      listeningType: wl ? QTYPE_VI[wl] : undefined,
      readingType: wr ? QTYPE_VI[wr] : undefined,
    });
  }, [plan, goal, today, known, speaking, vocabDue, gram, repairs.length, due, logs]);

  if (!plan || !goal)
    return (
      <Screen>
        <EmptyState
          icon="map"
          title="Chưa có lộ trình"
          body="Đặt mục tiêu để có giáo án mỗi ngày."
          action="Đặt mục tiêu"
          onAction={() => router.push('/goals')}
        />
      </Screen>
    );

  const doneToday = done[today] ?? [];
  const wi = weekIndexOf(plan, today);
  const streak = streakDays(done);
  const prog = progress4(items, doneToday);
  const reqW = writingRequired(level);
  const weak = weakestSkill(reqW ? shown : { L: shown.L, R: shown.R, S: shown.S });
  const focus = items.find((x) => !x.optional && x.skill && x.kind !== 'mock');

  const open = (it: Item4) => {
    const lesson = it.id;
    switch (it.kind) {
      case 'vocab':
        return router.push({ pathname: '/vocab/review', params: { lesson } });
      case 'grammar':
        return router.push({ pathname: '/grammar/[id]', params: { id: it.ref ?? '', lesson } });
      case 'repair':
        return router.push('/repair');
      case 'listen':
        return router.push({ pathname: '/listen', params: { lesson } });
      case 'read':
        return router.push({ pathname: '/read', params: { lesson } });
      case 'write':
        return router.push({ pathname: '/write', params: { lesson, short: it.optional ? '1' : '' } });
      case 'mock':
        if (it.skill === 'L') return router.push({ pathname: '/listen', params: { lesson, exam: '1' } });
        if (it.skill === 'R') return router.push({ pathname: '/read', params: { lesson, exam: '1' } });
        if (it.skill === 'W') return router.push({ pathname: '/write', params: { lesson, exam: '1' } });
        return router.push({ pathname: '/session', params: { kind: 'mock', mode: 'exam', lesson } });
      case 'speak':
        if (it.part === 2)
          return router.push({ pathname: '/part2', params: { topic: pickTopic(2, practiced).id, lesson } });
        return router.push({
          pathname: '/session',
          params: { kind: `part${it.part ?? 1}`, topic: pickTopic(it.part ?? 1, practiced).id, lesson },
        });
    }
  };

  return (
    <Screen scroll>
      <Row between style={{ marginTop: 8 }}>
        <T v="caption" muted style={{ flex: 1 }}>
          Tuần {wi + 1}/{plan.weeks} · Mục tiêu {goal.target.toFixed(1)}
        </T>
        <Badge label={`${streak} ngày liên tiếp`} tone={streak > 0 ? 'pro' : 'neutral'} />
      </Row>
      <T v="display">{name ? `Chào ${name}` : 'Hôm nay'}</T>

      <SkillBoxes bands={shown} weakest={weak} optional={reqW ? [] : ['W']} />
      {!skills ? (
        <Card variant="tint" onPress={() => router.push('/test')}>
          <Row gap={8}>
            <Icon name="clipboard" color={c.a} />
            <T v="body" style={{ flex: 1 }}>
              Làm bài kiểm tra Nghe · Đọc · Viết · Nói để giáo án chia giờ đúng cho từng kỹ năng.
            </T>
            <Icon name="chevron-right" color={c.inkMuted} />
          </Row>
        </Card>
      ) : null}

      <Card variant="accent">
        <Row between>
          <T v="caption">Giáo án hôm nay · {goal.minutesPerDay} phút</T>
          <T v="headline">
            {prog.done}/{prog.total} xong
          </T>
        </Row>
        <ProgressBar value={prog.total ? prog.done / prog.total : 0} color={c.a2} track="rgba(255,255,255,0.25)" />
        <T v="caption">
          {!reqW
            ? 'Giai đoạn xây nền: từ vựng và ngữ pháp cơ bản trước. Viết vào giáo án khi bạn đạt 5.0.'
            : focus?.skill === weak && weak
              ? `Hôm nay dồn vào ${focus.title.split(' ·')[0]} (kỹ năng yếu nhất). Ngữ pháp chọn theo lỗi của bạn.`
              : 'Ngữ pháp và từ vựng chọn theo lỗi thật của bạn khi nói và viết.'}
        </T>
      </Card>

      {items.map((it) => {
        const isDone = doneToday.includes(it.id);
        return (
          <ListItem
            key={it.id}
            left={
              <Thumb
                icon={isDone ? 'check' : ICON[it.kind]}
                color={isDone ? c.positive : it.optional ? c.inkMuted : c.a}
                bg={isDone || it.optional ? c.surface2 : c.at}
              />
            }
            title={it.title}
            subtitle={it.sub}
            titleColor={isDone || it.optional ? c.inkMuted : undefined}
            right={it.optional ? <Badge label="tùy chọn" tone="neutral" /> : undefined}
            onPress={() => open(it)}
            chevron={!it.optional}
          />
        );
      })}

      {due > 0 ? (
        <Card variant="tint">
          <Row gap={8}>
            <Icon name="target" color={c.a} />
            <T v="body" style={{ flex: 1 }}>
              {due} lỗi đến hạn sẽ được giám khảo gài lại trong buổi nói. Bạn sẽ không được báo trước.
            </T>
          </Row>
        </Card>
      ) : null}
    </Screen>
  );
}
