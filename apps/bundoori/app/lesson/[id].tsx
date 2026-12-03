import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppBar, Card, Chip, Chips, EmptyState, Row, StepBar, T, Thumb, useTheme } from '@nam/ui';
import { grammar, unitSentences, units, word } from '../../src/content';
import { parseUnitKey, sentenceItem } from '../../src/items';
import { pick } from '../../src/i18n';
import { Btn, JpText, Meaning, SpeakButton, StudyScreen, useT } from '../../src/ui';

/** 7 · Học câu mẫu của một bài: hình, câu có furigana, romaji, nghĩa, từ trong câu, ngữ pháp, nghe và đọc theo. */
export default function Lesson() {
  const { c } = useTheme();
  const { lang, L, A } = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const key = parseUnitKey(String(id ?? ''));
  const list = useMemo(() => (key ? unitSentences(key.level, key.n) : []), [key?.level, key?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const [idx, setIdx] = useState(0);
  const [furi, setFuri] = useState(true);
  const [romaji, setRomaji] = useState(false);
  const [showMeaning, setShowMeaning] = useState(true);

  if (!key || !list.length)
    return (
      <StudyScreen>
        <AppBar onBack={() => router.back()} />
        <EmptyState icon="search" title={L('notFound')} action={A('back')} onAction={() => router.back()} />
      </StudyScreen>
    );

  const unit = units(key.level).find((u) => u.n === key.n)!;
  const s = list[Math.min(idx, list.length - 1)];
  const item = sentenceItem(s.id)!;
  const last = idx >= list.length - 1;

  return (
    <StudyScreen
      actions={
        <Row gap={8}>
          <SpeakButton path={item.path} reading={item.reading} />
          <SpeakButton path={item.path} reading={item.reading} rate={0.7} />
          <View style={{ flex: 1 }}>
            {last ? (
              <Btn
                title={A('readAlong')}
                icon="mic"
                full
                onPress={() =>
                  router.replace({ pathname: '/recall', params: { ids: list.map((x) => x.id).join(',') } })
                }
              />
            ) : (
              <Btn title={A('next')} icon="arrow-right" full onPress={() => setIdx(idx + 1)} />
            )}
          </View>
        </Row>
      }
    >
      <AppBar
        title={`${L('lesson')} ${unit.n} · ${pick(lang, unit)}`}
        onBack={() => (idx > 0 ? setIdx(idx - 1) : router.back())}
      />
      <StepBar count={list.length} index={idx} />
      <View
        style={{
          height: 140,
          borderRadius: 18,
          backgroundColor: c.at,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Thumb icon={item.icon} size={84} bg="transparent" />
      </View>
      <JpText ruby={s.ruby} size={26} furigana={furi} />
      {romaji ? (
        <T v="body" muted>
          {s.romaji}
        </T>
      ) : null}
      {showMeaning ? <Meaning pair={s} v="headline" /> : null}
      <Chips>
        <Chip label={L('furigana')} selected={furi} onPress={() => setFuri(!furi)} />
        <Chip label={L('romaji')} selected={romaji} onPress={() => setRomaji(!romaji)} />
        <Chip label={L('meaningToggle')} selected={showMeaning} onPress={() => setShowMeaning(!showMeaning)} />
      </Chips>

      {s.words.length ? (
        <Card variant="fill">
          <T v="micro" muted>
            {L('wordsInSentence')}
          </T>
          {s.words.map((wid) => {
            const w = word(wid);
            if (!w) return null;
            return (
              <Row key={wid} gap={10}>
                <JpText ruby={w.ruby} size={17} />
                <T v="body" style={{ flex: 1 }}>
                  {pick(lang, w)}
                </T>
              </Row>
            );
          })}
        </Card>
      ) : null}
      {s.grammar.map((gid) => {
        const g = grammar(gid);
        if (!g) return null;
        return (
          <Card
            key={gid}
            variant="tint"
            onPress={() => router.push({ pathname: '/grammar/[id]', params: { id: gid } })}
          >
            <Row between>
              <T v="headline">{g.pattern}</T>
              <T v="caption" accent>
                {A('seeGrammar')} →
              </T>
            </Row>
            <T v="caption">{pick(lang, g)}</T>
          </Card>
        );
      })}
    </StudyScreen>
  );
}
