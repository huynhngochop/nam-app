import React from 'react';
import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { BottomTabBar, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { AdBanner, Icon, useAdaptiveTabOptions, useLayout, useToast, type IconName } from '@nam/ui';
import { label, STR, type Key } from '../../src/i18n';
import { useLang } from '../../src/store';

const TABS: { name: string; k: Key; icon: IconName }[] = [
  { name: 'today', k: 'tabToday', icon: 'home' },
  { name: 'learn', k: 'tabLearn', icon: 'book-open' },
  { name: 'review', k: 'tabReview', icon: 'repeat' },
  { name: 'phrases', k: 'tabPhrases', icon: 'file-text' },
  { name: 'me', k: 'tabMe', icon: 'user' },
];

/** Banner quảng cáo cố định ngay trên menu dưới, không cuộn theo nội dung. */
function TabBarWithAd(props: BottomTabBarProps) {
  return (
    <View>
      <AdBanner />
      <BottomTabBar {...props} />
    </View>
  );
}

export default function TabsLayout() {
  const opts = useAdaptiveTabOptions();
  const layout = useLayout();
  const lang = useLang();
  const toast = useToast();
  return (
    <Tabs screenOptions={opts} tabBar={layout.rail ? undefined : (p) => <TabBarWithAd {...p} />}>
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: label(lang, t.k),
            tabBarAccessibilityLabel: STR[t.k].vi,
            tabBarIcon: ({ color }) => <Icon name={t.icon} color={color} size={22} />,
          }}
          // Song ngữ: tên tab hiện tiếng Anh, nhấn giữ để xem tiếng Việt.
          listeners={{ tabLongPress: () => (lang === 'bi' ? toast(STR[t.k].vi) : undefined) }}
        />
      ))}
    </Tabs>
  );
}
