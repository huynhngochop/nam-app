import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Chip, Chips, Radio, Screen, T, useTheme } from '@nam/ui';
import { Btn } from '../src/ui';
import { action, STR, type Lang } from '../src/i18n';
import { LEVEL_INFO, LEVELS, type Level } from '../src/content';
import { GOALS, type Goal } from '../src/plan';
import { useBun } from '../src/store';

const LANGS: { id: Lang; name: string; desc: string }[] = [
  { id: 'vi', name: 'Tiếng Việt', desc: 'Toàn bộ giao diện tiếng Việt' },
  { id: 'en', name: 'English', desc: 'Full English interface' },
  {
    id: 'bi',
    name: 'Song ngữ · Bilingual',
    desc: 'Chỗ hẹp: tiếng Anh, chạm xem tiếng Việt. Nút và link: đủ 2 thứ tiếng.',
  },
];
const MINUTES: Record<Goal, number> = { 5: 3, 10: 7, 20: 15 };

/** 1 · Chọn ngôn ngữ giao diện, trình độ, mục tiêu mỗi ngày. Màn này không có quảng cáo. */
export default function Onboarding() {
  const { c } = useTheme();
  const init = useBun.getState();
  const save = useBun((s) => s.set);
  const [lang, setLang] = useState<Lang>(init.lang);
  const [level, setLevel] = useState<Level>(init.level);
  const [goal, setGoal] = useState<Goal>(init.goal);
  const t = (k: keyof typeof STR) => (lang === 'vi' ? STR[k].vi : STR[k].en);

  const finish = () => {
    save({ lang, level, goal, onboarded: true });
    router.replace('/(tabs)/today');
  };

  return (
    <Screen
      scroll
      footer={<Btn title={action(lang, 'startLearning')} onPress={finish} full />}
      edges={['top', 'bottom']}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 16 }}>
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: 14,
            backgroundColor: c.a,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <T v="title" color={c.onAccent}>
            文
          </T>
        </View>
        <View style={{ flex: 1 }}>
          <T v="title">Bundoori</T>
          <T v="caption" muted>
            {t('welcome')}
          </T>
        </View>
      </View>

      <T v="headline">Ngôn ngữ giao diện · Interface language</T>
      {LANGS.map((l) => (
        <Pressable
          key={l.id}
          onPress={() => setLang(l.id)}
          accessibilityRole="radio"
          accessibilityState={{ selected: lang === l.id }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            padding: 14,
            borderRadius: 14,
            backgroundColor: c.surface,
            borderWidth: lang === l.id ? 2 : 1,
            borderColor: lang === l.id ? c.a : c.line,
          }}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <T v="headline">{l.name}</T>
            <T v="caption" muted>
              {l.desc}
            </T>
          </View>
          <Radio on={lang === l.id} />
        </Pressable>
      ))}

      <T v="headline">{t('level')}</T>
      <Chips>
        {LEVELS.map((lv) => (
          <Chip
            key={lv}
            label={lv === 'N0' ? t('beginner') : lv}
            selected={level === lv}
            onPress={() => setLevel(lv)}
          />
        ))}
      </Chips>
      <T v="caption" muted>
        {lang === 'vi' ? LEVEL_INFO[level].goalVi : LEVEL_INFO[level].goalEn} · {LEVEL_INFO[level].size}
      </T>

      <T v="headline">{t('dailyGoal')}</T>
      <Chips>
        {GOALS.map((g) => (
          <Chip
            key={g}
            label={`${g} ${t('sentencesPerDay')} · ~${MINUTES[g]}′`}
            selected={goal === g}
            onPress={() => setGoal(g)}
          />
        ))}
      </Chips>
    </Screen>
  );
}
