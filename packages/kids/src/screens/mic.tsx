import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { useKids } from '../config';
import { useKid, type Clip } from '../store';
import { fitsBand, micLeft, micSeconds } from '../logic/rules';
import { hush, say } from '../speech';
import { useClipPlayer, useVoiceRecorder } from '../recorder';
import { BigButton, Card, KScreen, KText, Pill, SettingsGear, TopBar } from '../ui/kit';
import { useContent } from './home';

const STARTERS = {
  en: ['I think…', 'Because…', 'I feel…', 'I can…'],
  ja: ['わたしは…', 'だって…', 'ぼくは…', 'じぶんで…'],
};

/** Mic Dũng Cảm: bé trả lời câu hỏi mở bằng lời của mình. Bản miễn phí 3 lượt (tổng cộng). */
export function MicScreen() {
  const { story: sid } = useLocalSearchParams<{ story?: string }>();
  const cfg = useKids();
  const { c } = cfg;
  const { stories } = useContent();
  const band = useKid((s) => s.band);
  const isPro = useKid((s) => s.isPro);
  const used = useKid((s) => s.micUsed);
  const recordMic = useKid((s) => s.recordMic);
  const romaji = useKid((s) => s.romaji);
  const rec = useVoiceRecorder();
  const [clip, setClip] = useState<string | null>(null);
  const player = useClipPlayer(clip);
  const left = micLeft(used, isPro);

  const question = useMemo(() => {
    const fromStory = stories.find((s) => s.id === sid);
    if (fromStory) return fromStory.micQ;
    const fit = stories.filter((s) => fitsBand(s.minBand, band));
    return fit[new Date().getDate() % fit.length].micQ;
  }, [stories, sid, band]);

  useEffect(() => {
    say(question.text, cfg.ttsLang);
    return () => hush();
  }, [question, cfg.ttsLang]);

  // Tự dừng khi quá thời gian gợi ý của lứa tuổi.
  useEffect(() => {
    if (rec.isRecording && rec.seconds >= micSeconds(band) + 30) {
      rec.stop().then(setClip);
    }
  }, [rec, band]);

  const press = async () => {
    if (rec.isRecording) {
      const uri = await rec.stop();
      if (uri) {
        setClip(uri);
        const c2: Clip = { uri, at: Date.now(), prompt: question.text };
        recordMic(c2);
      }
      return;
    }
    if (left <= 0) {
      router.push('/mic-limit');
      return;
    }
    setClip(null);
    hush();
    await rec.start();
  };

  const meter = Math.round(rec.level * 100);
  return (
    <KScreen bg={c.night}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <Pill label="Mic Dũng Cảm · Tự tin" />
        {isPro ? null : (
          <Pressable
            onPress={() => router.push('/mic-limit')}
            accessibilityRole="button"
            style={{
              minHeight: 40,
              justifyContent: 'center',
              backgroundColor: 'rgba(255,255,255,0.12)',
              borderRadius: 999,
              paddingHorizontal: 12,
            }}
          >
            <KText v="small" color="#fff">
              Còn {left}/3 lượt miễn phí
            </KText>
          </Pressable>
        )}
        <SettingsGear />
      </View>
      <Pressable
        onPress={() => say(question.text, cfg.ttsLang)}
        accessibilityRole="button"
        accessibilityLabel={`Nghe câu hỏi: ${question.text}`}
      >
        <KText v="h1" color="#fff">
          {question.text}
        </KText>
        {romaji && question.romaji ? (
          <KText v="small" color="#FFB3CC">
            {question.romaji}
          </KText>
        ) : null}
        <KText color="#D9D3EA">{question.vi} Bé nói ý của bé nhé!</KText>
      </Pressable>
      <Card bg="rgba(255,255,255,0.1)" style={{ borderBottomColor: 'transparent', gap: 8 }}>
        <KText v="small" color="#D9D3EA">
          Câu mồi — chạm để nghe
        </KText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {STARTERS[cfg.lang].map((s) => (
            <Pressable
              key={s}
              onPress={() => say(s, cfg.ttsLang)}
              accessibilityRole="button"
              style={{
                minHeight: 44,
                justifyContent: 'center',
                backgroundColor: '#fff',
                borderRadius: 14,
                paddingHorizontal: 12,
              }}
            >
              <KText v="body">{s}</KText>
            </Pressable>
          ))}
        </View>
      </Card>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <Pressable
          onPress={press}
          accessibilityRole="button"
          accessibilityLabel={rec.isRecording ? 'Dừng' : 'Bấm và nói'}
          style={{
            width: 150 + meter * 0.4,
            height: 150 + meter * 0.4,
            borderRadius: 999,
            backgroundColor: 'rgba(255,255,255,0.12)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View
            style={{
              width: 120,
              height: 120,
              borderRadius: 60,
              backgroundColor: c.warm,
              borderBottomWidth: 7,
              borderBottomColor: c.warmDark,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Feather name={rec.isRecording ? 'square' : 'mic'} size={52} color="#fff" />
          </View>
        </Pressable>
        <KText v="h2" color="#fff">
          {rec.denied
            ? 'Cần quyền micro (bố mẹ bật trong Cài đặt máy)'
            : rec.isRecording
              ? `Đang nghe bé nói… 0:${String(rec.seconds).padStart(2, '0')}`
              : clip
                ? 'Bé nói giỏi lắm!'
                : 'Bấm để nói'}
        </KText>
        <View style={{ width: '100%', gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <KText v="tiny" color="#D9D3EA">
              Thì thầm
            </KText>
            <KText v="tiny" color="#D9D3EA">
              To và rõ!
            </KText>
          </View>
          <View style={{ height: 20, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
            <View style={{ width: `${meter}%`, height: '100%', backgroundColor: c.sun, borderRadius: 10 }} />
          </View>
        </View>
      </View>
      {clip ? (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <BigButton label="Nghe lại" icon="play" tone="white" small style={{ flex: 1 }} onPress={player.play} />
          <BigButton
            label="Xong rồi!"
            icon="check"
            tone="green"
            small
            style={{ flex: 1 }}
            onPress={() => router.push('/(tabs)/stickers')}
          />
        </View>
      ) : null}
    </KScreen>
  );
}

function ClipRow({ clip }: { clip: Clip }) {
  const player = useClipPlayer(clip.uri);
  const { c } = useKids();
  return (
    <Pressable
      onPress={player.play}
      accessibilityRole="button"
      accessibilityLabel={`Nghe lại: ${clip.prompt}`}
      style={{
        minHeight: 52,
        borderRadius: 16,
        backgroundColor: 'rgba(255,255,255,0.12)',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 14,
      }}
    >
      <Feather name="play" size={20} color={c.sun} />
      <KText v="small" color="#fff" style={{ flex: 1 }} lines={1}>
        {clip.prompt}
      </KText>
    </Pressable>
  );
}

/** Hết 3 lượt nói miễn phí (tổng cộng): khen bé, cho nghe lại, mời đọc truyện. Không hiện giá. */
export function MicLimitScreen() {
  const cfg = useKids();
  const { c } = cfg;
  const clips = useKid((s) => s.clips);
  const used = useKid((s) => s.micUsed);
  const isPro = useKid((s) => s.isPro);
  const left = micLeft(used, isPro);
  return (
    <KScreen bg={c.night} scroll>
      <TopBar />
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 12 }}>
        {[0, 1, 2].map((i) => (
          <Feather key={i} name="star" size={64} color={i < Math.min(3, used) ? c.sun : 'rgba(255,255,255,0.2)'} />
        ))}
      </View>
      <KText v="h1" color="#fff" center>
        {left > 0 ? `Bé còn ${left} lượt nói miễn phí` : 'Bé đã nói đủ 3 lần rồi!'}
      </KText>
      <KText color="#D9D3EA" center>
        {left > 0
          ? 'Mỗi lượt là một lần bé tự nói ý mình với ' + (cfg.mascot === 'pip' ? 'Pip' : 'Momo') + '.'
          : `Giỏi quá! Đó là 3 lượt nói miễn phí. Muốn nói tiếp với ${cfg.mascot === 'pip' ? 'Pip' : 'Momo'} thì nhờ bố mẹ nhé. Bé vẫn đọc truyện và học từ được.`}
      </KText>
      {clips.length ? (
        <Card bg="rgba(255,255,255,0.08)" style={{ borderBottomColor: 'transparent', gap: 10 }}>
          <KText v="small" color="#D9D3EA">
            Những câu bé đã nói
          </KText>
          {clips.slice(0, 3).map((cl) => (
            <ClipRow key={cl.uri} clip={cl} />
          ))}
        </Card>
      ) : null}
      <BigButton label="Đi đọc truyện" icon="book-open" tone="sun" onPress={() => router.replace('/(tabs)/stories')} />
      {left <= 0 ? (
        <BigButton label="Gọi bố mẹ" icon="lock" tone="white" small onPress={() => router.push('/pro')} />
      ) : null}
    </KScreen>
  );
}
