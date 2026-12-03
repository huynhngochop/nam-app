import React from 'react';
import { router } from 'expo-router';
import { Card, Chip, Chips, ListItem, Row, Segmented, T, type ThemePref } from '@nam/ui';
import { LEVELS } from '../../src/content';
import { GOALS } from '../../src/plan';
import { isLearned } from '../../src/srs';
import type { Lang } from '../../src/i18n';
import { useBun } from '../../src/store';
import { TabScreen, useT } from '../../src/ui';

/** Tôi: ngôn ngữ giao diện, trình độ, mục tiêu, giao diện sáng tối, thống kê, nguồn dữ liệu. */
export default function Me() {
  const { L, A } = useT();
  const lang = useBun((s) => s.lang);
  const level = useBun((s) => s.level);
  const goal = useBun((s) => s.goal);
  const theme = useBun((s) => s.theme);
  const cards = useBun((s) => s.cards);
  const days = useBun((s) => s.studyDays.length);
  const set = useBun((s) => s.set);
  const studied = Object.values(cards).filter((k) => k.reps > 0).length;
  const learned = Object.values(cards).filter(isLearned).length;

  return (
    <TabScreen>
      <T v="display" style={{ paddingTop: 12 }}>
        {L('tabMe')}
      </T>

      <Card>
        <T v="headline">{L('stats')}</T>
        <Row between>
          <T v="body">{L('days')}</T>
          <T v="headline">{days}</T>
        </Row>
        <Row between>
          <T v="body">{L('sentencesWord')}</T>
          <T v="headline">{studied}</T>
        </Row>
        <Row between>
          <T v="body">{L('learned')}</T>
          <T v="headline">{learned}</T>
        </Row>
      </Card>

      <T v="headline">Ngôn ngữ giao diện · Interface language</T>
      <Segmented<Lang>
        options={[
          { key: 'vi', label: 'Tiếng Việt' },
          { key: 'en', label: 'English' },
          { key: 'bi', label: 'Song ngữ' },
        ]}
        value={lang}
        onChange={(v) => set({ lang: v })}
      />

      <T v="headline">{L('level')}</T>
      <Chips>
        {LEVELS.map((x) => (
          <Chip
            key={x}
            label={x === 'N0' ? L('beginner') : x}
            selected={level === x}
            onPress={() => set({ level: x })}
          />
        ))}
      </Chips>

      <T v="headline">{L('dailyGoal')}</T>
      <Chips>
        {GOALS.map((g) => (
          <Chip key={g} label={`${g} ${L('sentencesPerDay')}`} selected={goal === g} onPress={() => set({ goal: g })} />
        ))}
      </Chips>

      <T v="headline">{L('theme')}</T>
      <Segmented<ThemePref>
        options={[
          { key: 'system', label: 'Auto' },
          { key: 'light', label: '☀' },
          { key: 'dark', label: '☾' },
        ]}
        value={theme}
        onChange={(v) => set({ theme: v })}
      />

      <Card style={{ paddingVertical: 4, gap: 0 }}>
        <ListItem title={A('credits')} onPress={() => router.push('/credits')} chevron divider={false} />
      </Card>
    </TabScreen>
  );
}
