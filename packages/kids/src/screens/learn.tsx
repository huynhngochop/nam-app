import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { useKids } from '../config';
import { useKid } from '../store';
import { HIRAGANA, type Word } from '../content';
import { fitsBand, gameOptions, shuffle, showsText } from '../logic/rules';
import { hush, say } from '../speech';
import { useClipPlayer, useVoiceRecorder } from '../recorder';
import { BigButton, Card, KScreen, KText, RoundButton, TopBar } from '../ui/kit';
import { useContent } from './home';

function NotFound() {
  return (
    <KScreen>
      <TopBar title="Không tìm thấy" />
      <KText v="h2" center>
        Ôi, trang này không có. Mình quay lại nhé!
      </KText>
      <BigButton label="Về trang chủ" icon="home" onPress={() => router.replace('/(tabs)')} />
    </KScreen>
  );
}

export function TopicScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const cfg = useKids();
  const topic = useContent().topics.find((t) => t.id === id);
  const seen = useKid((s) => s.wordsSeen);
  if (!topic) return <NotFound />;
  return (
    <KScreen scroll ad bg={topic.tint}>
      <TopBar title={`${topic.title.text} · ${topic.title.vi}`} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {topic.words.map((w, i) => (
          <Card
            key={w.id}
            onPress={() => router.push({ pathname: '/word/[id]', params: { id: topic.id, i: String(i) } })}
            style={{ width: '47.5%', alignItems: 'center', gap: 4 }}
            label={`${w.text}, ${w.vi}`}
          >
            <Text style={{ fontSize: 64 }}>{w.emoji}</Text>
            <KText v="h2" center>
              {w.text}
            </KText>
            {w.romaji && cfg.lang === 'ja' ? (
              <KText v="small" color={cfg.c.accent}>
                {w.romaji}
              </KText>
            ) : null}
            <KText v="small" muted center>
              {seen.includes(w.id) ? '★ ' : ''}
              {w.vi}
            </KText>
          </Card>
        ))}
      </View>
    </KScreen>
  );
}

export function WordScreen() {
  const { id, i } = useLocalSearchParams<{ id: string; i?: string }>();
  const cfg = useKids();
  const { c } = cfg;
  const topic = useContent().topics.find((t) => t.id === id);
  const [idx, setIdx] = useState(Number(i ?? 0) || 0);
  const band = useKid((s) => s.band);
  const romaji = useKid((s) => s.romaji);
  const seeWord = useKid((s) => s.seeWord);
  const rec = useVoiceRecorder();
  const [clip, setClip] = useState<string | null>(null);
  const player = useClipPlayer(clip);
  const pop = useRef(new Animated.Value(1)).current;
  const word: Word | undefined = topic?.words[idx];

  useEffect(() => {
    if (!word) return;
    seeWord(word.id);
    setClip(null);
    say(word.text, cfg.ttsLang, { slow: band === 'a' });
    return () => hush();
  }, [word, cfg.ttsLang, band, seeWord]);

  if (!topic || !word) return <NotFound />;
  const n = topic.words.length;
  const bounce = () => {
    Animated.sequence([
      Animated.timing(pop, { toValue: 1.18, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(pop, { toValue: 1, friction: 3, useNativeDriver: true }),
    ]).start();
    say(word.text, cfg.ttsLang);
  };
  return (
    <KScreen ad bg={topic.tint}>
      <TopBar
        title={`${idx + 1}/${n}`}
        right={<RoundButton icon="grid" label="Danh sách từ" size={52} onPress={() => router.back()} />}
      />
      <Card style={{ alignItems: 'center', gap: 6, paddingVertical: 20 }}>
        <Pressable onPress={bounce} accessibilityRole="button" accessibilityLabel={`Chạm để nghe ${word.text}`}>
          <Animated.Text style={{ fontSize: 150, transform: [{ scale: pop }] }}>{word.emoji}</Animated.Text>
        </Pressable>
        {showsText(band) ? (
          <KText v="hero" center>
            {word.text}
          </KText>
        ) : null}
        {romaji && word.romaji ? (
          <KText v="h2" color={c.accent}>
            {word.romaji}
          </KText>
        ) : null}
        <KText v="h2" muted>
          {word.vi}
        </KText>
      </Card>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 12 }}>
        <RoundButton icon="volume-2" label="Nghe" tone="accent" size={72} onPress={() => say(word.text, cfg.ttsLang)} />
        <RoundButton
          icon="clock"
          label="Nghe chậm"
          tone="green"
          size={72}
          onPress={() => say(word.text, cfg.ttsLang, { slow: true })}
        />
        <RoundButton
          icon={rec.isRecording ? 'square' : 'mic'}
          label={rec.isRecording ? 'Dừng ghi' : 'Bé nói theo'}
          tone="warm"
          size={72}
          onPress={async () => {
            if (rec.isRecording) setClip(await rec.stop());
            else await rec.start();
          }}
        />
        {clip ? <RoundButton icon="play" label="Nghe lại giọng bé" tone="sun" size={72} onPress={player.play} /> : null}
      </View>
      <KText v="small" muted center>
        {rec.denied
          ? 'Cần quyền micro để bé nói theo. Bố mẹ bật trong Cài đặt của máy.'
          : rec.isRecording
            ? 'Bé nói đi, Pip đang nghe…'
            : 'Nghe → bé nói theo → nghe lại giọng của bé (bản miễn phí cũng dùng thoải mái)'}
      </KText>
      <View style={{ flexDirection: 'row', gap: 12, marginTop: 'auto' }}>
        <BigButton
          label="Trước"
          icon="chevron-left"
          tone="white"
          small
          style={{ flex: 1 }}
          disabled={idx === 0}
          onPress={() => setIdx(idx - 1)}
        />
        <BigButton
          label={idx + 1 < n ? 'Tiếp' : 'Chơi trò chơi'}
          icon={idx + 1 < n ? 'chevron-right' : 'award'}
          small
          style={{ flex: 1 }}
          onPress={() =>
            idx + 1 < n ? setIdx(idx + 1) : router.replace({ pathname: '/game-listen', params: { topic: topic.id } })
          }
        />
      </View>
    </KScreen>
  );
}

