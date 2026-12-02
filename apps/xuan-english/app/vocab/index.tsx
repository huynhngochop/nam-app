import React, { useMemo, useState } from 'react';
import { router } from 'expo-router';
import {
  AppBar,
  Button,
  Card,
  Chip,
  Chips,
  EmptyState,
  Grid,
  ListItem,
  ProgressBar,
  Row,
  Screen,
  T,
  useTheme,
} from '@nam/ui';
import { useXuan } from '../../src/store';
import { allDecks, deckProgress, vocabStats } from '../../src/vocab';
import { FooterAd } from '../../src/ui-bits';

type Tab = 'decks' | 'mine';

/** 19 · Từ vựng: thẻ đến hạn, bộ theo chủ đề, "Từ của tôi". Màn không có thanh menu → quảng cáo dưới cùng. */
export default function Vocab() {
  const { c } = useTheme();
  const cards = useXuan((s) => s.cards);
  const phrases = useXuan((s) => s.phrases);
  const [tab, setTab] = useState<Tab>('decks');
  const st = useMemo(() => vocabStats(cards), [cards]);
  const decks = allDecks();

  return (
    <Screen
      scroll
      footer={
        <>
          <Button
            title={st.due ? `Ôn ${st.due} thẻ đến hạn` : 'Học từ mới'}
            icon="layers"
            onPress={() => router.push('/vocab/review')}
          />
          <FooterAd />
        </>
      }
    >
      <AppBar title="Từ vựng" onBack={() => router.back()} />
      <Grid min={3} gap={8}>
        <Stat n={st.learned} label="đã học" />
        <Stat n={st.mastered} label="đã nhớ chắc" color={c.positive} />
        <Stat n={phrases.length} label="cụm tự lưu" color={c.a} />
      </Grid>
      <Chips>
        <Chip label="Theo chủ đề" selected={tab === 'decks'} onPress={() => setTab('decks')} />
        <Chip label="Từ của tôi" selected={tab === 'mine'} onPress={() => setTab('mine')} />
      </Chips>

      {tab === 'decks'
        ? decks.map((d) => {
            const n = deckProgress(d, cards);
            return (
              <Card key={d.id} onPress={() => router.push({ pathname: '/vocab/review', params: { deck: d.id } })}>
                <Row between>
                  <T v="headline">{d.title}</T>
                  <T v="caption" muted>
                    {n}/{d.words.length} từ
                  </T>
                </Row>
                <T v="caption" muted numberOfLines={1}>
                  {d.words
                    .slice(0, 3)
                    .map((w) => w.word)
                    .join(' · ')}
                </T>
                <ProgressBar value={n / d.words.length} color={c.positive} />
              </Card>
            );
          })
        : null}

      {tab === 'mine' ? (
        phrases.length ? (
          phrases.map((p) => <ListItem key={p.en} title={p.en} subtitle={p.vi || undefined} />)
        ) : (
          <EmptyState
            icon="bookmark"
            title="Chưa lưu cụm từ nào"
            body="Bấm “Lưu cụm từ” ở câu mẫu khi luyện nói hoặc ở bài viết đã chấm."
          />
        )
      ) : null}
    </Screen>
  );
}

function Stat({ n, label, color }: { n: number; label: string; color?: string }) {
  return (
    <Card>
      <T v="title" color={color}>
        {n}
      </T>
      <T v="caption" muted>
        {label}
      </T>
    </Card>
  );
}
