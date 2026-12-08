import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Svg, { Line as SvgLine, Path } from 'react-native-svg';
import { useKids } from '../config';
import { useKid } from '../store';
import { HIRAGANA, kanaRows } from '../content';
import { say } from '../speech';
import { BigButton, Card, KScreen, KText, RoundButton, SettingsGear, TopBar } from '../ui/kit';
import { useContent } from './home';

/** Bảng 46 chữ hiragana: đã thuộc / đang học / chưa mở. Chữ cái miễn phí hết. */
export function KanaScreen() {
  const cfg = useKids();
  const { c } = cfg;
  const done = useKid((s) => s.kanaDone);
  const romaji = useKid((s) => s.romaji);
  const next = HIRAGANA.find((k) => !done.includes(k.k))?.k;
  return (
    <KScreen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <KText v="h1">ひらがな</KText>
          <KText v="small" muted>
            Bảng chữ cái · bé đã thuộc {done.length}/{HIRAGANA.length}. Chạm để nghe và tập viết.
          </KText>
        </View>
        <SettingsGear />
      </View>
      <View style={{ gap: 8 }}>
        {kanaRows().map((row) => (
          <View key={row[0].k} style={{ flexDirection: 'row', gap: 8 }}>
            {row.map((k) => {
              const learned = done.includes(k.k);
              const now = k.k === next;
              return (
                <Pressable
                  key={k.k}
                  onPress={() => {
                    say(k.k, cfg.ttsLang);
                    router.push(`/trace/${k.romaji}`);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${k.romaji}${learned ? ', đã thuộc' : ''}`}
                  style={{
                    flex: 1,
                    height: 64,
                    borderRadius: 18,
                    backgroundColor: learned ? c.accent : now ? c.sun : c.card,
                    borderBottomWidth: 4,
                    borderBottomColor: learned ? c.accentDark : c.line,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontSize: 28, fontWeight: '800', color: learned ? '#fff' : c.ink }}>{k.k}</Text>
                  {romaji ? (
                    <KText v="tiny" color={learned ? '#FFE0EB' : c.muted}>
                      {k.romaji}
                    </KText>
                  ) : null}
                </Pressable>
              );
            })}
            {row.length < 5
              ? Array.from({ length: 5 - row.length }).map((_, i) => <View key={i} style={{ flex: 1 }} />)
              : null}
          </View>
        ))}
      </View>
    </KScreen>
  );
}

type Pt = { x: number; y: number };
const toPath = (pts: Pt[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

/** Tập viết: chữ mờ phía sau, bé vẽ đè bằng ngón tay; đủ số nét thì được khen. */
export function TraceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const cfg = useKids();
  const { c } = cfg;
  const { width } = useWindowDimensions();
  const kana = HIRAGANA.find((k) => k.romaji === id);
  const doneKana = useKid((s) => s.doneKana);
  const content = useContent();
  const [strokes, setStrokes] = useState<Pt[][]>([]);
  const cur = useRef<Pt[]>([]);
  const [, force] = useState(0);
  const size = Math.min(width - 40, 360);

  const sample = useMemo(() => {
    if (!kana) return null;
    return content.topics.flatMap((t) => t.words).find((w) => w.text.startsWith(kana.k)) ?? null;
  }, [content, kana]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => {
          cur.current = [{ x: e.nativeEvent.locationX, y: e.nativeEvent.locationY }];
          force((n) => n + 1);
        },
        onPanResponderMove: (e) => {
          cur.current.push({ x: e.nativeEvent.locationX, y: e.nativeEvent.locationY });
          if (cur.current.length % 3 === 0) force((n) => n + 1);
        },
        onPanResponderRelease: () => {
          const s = cur.current;
          cur.current = [];
          if (s.length > 3) setStrokes((all) => [...all, s]);
        },
      }),
    [],
  );

  if (!kana) {
    return (
      <KScreen>
        <TopBar title="Không tìm thấy chữ" />
        <BigButton label="Về bảng chữ" onPress={() => router.replace('/(tabs)/kana')} />
      </KScreen>
    );
  }
  const enough = strokes.length >= kana.strokes;
  return (
    <KScreen standalone>
      <TopBar
        title={`Tập viết chữ "${kana.romaji}"`}
        right={
          <RoundButton icon="volume-2" label="Nghe" tone="accent" size={52} onPress={() => say(kana.k, cfg.ttsLang)} />
        }
      />
      <KText v="small" muted>
        Nét {Math.min(strokes.length, kana.strokes)}/{kana.strokes} · viết đè lên chữ mờ
      </KText>
      {sample ? (
        <Card
          onPress={() => say(sample.text, cfg.ttsLang)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
          label={`Ví dụ: ${sample.vi}`}
        >
          <Text style={{ fontSize: 44 }}>{sample.emoji}</Text>
          <View>
            <KText v="h2">{sample.text}</KText>
            <KText v="small" color={c.accent}>
              {sample.romaji} · {sample.vi}
            </KText>
          </View>
        </Card>
      ) : null}
      <View
        {...pan.panHandlers}
        style={{
          width: size,
          height: size,
          alignSelf: 'center',
          borderRadius: 32,
          backgroundColor: c.card,
          overflow: 'hidden',
        }}
        accessibilityLabel={`Ô tập viết chữ ${kana.romaji}`}
      >
        <Text
          style={{
            position: 'absolute',
            width: size,
            top: size * 0.02,
            textAlign: 'center',
            fontSize: size * 0.78,
            color: c.soft,
          }}
        >
          {kana.k}
        </Text>
        <Svg width={size} height={size} pointerEvents="none">
          <SvgLine
            x1={size / 2}
            y1={10}
            x2={size / 2}
            y2={size - 10}
            stroke={c.line}
            strokeDasharray="8 8"
            strokeWidth={2}
          />
          <SvgLine
            x1={10}
            y1={size / 2}
            x2={size - 10}
            y2={size / 2}
            stroke={c.line}
            strokeDasharray="8 8"
            strokeWidth={2}
          />
          {strokes.map((s, i) => (
            <Path
              key={i}
              d={toPath(s)}
              stroke={c.accent}
              strokeWidth={18}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ))}
          {cur.current.length ? (
            <Path
              d={toPath(cur.current)}
              stroke={c.accent}
              strokeWidth={18}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ) : null}
        </Svg>
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <BigButton
          label="Viết lại"
          icon="rotate-ccw"
          tone="white"
          small
          style={{ flex: 1 }}
          onPress={() => setStrokes([])}
        />
        <BigButton
          label="Xong!"
          icon="check"
          tone="green"
          small
          style={{ flex: 1 }}
          disabled={!enough}
          onPress={() => {
            doneKana(kana.k);
            say(`すごい！ ${kana.k}`, cfg.ttsLang);
            const i = HIRAGANA.indexOf(kana);
            const nxt = HIRAGANA[i + 1];
            if (nxt) router.replace(`/trace/${nxt.romaji}`);
            else router.back();
          }}
        />
      </View>
    </KScreen>
  );
}
