import React, { useMemo, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { useKids } from '../config';
import { useKid } from '../store';
import { loadContent } from '../content';
import { AGE_BANDS, fitsBand, gamesLeft, storyUnlocked, topicsFor, valueName } from '../logic/rules';
import type { AgeBand } from '../content/types';
import { Critter } from '../ui/art';
import { SceneView } from '../ui/scene';
import { Bubble, Card, KScreen, KText, LockBadge, Pill, SettingsGear } from '../ui/kit';
import { useAccess } from './access';

export function useContent() {
  const { lang } = useKids();
  return useMemo(() => loadContent(lang), [lang]);
}

/** Số theo ngày để đổi "Truyện hôm nay" và "Hộp bí ẩn" mỗi ngày. */
function daySeed() {
  const d = new Date();
  return d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate();
}

export function HomeScreen() {
  const cfg = useKids();
  const { c } = cfg;
  const { width } = useWindowDimensions();
  const content = useContent();
  const name = useKid((s) => s.childName);
  const avatar = useKid((s) => s.avatar);
  const band = useKid((s) => s.band);
  const stars = useKid((s) => s.stars);
  const isPro = useKid((s) => s.isPro);
  const done = useKid((s) => s.storiesDone);
  const seen = useKid((s) => s.wordsSeen);

  const today = useMemo(() => {
    const open = content.stories.filter((s) => fitsBand(s.minBand, band) && storyUnlocked(content.stories, s, isPro));
    const read = new Set(done);
    const fresh = open.filter((s) => !read.has(s.id));
    const list = fresh.length ? fresh : open;
    return list[daySeed() % Math.max(1, list.length)];
  }, [content, band, isPro, done]);

  const topics = useMemo(() => topicsFor(content.topics, band), [content, band]);
  const access = useAccess();
  const gamesPlayed = useKid((s) => s.gamesPlayed);
  const gamesLeftNow = gamesLeft(gamesPlayed, access.isPro);
  // Kệ chủ đề theo lứa tuổi: mặc định đúng tuổi bé, bé chạm để xem lứa khác. Chủ đề có khoá thuộc bản Pro.
  const [shelfBand, setShelfBand] = useState<AgeBand>(band);
  const shelfTopics = useMemo(() => content.topics.filter((t) => t.minBand === shelfBand), [content, shelfBand]);
  const totalWords = useMemo(() => content.topics.reduce((n, t) => n + t.words.length, 0), [content]);
  const phraseCount = useMemo(() => content.phrases.reduce((n, s) => n + s.phrases.length, 0), [content]);
  const mystery = useMemo(() => {
    const all = topics
      .filter((t) => fitsBand(t.minBand, band) && access.topicOpen(t.id))
      .flatMap((t) => t.words.map((w, i) => ({ t, i, w })));
    return all.length ? all[(daySeed() * 7) % all.length] : undefined;
  }, [topics, band, access]);

  return (
    <KScreen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View
            style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              backgroundColor: c.card,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Critter who={avatar as never} size={44} />
          </View>
          <View>
            <KText v="small" muted>
              Chào bé
            </KText>
            <KText v="h2">{name || 'yêu'}</KText>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable
            onPress={() => router.push('/(tabs)/stickers')}
            accessibilityRole="button"
            accessibilityLabel={`${stars} ngôi sao. Xem sticker`}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              backgroundColor: c.card,
              borderRadius: 999,
              paddingHorizontal: 14,
              minHeight: 44,
            }}
          >
            <Feather name="star" size={20} color={c.sunDark} />
            <KText v="h2">{stars}</KText>
          </Pressable>
          <SettingsGear />
        </View>
      </View>

      <Bubble line={cfg.greeting} showText={band !== 'a'} />

      {today ? (
        <Card
          onPress={() => router.push(`/story/${today.id}`)}
          bg={c.accent}
          style={{ padding: 0, overflow: 'hidden', borderBottomColor: c.accentDark }}
          label={`Truyện hôm nay: ${today.title.vi}`}
        >
          <SceneView scene={today.pages[0].scene} width={width - 40} height={150} />
          <View style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1, gap: 4 }}>
              <Pill label={`Truyện hôm nay · ${valueName(today.value)}`} />
              <KText v="h2" color="#FFFFFF">
                {today.title.text}
              </KText>
              <KText v="small" color="#E8ECFF">
                {today.title.vi}
              </KText>
            </View>
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: 28,
                backgroundColor: '#fff',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Feather name="play" size={26} color={c.accent} />
            </View>
          </View>
        </Card>
      ) : null}

      {Number.isFinite(gamesLeftNow) ? (
        <KText v="small" muted center>
          {gamesLeftNow > 0
            ? `Trò chơi: còn ${gamesLeftNow} lượt chơi miễn phí`
            : 'Trò chơi: đã dùng hết lượt chơi miễn phí'}
        </KText>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Card
          onPress={() => router.push('/game-listen')}
          style={{ flex: 1, alignItems: 'center', gap: 6 }}
          label="Trò chơi nghe và chọn"
        >
          <Feather name="headphones" size={30} color={c.accent} />
          <KText v="small" center>
            Nghe và chọn
          </KText>
        </Card>
        {cfg.lang === 'en' ? (
          <Card
            onPress={() => router.push('/game-spy')}
            style={{ flex: 1, alignItems: 'center', gap: 6 }}
            label="Trò chơi tìm trong tranh"
          >
            <Feather name="search" size={30} color={c.green} />
            <KText v="small" center>
              Tìm trong tranh
            </KText>
          </Card>
        ) : (
          <Card
            onPress={() => router.push('/game-fish')}
            style={{ flex: 1, alignItems: 'center', gap: 6 }}
            label="Trò chơi bắt cá chữ"
          >
            <Feather name="anchor" size={30} color={c.green} />
            <KText v="small" center>
              Bắt cá chữ
            </KText>
          </Card>
        )}
        {cfg.lang === 'ja' ? (
          <Card
            onPress={() => router.push('/(tabs)/kana')}
            style={{ flex: 1, alignItems: 'center', gap: 6 }}
            label="Bảng chữ hiragana"
          >
            <Text style={{ fontSize: 30, color: c.accent, fontWeight: '800' }}>あ</Text>
            <KText v="small" center>
              Chữ cái
            </KText>
          </Card>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Card
          onPress={() => router.push('/together')}
          bg={c.night}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomColor: '#120C22' }}
          label={`Bố mẹ cùng học: ${phraseCount} câu nói hằng ngày`}
        >
          <Feather name="users" size={30} color={c.sun} />
          <View style={{ flex: 1 }}>
            <KText v="body" color="#fff">
              Bố mẹ cùng học
            </KText>
            <KText v="tiny" color="#D9D3EA">
              {access.isPro
                ? `${phraseCount} câu nói hằng ngày`
                : `${access.freePhrases}/${phraseCount} câu mở miễn phí`}
            </KText>
          </View>
        </Card>
        <Card
          onPress={() => router.push('/search')}
          style={{ width: 76, alignItems: 'center', justifyContent: 'center', gap: 4 }}
          label="Tìm từ và câu"
        >
          <Feather name="search" size={28} color={c.accent} />
          <KText v="tiny">Tìm</KText>
        </Card>
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <KText v="h2">Thế giới từ vựng</KText>
        <KText v="small" muted>
          {access.isPro
            ? `${content.topics.length} chủ đề · ${totalWords} từ`
            : `${access.freeWords}/${totalWords} từ miễn phí`}
        </KText>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {AGE_BANDS.map((b) => (
          <Pressable
            key={b.id}
            onPress={() => setShelfBand(b.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: shelfBand === b.id }}
            accessibilityLabel={`Từ vựng ${b.range}`}
            style={{
              flex: 1,
              minHeight: 48,
              borderRadius: 16,
              backgroundColor: shelfBand === b.id ? c.accent : c.card,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <KText v="small" color={shelfBand === b.id ? '#fff' : c.ink}>
              {b.name}
            </KText>
            <KText v="tiny" color={shelfBand === b.id ? '#E8ECFF' : c.muted}>
              {b.range.replace(' tuổi', '')}
            </KText>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {shelfTopics.map((t) => {
          const learned = t.words.filter((w) => seen.includes(w.id)).length;
          const open = access.topicOpen(t.id);
          return (
            <Card
              key={t.id}
              onPress={() => router.push(open ? `/topic/${t.id}` : { pathname: '/locked', params: { topic: t.id } })}
              bg={t.tint}
              style={{ width: '47.5%', flexDirection: 'row', alignItems: 'center', gap: 10, opacity: open ? 1 : 0.75 }}
              label={open ? t.title.vi : `${t.title.vi}, bản Pro`}
            >
              <Text style={{ fontSize: 40 }}>{t.emoji}</Text>
              <View style={{ flex: 1 }}>
                <KText v="body" lines={1}>
                  {t.title.text}
                </KText>
                <KText v="tiny" muted>
                  {t.title.vi} · {open ? `${learned}/${t.words.length}` : 'Pro'}
                </KText>
              </View>
              {open ? null : <LockBadge />}
            </Card>
          );
        })}
        {mystery ? (
          <Card
            onPress={() => router.push({ pathname: '/word/[id]', params: { id: mystery.t.id, i: String(mystery.i) } })}
            bg={c.night}
            style={{
              width: '47.5%',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              borderBottomColor: '#120C22',
            }}
            label="Hộp bí ẩn: từ mới hôm nay"
          >
            <Feather name="gift" size={36} color={c.sun} />
            <View style={{ flex: 1 }}>
              <KText v="body" color="#fff">
                Hộp bí ẩn
              </KText>
              <KText v="tiny" color="#D9D3EA">
                Từ mới hôm nay
              </KText>
            </View>
          </Card>
        ) : null}
      </View>
    </KScreen>
  );
}
