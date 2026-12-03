import React from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppBar, Card, EmptyState, Row, T, Thumb } from '@nam/ui';
import { grammar, grammarSentences } from '../../src/content';
import { sentenceItem } from '../../src/items';
import { pick } from '../../src/i18n';
import { Btn, JpText, Meaning, SpeakButton, StudyScreen, useT } from '../../src/ui';

/** 9 · Ngữ pháp qua câu: mẫu, công thức, ghi chú, các câu ví dụ có hình và giọng đọc, đọc theo cả bài. */
export default function GrammarDetail() {
  const { lang, L, A } = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const g = grammar(String(id ?? ''));
  if (!g)
    return (
      <StudyScreen>
        <AppBar onBack={() => router.back()} />
        <EmptyState icon="search" title={L('notFound')} action={A('back')} onAction={() => router.back()} />
      </StudyScreen>
    );
  const list = grammarSentences(g.id);
  return (
    <StudyScreen
      actions={
        <Btn
          title={A('readAlong')}
          icon="mic"
          full
          onPress={() => router.push({ pathname: '/recall', params: { ids: list.map((s) => s.id).join(',') } })}
        />
      }
    >
      <AppBar title={`${L('grammar')} ${g.level}`} onBack={() => router.back()} />
      <Card variant="accent">
        <T v="display">{g.pattern}</T>
        <T v="headline">{pick(lang, g)}</T>
        <T v="caption">{g.formula}</T>
      </Card>
      <T v="body">{g.note}</T>
      {list.map((s) => {
        const it = sentenceItem(s.id)!;
        return (
          <Card key={s.id}>
            <Row gap={12}>
              <Thumb icon={it.icon} />
              <View style={{ flex: 1, gap: 4 }}>
                <JpText ruby={s.ruby} size={19} />
                <Meaning pair={s} v="caption" />
              </View>
              <SpeakButton path={it.path} reading={it.reading} />
            </Row>
          </Card>
        );
      })}
    </StudyScreen>
  );
}
