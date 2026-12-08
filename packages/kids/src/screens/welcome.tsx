import React, { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { fonts } from '@nam/ui/src/tokens';
import { useKids } from '../config';
import { useKid } from '../store';
import { AGE_BANDS } from '../logic/rules';
import type { AgeBand, Character } from '../content/types';
import { Critter, Mascot } from '../ui/art';
import { Bob } from '../ui/scene';
import { BigButton, Bubble, KScreen, KText } from '../ui/kit';
import { say } from '../speech';

const AVATARS: { id: Character; label: string }[] = [
  { id: 'bear', label: 'Gấu' },
  { id: 'cat', label: 'Mèo' },
  { id: 'frog', label: 'Ếch' },
  { id: 'pig', label: 'Heo' },
];

export function WelcomeScreen() {
  const cfg = useKids();
  const { c } = cfg;
  const set = useKid((s) => s.set);
  const [step, setStep] = useState(0);
  const [avatar, setAvatar] = useState<Character>('bear');
  const [band, setBand] = useState<AgeBand>('b');
  const [name, setName] = useState('');

  if (step === 0) {
    return (
      <KScreen bg={c.soft}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Bob>
            <Mascot kind={cfg.mascot} size={190} />
          </Bob>
          <KText v="h2" color={c.accent}>
            {cfg.greeting.text}
          </KText>
          <KText v="hero" center>
            {cfg.name}
          </KText>
          <KText v="body" center muted>
            {cfg.lang === 'en' ? 'Học tiếng Anh qua tranh và truyện' : 'Học tiếng Nhật qua tranh và truyện'}
          </KText>
        </View>
        <BigButton
          label="Chạm để chơi"
          icon="play"
          tone="sun"
          onPress={() => {
            say(cfg.greeting.text, cfg.ttsLang);
            setStep(1);
          }}
        />
        <KText v="small" center muted>
          Không cần mạng · Không cần đăng nhập
        </KText>
      </KScreen>
    );
  }

  const note = AGE_BANDS.find((b) => b.id === band)?.note ?? '';
  return (
    <KScreen scroll>
      <Bubble
        line={{
          text: cfg.lang === 'en' ? "Hi! I'm Pip." : 'わたしは モモ！',
          romaji: cfg.lang === 'ja' ? 'watashi wa Momo!' : undefined,
          vi: 'Bé chọn một bạn thú làm hình của mình nhé!',
        }}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {AVATARS.map((a) => (
          <Pressable
            key={a.id}
            onPress={() => setAvatar(a.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected: avatar === a.id }}
            accessibilityLabel={a.label}
            style={{
              width: '47%',
              height: 116,
              borderRadius: 28,
              backgroundColor: c.card,
              borderWidth: 4,
              borderColor: avatar === a.id ? c.accent : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Critter who={a.id} size={74} />
            <KText v="small">{a.label}</KText>
          </Pressable>
        ))}
      </View>
      <KText v="h2">Bé mấy tuổi?</KText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {AGE_BANDS.map((b) => (
          <Pressable
            key={b.id}
            onPress={() => setBand(b.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected: band === b.id }}
            accessibilityLabel={`${b.range}, ${b.name}`}
            style={{
              width: '48%',
              minHeight: 64,
              borderRadius: 20,
              backgroundColor: band === b.id ? c.sun : c.card,
              borderBottomWidth: 4,
              borderBottomColor: c.line,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <KText v="h2">{b.range}</KText>
            <KText v="small" muted>
              {b.name}
            </KText>
          </Pressable>
        ))}
      </View>
      <KText v="small" muted>
        {note}
      </KText>
      <KText v="h2">Tên bé (bố mẹ nhập giúp)</KText>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="Ví dụ: Na"
        placeholderTextColor={c.muted}
        accessibilityLabel="Tên bé"
        maxLength={20}
        style={{
          minHeight: 56,
          borderRadius: 18,
          backgroundColor: c.card,
          borderWidth: 2,
          borderColor: c.line,
          paddingHorizontal: 16,
          fontSize: 20,
          fontFamily: fonts.bold,
          color: c.ink,
        }}
      />
      <BigButton
        label="Bắt đầu thôi!"
        onPress={() => {
          set({ onboarded: true, avatar, band, childName: name.trim() });
          router.replace('/(tabs)');
        }}
      />
    </KScreen>
  );
}
