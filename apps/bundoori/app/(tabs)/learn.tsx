import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import {
  Badge,
  Card,
  Chip,
  Chips,
  Grid,
  ListItem,
  ProgressBar,
  SectionHeader,
  T,
  Thumb,
  useTheme,
  type IconName,
} from '@nam/ui';
import { LEVEL_INFO, LEVELS, sentences, unitSentences, units, type Level } from '../../src/content';
import { learnedRatio, UNLOCK_RATIO } from '../../src/plan';
import { pick } from '../../src/i18n';
import { useBun } from '../../src/store';
import { TabScreen, useT } from '../../src/ui';

/** 4 · Học: lộ trình Nhập môn → N1, lối vào bảng chữ cái, từ vựng, ngữ pháp và các bài câu mẫu. */
export default function Learn() {
  const { c } = useTheme();
  const { lang, L } = useT();
  const myLevel = useBun((s) => s.level);
  const cards = useBun((s) => s.cards);
  const [lv, setLv] = useState<Level>(myLevel);

  const ids = useMemo(
    () =>
      sentences()
        .filter((s) => s.level === lv)
        .map((s) => s.id),
    [lv],
  );
  const ratio = useMemo(() => learnedRatio(ids, cards), [ids, cards]);
  const info = LEVEL_INFO[lv];
  const list = units(lv);
  const prevIdx = LEVELS.indexOf(lv) - 1;
  const prevIds = useMemo(
    () => (prevIdx >= 0 ? sentences().filter((s) => s.level === LEVELS[prevIdx]) : []).map((s) => s.id),
    [prevIdx],
  );
  const locked = prevIds.length > 0 && learnedRatio(prevIds, cards) < UNLOCK_RATIO && lv !== myLevel;

  return (
    <TabScreen>
      <T v="display" style={{ paddingTop: 12 }}>
        {L('tabLearn')}
      </T>
      <Chips scroll>
        {LEVELS.map((x) => (
          <Chip key={x} label={x === 'N0' ? L('beginner') : x} selected={lv === x} onPress={() => setLv(x)} />
        ))}
      </Chips>

      <Card variant="accent">
        <T v="headline">{pick(lang, info)}</T>
        <T v="caption">{lang === 'vi' ? info.goalVi : info.goalEn}</T>
        <ProgressBar value={ratio} color={c.onAccent} track="rgba(255,255,255,0.25)" />
        <T v="caption">
          {Math.round(ratio * 100)}% {L('learned')} · {info.size}
        </T>
      </Card>

      <Grid min={3} gap={8}>
        <Card onPress={() => router.push('/kana')}>
          <T v="title" accent>
            あ
          </T>
          <T v="headline">{L('alphabet')}</T>
        </Card>
        <Card onPress={() => router.push('/vocab')}>
          <T v="title" color={c.a2}>
            語
          </T>
          <T v="headline">{L('vocab')}</T>
        </Card>
        <Card onPress={() => router.push('/grammar')}>
          <T v="title" color={c.positive}>
            文
          </T>
          <T v="headline">{L('grammar')}</T>
        </Card>
      </Grid>

      <SectionHeader title={L('lessons')} />
      {locked ? (
        <Card variant="tint">
          <T v="caption">{L('levelLocked')}</T>
        </Card>
      ) : null}
      {list.length ? (
        <Card style={{ paddingVertical: 4, gap: 0 }}>
          {list.map((u, i) => {
            const uids = unitSentences(lv, u.n).map((s) => s.id);
            const done = learnedRatio(uids, cards);
            const started = uids.some((id) => cards[id]);
            return (
              <ListItem
                key={u.n}
                left={<Thumb icon={u.icon as IconName} />}
                title={`${L('lesson')} ${u.n} · ${pick(lang, u)}`}
                subtitle={`${uids.length} ${L('sentencesWord')} · ${Math.round(done * 100)}% ${L('learned')}`}
                right={started && done < 1 ? <Badge label={L('start')} tone="accent" /> : undefined}
                onPress={() => router.push({ pathname: '/lesson/[id]', params: { id: `${lv}-${u.n}` } })}
                chevron
                divider={i < list.length - 1}
              />
            );
          })}
        </Card>
      ) : (
        <View style={{ paddingVertical: 24, alignItems: 'center' }}>
          <T v="body" muted>
            {L('comingSoon')}
          </T>
        </View>
      )}
    </TabScreen>
  );
}
