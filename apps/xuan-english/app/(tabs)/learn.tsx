import React, { useMemo } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import {
  AppBar,
  Badge,
  Card,
  Grid,
  Icon,
  ListItem,
  ProgressBar,
  Row,
  Screen,
  SectionHeader,
  T,
  Thumb,
  useTheme,
} from '@nam/ui';
import { useXuan } from '../../src/store';
import { overallOf } from '../../src/plan';
import { fillBands, levelOf } from '../../src/plan4';
import { weakestSkill, type Skill } from '../../src/assessment';
import { vocabStats } from '../../src/vocab';
import { GRAMMAR, recommendGrammar } from '../../src/grammar';
import { writingRequired } from '../../src/writing';

const SKILL_CARD: { k: Skill; title: string; sub: string; path: '/listen' | '/read' | '/write' | '/speak' }[] = [
  { k: 'L', title: 'Nghe', sub: 'Điền form · chọn đáp án · ghi chú', path: '/listen' },
  { k: 'R', title: 'Đọc', sub: 'TFNG · nối tiêu đề · chọn đáp án', path: '/read' },
  { k: 'W', title: 'Viết', sub: 'Task 1 biểu đồ · Task 2 nghị luận · AI chấm', path: '/write' },
  { k: 'S', title: 'Nói', sub: '1:1 với giám khảo AI · có gợi ý khi bí ý', path: '/speak' },
];

/** 17 · Học: 4 kỹ năng thi + nền tảng (Từ vựng, Ngữ pháp) + thi thử đủ 4 kỹ năng. */
export default function Learn() {
  const { c } = useTheme();
  const skills = useXuan((s) => s.skills);
  const bands = useXuan((s) => s.bands);
  const goal = useXuan((s) => s.goal);
  const cards = useXuan((s) => s.cards);
  const errors = useXuan((s) => s.errors);
  const grammarDone = useXuan((s) => s.grammarDone);
  const known = skills?.bands ?? {};
  const level = levelOf(known, overallOf(bands));
  const shown = fillBands(known, level);
  const target = goal?.target ?? 7;
  const reqW = writingRequired(level);
  const weak = weakestSkill(reqW ? shown : { L: shown.L, R: shown.R, S: shown.S });
  const vs = useMemo(() => vocabStats(cards), [cards]);
  const gram = useMemo(() => recommendGrammar(errors, grammarDone, level), [errors, grammarDone, level]);
  const gDone = Object.keys(grammarDone).length;

  return (
    <Screen scroll>
      <AppBar large title="Học" />
      <SectionHeader title="4 kỹ năng thi" />
      <Grid min={2} gap={10}>
        {SKILL_CARD.map((s) => {
          const b = shown[s.k];
          const pct = Math.max(0.05, Math.min(1, (b - 3) / Math.max(0.5, target - 3)));
          const isWeak = s.k === weak;
          const opt = s.k === 'W' && !reqW;
          return (
            <Card
              key={s.k}
              onPress={() => router.push(s.path)}
              style={isWeak ? { borderColor: c.a2, borderWidth: 2 } : undefined}
            >
              <Row between>
                <T v="headline">{s.title}</T>
                <T v="headline" color={isWeak ? c.a2 : c.a}>
                  {b.toFixed(1)}
                </T>
              </Row>
              <T v="caption" muted>
                {s.sub}
              </T>
              {isWeak ? (
                <T v="caption" weight="semibold" color={c.a2}>
                  Ưu tiên tuần này
                </T>
              ) : opt ? (
                <T v="caption" muted>
                  Tùy chọn tới band 5.0
                </T>
              ) : (
                <ProgressBar value={pct} />
              )}
            </Card>
          );
        })}
      </Grid>

      <SectionHeader title="Nền tảng" />
      <ListItem
        left={<Thumb icon="layers" color={c.positive} bg={c.surface2} />}
        title="Từ vựng"
        subtitle={`${vs.learned} từ đã học · ${vs.due} thẻ đến hạn hôm nay`}
        right={vs.due ? <Badge label={String(vs.due)} tone="positive" /> : undefined}
        onPress={() => router.push('/vocab')}
        chevron
      />
      <ListItem
        left={<Thumb icon="book-open" color={c.a} bg={c.at} />}
        title="Ngữ pháp"
        subtitle={`${GRAMMAR.length} bài · đã học ${gDone} · nên học: ${gram.lesson.title}`}
        onPress={() => router.push('/grammar')}
        chevron
      />

      <Card style={{ backgroundColor: '#121826', borderColor: '#121826' }} onPress={() => router.push('/test')}>
        <Row gap={12}>
          <View style={{ flex: 1, gap: 2 }}>
            <T v="headline" color="#ffffff">
              Thi thử đủ 4 kỹ năng
            </T>
            <T v="caption" color="#c9d0e3">
              Nghe · Đọc · Viết · Nói · làm từng phần, lưu giữa chừng được
            </T>
          </View>
          <Icon name="chevron-right" color="#ffffff" />
        </Row>
      </Card>
    </Screen>
  );
}