/** Nghe máy đọc một từ, chạm đúng tranh. Số lựa chọn theo lứa tuổi. */
export function GameListenScreen() {
  const { topic: topicId } = useLocalSearchParams<{ topic?: string }>();
  const cfg = useKids();
  const { c } = cfg;
  const content = useContent();
  const band = useKid((s) => s.band);
  const [round, setRound] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const pool = useMemo(() => {
    const t = content.topics.find((x) => x.id === topicId);
    return t ? t.words : content.topics.filter((x) => fitsBand(x.minBand, band)).flatMap((x) => x.words);
  }, [content, topicId, band]);
  const rounds = 5;
  const q = useMemo(() => {
    const seed = Date.now() % 9973;
    // Tranh phải khác nhau (vd. "mẹ" và "cô" cùng một hình thì bỏ bớt) để bé chọn được.
    const seen = new Set<string>();
    const options = shuffle(pool, seed + round)
      .filter((w) => !seen.has(w.emoji) && seen.add(w.emoji))
      .slice(0, gameOptions(band));
    return { options, answer: options[(seed + round) % options.length] };
  }, [pool, band, round]);
  const prompt = cfg.lang === 'en' ? `Where is the ${q.answer.text}?` : `${q.answer.text} は どれ？`;
  useEffect(() => {
    say(prompt, cfg.ttsLang);
    return () => hush();
  }, [prompt, cfg.ttsLang]);

  if (round >= rounds) {
    return (
      <KScreen ad>
        <TopBar title="Giỏi quá!" />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <Feather name="award" size={96} color={c.sunDark} />
          <KText v="h1" center>
            Bé chơi xong {rounds} câu rồi!
          </KText>
        </View>
        <BigButton label="Chơi lại" icon="refresh-cw" onPress={() => setRound(0)} />
      </KScreen>
    );
  }
  const right = picked === q.answer.id;
  return (
    <KScreen ad bg={c.soft}>
      <TopBar title={`Câu ${round + 1}/${rounds}`} />
      <View style={{ alignItems: 'center', gap: 8 }}>
        <RoundButton
          icon="volume-2"
          label="Nghe lại câu hỏi"
          tone="accent"
          size={88}
          onPress={() => say(prompt, cfg.ttsLang)}
        />
        {showsText(band) ? (
          <KText v="h1" center>
            {prompt}
          </KText>
        ) : null}
        <KText muted center>
          {q.answer.vi} ở đâu? Bé chạm vào tranh nhé
        </KText>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center' }}>
        {q.options.map((w) => {
          const on = picked === w.id;
          return (
            <Pressable
              key={w.id}
              onPress={() => {
                setPicked(w.id);
                if (w.id === q.answer.id) {
                  say(cfg.lang === 'en' ? `Yes! ${w.text}!` : `すごい！ ${w.text}！`, cfg.ttsLang);
                  setTimeout(() => {
                    setPicked(null);
                    setRound((r) => r + 1);
                  }, 1400);
                } else say(w.text, cfg.ttsLang);
              }}
              accessibilityRole="button"
              accessibilityLabel={w.vi}
              style={{
                width: '46%',
                height: 140,
                borderRadius: 28,
                backgroundColor: c.card,
                borderWidth: 5,
                borderColor: on ? (w.id === q.answer.id ? c.green : c.warm) : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontSize: 80 }}>{w.emoji}</Text>
            </Pressable>
          );
        })}
      </View>
      {picked ? (
        <KText v="h2" center color={right ? c.green : c.muted}>
          {right ? 'Đúng rồi! Giỏi quá!' : 'Gần đúng rồi! Nghe lại và thử nữa nhé'}
        </KText>
      ) : null}
    </KScreen>
  );
}

const SPY_COLORS: { id: string; en: string; vi: string }[] = [
  { id: 'red', en: 'red', vi: 'màu đỏ' },
  { id: 'yellow', en: 'yellow', vi: 'màu vàng' },
  { id: 'white', en: 'white', vi: 'màu trắng' },
  { id: 'blue', en: 'blue', vi: 'màu xanh dương' },
];

