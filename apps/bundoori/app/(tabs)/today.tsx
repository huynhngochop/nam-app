import React, { useMemo } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { dateKey } from '@nam/core';
import { Badge, Card, Icon, ListItem, Row, SectionHeader, T, Thumb, useTheme } from '@nam/ui';
import { learningOrder, sentence, templates } from '../../src/content';
import { dailyPlan, streak } from '../../src/plan';
import { sentenceItem } from '../../src/items';
import { useBun } from '../../src/store';
import { Btn, JpText, Lbl, Meaning, SpeakButton, TabScreen, Txt, useT } from '../../src/ui';
import { pick } from '../../src/i18n';

const prevDay = (d: string) => {
  const [y, m, day] = d.split('-').map(Number);
  return dateKey(new Date(y, m - 1, day - 1));
};

/** 2 · Hôm nay: câu của ngày, câu đến hạn ôn, câu mới theo mục tiêu, đọc to, văn mẫu. */
export default function Today() {
  const { c } = useTheme();
  const { lang, L, A } = useT();
  const cards = useBun((s) => s.cards);
  const goal = useBun((s) => s.goal);
  const level = useBun((s) => s.level);
  const studyDays = useBun((s) => s.studyDays);
  const today = dateKey(new Date());

  const plan = useMemo(() => dailyPlan(learningOrder(), cards, goal, Date.now()), [cards, goal]);
  const days = useMemo(() => streak(studyDays, today, prevDay), [studyDays, today]);
  const featuredId =
    plan.fresh[0] ?? plan.reviews[0] ?? learningOrder()[Number(today.slice(-2)) % learningOrder().length];
  const featured = sentenceItem(featuredId);
  const featuredSentence = sentence(featuredId);
  const studiedToday = studyDays.includes(today);
  const tpl = templates()[Number(today.slice(-2)) % templates().length];
  const hour = new Date().getHours();

  return (
    <TabScreen>
      <Row between style={{ paddingTop: 12 }}>
        <View>
          <T v="caption" muted>
            {hour < 11 ? 'おはようございます' : hour < 18 ? 'こんにちは' : 'こんばんは'}
          </T>
          <Txt k={hour < 11 ? 'greetMorning' : hour < 18 ? 'greetDay' : 'greetEvening'} v="title" />
        </View>
        <Row gap={6}>
          <Badge label={`${days} ${L('days')}`} tone={days > 0 ? 'warning' : 'neutral'} />
          <Badge label={level === 'N0' ? L('beginner') : level} tone="accent" />
        </Row>
      </Row>

      {featured && featuredSentence ? (
        <Card>
          <Row gap={10}>
            <Thumb icon={featured.icon} size={44} />
            <Lbl k="sentenceOfDay" muted />
          </Row>
          <JpText ruby={featured.ruby} size={24} />
          <Meaning pair={featured} />
          <Row gap={8}>
            <SpeakButton path={featured.path} reading={featured.reading} />
            <SpeakButton path={featured.path} reading={featured.reading} rate={0.7} />
            <View style={{ flex: 1 }}>
              <Btn
                title={A('learnThis')}
                size="md"
                full
                onPress={() =>
                  router.push({
                    pathname: '/lesson/[id]',
                    params: { id: `${featuredSentence.level}-${featuredSentence.unit}` },
                  })
                }
              />
            </View>
          </Row>
        </Card>
      ) : null}

      <SectionHeader title={L('todayPlan')} />
      {plan.paused ? (
        <Card variant="tint">
          <T v="caption">{L('pausedNew')}</T>
        </Card>
      ) : null}
      <Card style={{ paddingVertical: 4, gap: 0 }}>
        <ListItem
          left={<Thumb icon="repeat" />}
          title={`${plan.reviews.length} ${L('dueReviews')}`}
          subtitle={plan.reviews.length ? A('start') : L('done')}
          onPress={() => router.push({ pathname: '/recall', params: { mode: 'review' } })}
          chevron
        />
        <ListItem
          left={<Thumb icon="plus-circle" />}
          title={`${plan.fresh.length} ${L('newSentences')}`}
          subtitle={plan.fresh.length ? A('start') : L('done')}
          onPress={() => router.push({ pathname: '/recall', params: { mode: 'new' } })}
          chevron
        />
        <ListItem
          left={<Thumb icon="mic" />}
          title={L('readAloud')}
          subtitle={L('readAloudSub')}
          onPress={() => router.push('/aloud')}
          chevron
        />
        {tpl ? (
          <ListItem
            left={<Thumb icon={tpl.cat === 'work' ? 'briefcase' : 'message-circle'} />}
            title={`${L('tabPhrases')}: ${pick(lang, tpl)}`}
            subtitle={`${tpl.level} · ${tpl.keigo}`}
            onPress={() => router.push({ pathname: '/template/[id]', params: { id: tpl.id } })}
            chevron
            divider={false}
          />
        ) : null}
      </Card>
      {studiedToday && !plan.reviews.length && !plan.fresh.length ? (
        <Row gap={8}>
          <Icon name="check-circle" color={c.positive} />
          <T v="body">{L('allDone')}</T>
        </Row>
      ) : null}
    </TabScreen>
  );
}
