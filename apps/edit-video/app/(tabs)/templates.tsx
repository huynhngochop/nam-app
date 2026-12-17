import React, { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { AppBar, Chip, Chips, EmptyState, Screen, SearchField, useLayout } from '@nam/ui';
import { ASPECTS, type AspectRatio as Aspect } from '../../src/editor/model';
import { MOODS, searchTemplates, type TemplateSummary } from '../../src/ui/templateSource';
import { TemplateTile } from '../../src/ui/components';
import { t } from '../../src/i18n';

const GAP = 12;

export default function Templates() {
  const layout = useLayout();
  const [text, setText] = useState('');
  const [aspect, setAspect] = useState<Aspect | null>(null);
  const [mood, setMood] = useState<string | null>(null);
  // Gõ phím không chặn giao diện: kết quả tính lại theo giá trị hoãn.
  const q = useDeferredValue(text);
  const data = useMemo(() => searchTemplates({ text: q, aspect, mood }), [q, aspect, mood]);

  const cols = layout.columns(2);
  const width = Math.min(layout.width, layout.readableWidth) - layout.gutter * 2;
  const tileW = Math.floor((width - GAP * (cols - 1)) / cols);
  const open = useCallback((id: string) => router.push({ pathname: '/template/[id]', params: { id } }), []);
  const render = useCallback(
    ({ item }: { item: TemplateSummary }) => (
      <View style={{ paddingBottom: 16 }}>
        <TemplateTile item={item} width={tileW} onPress={open} />
      </View>
    ),
    [tileW, open],
  );

  return (
    <Screen>
      <AppBar title={t.templates.title} large />
      <SearchField value={text} onChangeText={setText} placeholder={t.templates.search} />
      <Chips scroll>
        <Chip label={t.templates.all} selected={!aspect} onPress={() => setAspect(null)} />
        {ASPECTS.map((a) => (
          <Chip key={a} label={a} selected={aspect === a} onPress={() => setAspect(aspect === a ? null : a)} />
        ))}
      </Chips>
      <Chips scroll>
        {MOODS.map((m) => (
          <Chip key={m} label={m} selected={mood === m} onPress={() => setMood(mood === m ? null : m)} />
        ))}
      </Chips>
      <View style={{ flex: 1 }}>
        <FlashList
          data={data}
          numColumns={cols}
          keyExtractor={(x) => x.id}
          renderItem={render}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<EmptyState icon="search" title={t.templates.empty} body={t.templates.emptyBody} />}
        />
      </View>
    </Screen>
  );
}
