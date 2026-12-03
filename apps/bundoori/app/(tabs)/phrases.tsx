import React, { useState } from 'react';
import { router } from 'expo-router';
import { Badge, Card, ListItem, Segmented, T, Thumb } from '@nam/ui';
import { templates, type Template } from '../../src/content';
import { pick } from '../../src/i18n';
import { TabScreen, useT } from '../../src/ui';

/** 5 · Văn mẫu hằng ngày và công việc. */
export default function Phrases() {
  const { lang, L } = useT();
  const [cat, setCat] = useState<Template['cat']>('daily');
  const list = templates(cat);
  return (
    <TabScreen>
      <T v="display" style={{ paddingTop: 12 }}>
        {L('tabPhrases')}
      </T>
      <Segmented
        options={[
          { key: 'daily', label: L('daily') },
          { key: 'work', label: L('work') },
        ]}
        value={cat}
        onChange={setCat}
      />
      <Card style={{ paddingVertical: 4, gap: 0 }}>
        {list.map((t, i) => (
          <ListItem
            key={t.id}
            left={<Thumb icon={t.cat === 'work' ? 'briefcase' : 'message-circle'} />}
            title={pick(lang, t)}
            subtitle={`${t.level} · ${t.lines.length} ${L('sentencesWord')}`}
            right={<Badge label={t.keigo} />}
            onPress={() => router.push({ pathname: '/template/[id]', params: { id: t.id } })}
            chevron
            divider={i < list.length - 1}
          />
        ))}
      </Card>
    </TabScreen>
  );
}
