import React, { useMemo } from 'react';
import { router } from 'expo-router';
import { AppBar, Badge, Card, ListItem, Screen, SectionHeader, T } from '@nam/ui';
import { useXuan } from '../../src/store';
import { GRAMMAR, recommendGrammar } from '../../src/grammar';
import { overallOf } from '../../src/plan';
import { levelOf } from '../../src/plan4';
import { FooterAd } from '../../src/ui-bits';

/** Danh sách bài ngữ pháp, bài nên học đặt đầu (chọn theo lỗi thật). */
export default function GrammarList() {
  const errors = useXuan((s) => s.errors);
  const done = useXuan((s) => s.grammarDone);
  const level = useXuan((s) => levelOf(s.skills?.bands ?? {}, overallOf(s.bands)));
  const rec = useMemo(() => recommendGrammar(errors, done, level), [errors, done, level]);
  const open = (id: string) => router.push({ pathname: '/grammar/[id]', params: { id } });

  return (
    <Screen scroll footer={<FooterAd />}>
      <AppBar title="Ngữ pháp" onBack={() => router.back()} />
      <Card variant="tint" onPress={() => open(rec.lesson.id)}>
        <T v="caption" muted>
          {rec.fromErrors ? `Nên học · từ ${rec.fromErrors} lỗi của bạn` : 'Nên học tiếp'}
        </T>
        <T v="headline">{rec.lesson.title}</T>
      </Card>
      <SectionHeader title="Tất cả bài" />
      {GRAMMAR.map((g) => {
        const d = done[g.id];
        return (
          <ListItem
            key={g.id}
            title={g.title}
            subtitle={`Band ${g.band.toFixed(1)}+ · ${g.quiz.length} câu luyện`}
            right={
              d ? (
                <Badge label={`${Math.round(d.score * 100)}%`} tone={d.score >= 0.8 ? 'positive' : 'warning'} />
              ) : undefined
            }
            onPress={() => open(g.id)}
            chevron
          />
        );
      })}
    </Screen>
  );
}