/** "I spy something red": tìm hết những thứ cùng màu trong tranh. */
export function GameSpyScreen() {
  const cfg = useKids();
  const { c } = cfg;
  const content = useContent();
  const [round, setRound] = useState(0);
  const [found, setFound] = useState<string[]>([]);
  const color = SPY_COLORS[round % SPY_COLORS.length];
  const grid = useMemo(() => {
    const seen = new Set<string>();
    const all = content.topics.flatMap((t) => t.words).filter((w) => !seen.has(w.emoji) && seen.add(w.emoji));
    const hits = shuffle(
      all.filter((w) => w.color === color.id),
      round + 3,
    ).slice(0, 3);
    const rest = shuffle(
      all.filter((w) => w.color && w.color !== color.id),
      round + 11,
    ).slice(0, 6);
    return shuffle([...hits, ...rest], round + 5);
  }, [content, color, round]);
  const need = grid.filter((w) => w.color === color.id).length;
  const prompt = `I spy something ${color.en}!`;
  useEffect(() => {
    say(prompt, cfg.ttsLang);
    return () => hush();
  }, [prompt, cfg.ttsLang]);
  const doneAll = found.length >= need;
  return (
    <KScreen ad bg="#DFF3D8">
      <TopBar title={prompt} />
      <KText muted>
        Tìm {need} thứ {color.vi} trong tranh · {found.length}/{need}
      </KText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
        {grid.map((w) => {
          const ok = found.includes(w.id);
          return (
            <Pressable
              key={w.id}
              onPress={() => {
                say(w.text, cfg.ttsLang);
                if (w.color === color.id && !ok) setFound([...found, w.id]);
              }}
              accessibilityRole="button"
              accessibilityLabel={w.vi}
              style={{
                width: '30%',
                aspectRatio: 1,
                borderRadius: 24,
                backgroundColor: c.card,
                borderWidth: 5,
                borderColor: ok ? c.green : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontSize: 52 }}>{w.emoji}</Text>
            </Pressable>
          );
        })}
      </View>
      {doneAll ? (
        <BigButton
          label="Màu khác nào!"
          tone="green"
          icon="refresh-cw"
          onPress={() => {
            setFound([]);
            setRound(round + 1);
          }}
        />
      ) : (
        <RoundButton icon="volume-2" label="Nghe lại" tone="accent" onPress={() => say(prompt, cfg.ttsLang)} />
      )}
    </KScreen>
  );
}

function Fish({
  kana,
  color,
  onPress,
  delay,
  ring,
}: {
  kana: string;
  color: string;
  onPress: () => void;
  delay: number;
  ring: string;
}) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [v, delay]);
  return (
    <Animated.View
      style={{ transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-30, 30] }) }] }}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`Cá chữ ${kana}`}
        style={{
          width: 150,
          height: 84,
          borderRadius: 42,
          backgroundColor: color,
          borderWidth: 5,
          borderColor: ring,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ fontSize: 42, fontWeight: '800', color: '#2A2140' }}>{kana}</Text>
      </Pressable>
    </Animated.View>
  );
}

/** Momo: nghe chữ, bắt đúng con cá mang chữ đó. */
export function GameFishScreen() {
  const cfg = useKids();
  const { c } = cfg;
  const { width } = useWindowDimensions();
  const [round, setRound] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const opts = useMemo(() => shuffle(HIRAGANA, round * 13 + 7).slice(0, 4), [round]);
  const answer = opts[round % opts.length];
  useEffect(() => {
    say(answer.k, cfg.ttsLang);
    return () => hush();
  }, [answer, cfg.ttsLang]);
  const colors = ['#FFC83D', '#F48FB1', '#9BD36A', '#FFB866'];
  return (
    <KScreen ad>
      <TopBar
        title="Bắt cá chữ"
        right={
          <RoundButton
            icon="volume-2"
            label="Nghe lại"
            tone="accent"
            size={52}
            onPress={() => say(answer.k, cfg.ttsLang)}
          />
        }
      />
      <View
        style={{
          flex: 1,
          borderRadius: 32,
          backgroundColor: '#5AB8E8',
          paddingVertical: 16,
          justifyContent: 'space-around',
          alignItems: 'center',
          width: width - 40,
        }}
      >
        {opts.map((k, i) => (
          <Fish
            key={`${round}-${k.k}`}
            kana={k.k}
            color={colors[i]}
            delay={i * 300}
            ring={picked === k.k ? (k.k === answer.k ? c.green : '#fff') : 'transparent'}
            onPress={() => {
              setPicked(k.k);
              say(k.k, cfg.ttsLang);
              if (k.k === answer.k) {
                setTimeout(() => {
                  setPicked(null);
                  setRound((r) => r + 1);
                }, 1300);
              }
            }}
          />
        ))}
      </View>
      <KText v="h2" center color={picked === answer.k ? c.green : c.ink}>
        {picked === answer.k ? `すごい！ Đúng rồi, chữ "${answer.romaji}"!` : 'Momo đọc một chữ… cá nào nhỉ?'}
      </KText>
    </KScreen>
  );
}
