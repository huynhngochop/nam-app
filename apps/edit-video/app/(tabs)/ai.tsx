import React, { useEffect } from 'react';
import { InteractionManager, View } from 'react-native';
import { router } from 'expo-router';
import { AppBar, Banner, Card, Icon, ListItem, Screen, T, radius, useTheme, type IconName } from '@nam/ui';
import { aiAvailable, type AiKind } from '../../src/ai';
import { cleanUnusedAiFiles } from '../../src/ai/files';
import { ai } from '../../src/i18n/ai';

const TOOLS: { kind: AiKind; icon: IconName }[] = [
  { kind: 'face-swap', icon: 'user-check' },
  { kind: 'costume', icon: 'star' },
  { kind: 'remove-bg', icon: 'scissors' },
  { kind: 'photo-3d', icon: 'layers' },
  { kind: 'cartoon', icon: 'feather' },
  { kind: 'style', icon: 'aperture' },
  { kind: 'enhance', icon: 'maximize' },
];

function ToolCard({ kind, icon }: { kind: AiKind; icon: IconName }) {
  const { c } = useTheme();
  const tool = ai.tools[kind];
  return (
    <Card onPress={() => router.push(`/ai/${kind}`)} accessibilityLabel={tool.title}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: radius.sm,
            backgroundColor: c.at,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={icon} size={22} color={c.a} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T v="headline">{tool.title}</T>
          <T v="caption" muted>
            {tool.sub}
          </T>
        </View>
        <Icon name="chevron-right" color={c.inkMuted} />
      </View>
    </Card>
  );
}

/** Tab AI: danh sách công cụ chạy trên máy, cam kết dùng khuôn mặt và báo cáo. */
export default function AiHub() {
  useEffect(() => {
    // Dọn ảnh AI không còn dự án nào dùng, sau khi màn đã hiện.
    const task = InteractionManager.runAfterInteractions(cleanUnusedAiFiles);
    return () => task.cancel();
  }, []);
  return (
    <Screen scroll>
      <AppBar title={ai.hub.title} large />
      <T muted>{ai.hub.sub}</T>
      {aiAvailable ? null : <Banner tone="negative" icon="alert-circle" text={ai.hub.unavailable} />}
      {TOOLS.map((t) => (
        <ToolCard key={t.kind} kind={t.kind} icon={t.icon} />
      ))}
      <View style={{ marginTop: 8 }}>
        <ListItem
          title={ai.hub.consent}
          subtitle={ai.hub.consentSub}
          chevron
          onPress={() => router.push('/ai/consent')}
        />
        <ListItem
          title={ai.hub.report}
          subtitle={ai.hub.reportSub}
          chevron
          divider={false}
          onPress={() => router.push('/ai/report')}
        />
      </View>
    </Screen>
  );
}
