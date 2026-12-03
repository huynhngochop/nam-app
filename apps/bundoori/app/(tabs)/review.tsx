import React, { useMemo } from 'react';
import { router } from 'expo-router';
import { Card, EmptyState, ListItem, Row, SectionHeader, T, useTheme } from '@nam/ui';
import { learningOrder } from '../../src/content';
import { dailyPlan } from '../../src/plan';
import { sentenceItem } from '../../src/items';
import { isLearned } from '../../src/srs';
import { useBun } from '../../src/store';
import { Btn, TabScreen, useT } from '../../src/ui';
import { plainOf } from '../../src/ruby';
import { pick } from '../../src/i18n';

const DAY = 86_400_000;

/** Ôn tập: số câu đến hạn, nút bắt đầu, câu sắp đến hạn. */
export default function Review() {
  const { c } = useTheme();
  const { lang, L, A } = useT();
  const cards = useBun((s) => s.cards);
  const goal = useBun((s) => s.goal);
  const now = Date.now();
  const plan = useMemo(() => dailyPlan(learningOrder(), cards, goal, now), [cards, goal, now]);
  const studied = Object.entries(cards).filter(([id, k]) => k.reps > 0 && !id.startsWith('t:') && !id.startsWith('w:'));
  const learned = studied.filter(([, k]) => isLearned(k)).length;
  const upcoming = studied
    .filter(([, k]) => k.due > now)
    .sort((a, b) => a[1].due - b[1].due)
    .slice(0, 8);

  return (
    <TabScreen>
      <T v="display" style={{ paddingTop: 12 }}>
        {L('tabReview')}
      </T>
      <Card variant="tint">
        <Row between>
          <T v="numeral" accent>
            {plan.reviews.length}
          </T>
          <T v="caption" muted>
            {studied.length} {L('sentencesWord')} · {learned} {L('learned')}
          </T>
        </Row>
        <T v="body">{L('dueReviews')}</T>
        <Btn
          title={A('start')}
          disabled={!plan.reviews.length}
          onPress={() => router.push({ pathname: '/recall', params: { mode: 'review' } })}
          full
        />
      </Card>

      {!studied.length ? (
        <EmptyState icon="repeat" title={L('nothingDue')} />
      ) : (
        <>
          <SectionHeader title={L('next')} />
          <Card style={{ paddingVertical: 4, gap: 0 }}>
            {upcoming.map(([id, k], i) => {
              const it = sentenceItem(id);
              if (!it) return null;
              const d = Math.max(1, Math.ceil((k.due - now) / DAY));
              return (
                <ListItem
                  key={id}
                  title={plainOf(it.ruby)}
                  subtitle={pick(lang, it)}
                  right={
                    <T v="caption" color={c.inkMuted}>
                      {d} {L('dayUnit')}
                    </T>
                  }
                  divider={i < upcoming.length - 1}
                />
              );
            })}
          </Card>
        </>
      )}
    </TabScreen>
  );
}
