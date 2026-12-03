import React from 'react';
import { router } from 'expo-router';
import { AppBar, Card, ListItem } from '@nam/ui';
import { grammarList, grammarSentences } from '../../src/content';
import { pick } from '../../src/i18n';
import { StudyScreen, useT } from '../../src/ui';

/** Danh sách mẫu ngữ pháp, mỗi mẫu học qua các câu ví dụ có giọng đọc. */
export default function GrammarList() {
  const { lang, L } = useT();
  const list = grammarList();
  return (
    <StudyScreen>
      <AppBar title={L('grammar')} onBack={() => router.back()} />
      <Card style={{ paddingVertical: 4, gap: 0 }}>
        {list.map((g, i) => (
          <ListItem
            key={g.id}
            title={g.pattern}
            subtitle={`${g.level} · ${pick(lang, g)} · ${grammarSentences(g.id).length} ${L('sentencesWord')}`}
            onPress={() => router.push({ pathname: '/grammar/[id]', params: { id: g.id } })}
            chevron
            divider={i < list.length - 1}
          />
        ))}
      </Card>
    </StudyScreen>
  );
}
