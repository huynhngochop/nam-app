import React, { useEffect } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppBar, Badge, Card, EmptyState, Row, T, useTheme, useToast } from '@nam/ui';
import { template } from '../../src/content';
import { templateItems } from '../../src/items';
import { speakQueue, stopAudio } from '../../src/audio';
import { pick } from '../../src/i18n';
import { Btn, JpText, Meaning, SpeakButton, StudyScreen, useT } from '../../src/ui';

/** Văn mẫu: từng dòng có giọng đọc (mỗi vai một giọng), nghe cả bài, luyện đọc thuộc. */
export default function TemplateDetail() {
  const { c } = useTheme();
  const { lang, L, A } = useT();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = template(String(id ?? ''));
  useEffect(() => () => stopAudio(), []);
  if (!t)
    return (
      <StudyScreen>
        <AppBar onBack={() => router.back()} />
        <EmptyState icon="search" title={L('notFound')} action={A('back')} onAction={() => router.back()} />
      </StudyScreen>
    );
  const items = templateItems(t.id);
  return (
    <StudyScreen
      actions={
        <Row gap={8}>
          <View style={{ flex: 1 }}>
            <Btn
              title={A('playAll')}
              icon="play"
              variant="secondary"
              full
              onPress={() => {
                if (!speakQueue(items)) toast(L('noAudio'));
              }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Btn
              title={A('practiceThis')}
              icon="mic"
              full
              onPress={() => router.push({ pathname: '/recall', params: { tpl: t.id } })}
            />
          </View>
        </Row>
      }
    >
      <AppBar title={pick(lang, t)} onBack={() => router.back()} />
      <Row gap={8} wrap>
        <Badge label={t.level} tone="accent" />
        <Badge label={t.keigo} />
      </Row>
      <T v="caption" muted>
        {t.ctx}
      </T>
      {items.map((it, i) => (
        <Card key={it.id}>
          <Row gap={10}>
            <View
              style={{
                width: 26,
                height: 26,
                borderRadius: 13,
                backgroundColor: t.lines[i].speaker === 'A' ? c.at : c.surface2,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <T v="caption" color={t.lines[i].speaker === 'A' ? c.a : c.a2}>
                {t.lines[i].speaker}
              </T>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <JpText ruby={it.ruby} size={18} />
              <Meaning pair={it} v="caption" />
            </View>
            <SpeakButton path={it.path} reading={it.reading} />
          </Row>
        </Card>
      ))}
    </StudyScreen>
  );
}
