import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import Feather from '@expo/vector-icons/Feather';
import { useKids } from '../config';
import { useKid } from '../store';
import type { Choice, Story, ValueId } from '../content';
import {
  FREE_STORIES_PER_VALUE,
  FREE_WORDS,
  shelf,
  showsText,
  storyUnlocked,
  VALUES,
  valueName,
  type ShelfItem,
} from '../logic/rules';
import { hush, say } from '../speech';
import { Mascot, Critter } from '../ui/art';
import { Bob, SceneView } from '../ui/scene';
import { BigButton, Card, KScreen, KText, LockBadge, Pill, RoundButton, SettingsGear, TopBar } from '../ui/kit';
import { useContent } from './home';

export function StoriesScreen() {
  const cfg = useKids();
  const { c } = cfg;
  const { stories } = useContent();
  const band = useKid((s) => s.band);
  const isPro = useKid((s) => s.isPro);
  const done = useKid((s) => s.storiesDone);
  const [value, setValue] = useState<ValueId>('share');
  const items = useMemo(() => shelf(stories, value, band, isPro), [stories, value, band, isPro]);
  const total = useMemo(() => stories.filter((s) => s.value === value).length, [stories, value]);
  const read = useMemo(() => new Set(done), [done]);
  // Hơn 1.000 truyện: kệ dùng FlashList (CLAUDE.md), chỉ dựng các thẻ đang hiện trên màn hình.
  const renderItem = useCallback(
    ({ item }: { item: ShelfItem }) => <ShelfCard item={item} read={read.has(item.story.id)} />,
    [read],
  );
  const header = (
    <View style={{ gap: 16, paddingBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <KText v="h1">Truyện tranh động</KText>
          <KText v="small" muted>
            Chạm vào nhân vật, các bạn sẽ cử động và nói chuyện
          </KText>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {isPro ? <Pill label="PRO" tone="accent" /> : null}
          <SettingsGear />
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {VALUES.map((v) => (
          <Pressable
            key={v.id}
            onPress={() => setValue(v.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: value === v.id }}
            style={{
              minHeight: 44,
              paddingHorizontal: 16,
              borderRadius: 999,
              backgroundColor: value === v.id ? c.accent : c.card,
              justifyContent: 'center',
            }}
          >
            <KText v="small" color={value === v.id ? '#fff' : c.ink}>
              {v.vi}
            </KText>
          </Pressable>
        ))}
      </ScrollView>
      <KText v="small" muted>
        {isPro
          ? `${total} truyện`
          : `${Math.min(FREE_STORIES_PER_VALUE, total)} truyện miễn phí · ${Math.max(0, total - FREE_STORIES_PER_VALUE)} truyện Pro`}
      </KText>
    </View>
  );
  const footer = !isPro ? (
    <Card bg={c.soft} style={{ marginTop: 4 }}>
      <KText v="small">
        Bản miễn phí: mỗi chủ đề đọc được {FREE_STORIES_PER_VALUE} truyện. Truyện có ổ khoá dành cho bản Pro.
      </KText>
    </Card>
  ) : null;
  return (
    <KScreen pad={false}>
      <FlashList
        data={items}
        extraData={read}
        keyExtractor={(x) => x.story.id}
        renderItem={renderItem}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        ItemSeparatorComponent={Gap}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 }}
        showsVerticalScrollIndicator={false}
      />
    </KScreen>
  );
}

function Gap() {
  return <View style={{ height: 12 }} />;
}

const ShelfCard = React.memo(function ShelfCard({ item, read }: { item: ShelfItem; read: boolean }) {
  const { c } = useKids();
  const { story, locked } = item;
  return (
    <Card
      onPress={() => router.push(locked ? { pathname: '/locked', params: { story: story.id } } : `/story/${story.id}`)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
      label={`${story.title.vi}${locked ? ', bản Pro' : ''}`}
    >
      <View
        style={{
          width: 84,
          height: 84,
          borderRadius: 20,
          backgroundColor: c.soft,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        <Critter who={story.pages[0].scene.actors[0].who} size={70} />
        {locked ? (
          <View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(42,33,64,0.5)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <LockBadge />
          </View>
        ) : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <KText v="body">{story.title.text}</KText>
        <KText v="small" muted>
          {story.title.vi}
        </KText>
        <KText v="tiny" color={locked ? c.muted : c.accent}>
          {locked ? 'Bản Pro' : read ? '★ Đã đọc · Tranh động' : 'Tranh động'}
        </KText>
      </View>
    </Card>
  );
});

/** Chữ sáng lên lần lượt theo giọng đọc (ước lượng theo độ dài từ). */
function Karaoke({ text, playing, onEnd }: { text: string; playing: number; onEnd?: () => void }) {
  const { c } = useKids();
  const words = useMemo(() => text.split(/\s+/).filter(Boolean), [text]);
  const [at, setAt] = useState(-1);
  useEffect(() => {
    if (!playing) return;
    let i = 0;
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      setAt(i);
      const w = words[i];
      i += 1;
      if (i <= words.length) timer = setTimeout(step, 260 + w.length * 70);
      else {
        setAt(-1);
        onEnd?.();
      }
    };
    step();
    return () => clearTimeout(timer);
  }, [playing, words, onEnd]);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 6, rowGap: 4 }}>
      {words.map((w, i) => (
        <View
          key={`${w}-${i}`}
          style={{ backgroundColor: i === at ? c.sun : 'transparent', borderRadius: 8, paddingHorizontal: 3 }}
        >
          <KText v="h1">{w}</KText>
        </View>
      ))}
    </View>
  );
}

type Phase = { kind: 'page'; i: number } | { kind: 'choice' } | { kind: 'outcome'; choice: Choice } | { kind: 'end' };

export function StoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const cfg = useKids();
  const { c } = cfg;
  const { width } = useWindowDimensions();
  const { stories } = useContent();
  const story = stories.find((s) => s.id === id);
  const isPro = useKid((s) => s.isPro);
  const band = useKid((s) => s.band);
  const romaji = useKid((s) => s.romaji);
  const showVi = useKid((s) => s.showVi);
  const finish = useKid((s) => s.finishStory);
  const [phase, setPhase] = useState<Phase>({ kind: 'page', i: 0 });
  const [play, setPlay] = useState(1);
  const [talk, setTalk] = useState<number | null>(null);

  const page = story && phase.kind === 'page' ? story.pages[phase.i] : null;
  useEffect(() => {
    if (!story) return;
    if (phase.kind === 'page') say(story.pages[phase.i].line.text, cfg.ttsLang, { slow: band === 'a' });
    if (phase.kind === 'choice') say(story.micQ.text, cfg.ttsLang);
    if (phase.kind === 'outcome') say(phase.choice.outcome.text, cfg.ttsLang);
    if (phase.kind === 'end') say(story.lesson.text, cfg.ttsLang);
    setTalk(null);
    return () => hush();
  }, [story, phase, play, cfg.ttsLang, band]);

  if (!story) {
    return (
      <KScreen>
        <TopBar title="Không tìm thấy truyện" />
        <BigButton label="Về thư viện truyện" icon="book-open" onPress={() => router.replace('/(tabs)/stories')} />
      </KScreen>
    );
  }
  if (!storyUnlocked(stories, story, isPro))
    return <Redirect href={{ pathname: '/locked', params: { story: story.id } }} />;

  const text = showsText(band);
  const sceneH = Math.round(width * 0.95);
  const pages = story.pages.length;

  if (page && phase.kind === 'page') {
    return (
      <KScreen pad={false} standalone>
        <View>
          <SceneView
            scene={page.scene}
            width={width}
            height={sceneH}
            onTapActor={(i) => {
              setTalk(i);
              say(page.line.text, cfg.ttsLang);
            }}
          />
          <View
            style={{
              position: 'absolute',
              top: 12,
              left: 16,
              right: 16,
              flexDirection: 'row',
              justifyContent: 'space-between',
            }}
          >
            <RoundButton icon="x" label="Đóng truyện" size={52} onPress={() => router.back()} />
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Pill label="Tranh động" tone="accent" />
              <Pill label={valueName(story.value)} />
            </View>
          </View>
          {talk !== null ? (
            <View
              style={{
                position: 'absolute',
                top: 76,
                right: 16,
                maxWidth: 230,
                backgroundColor: '#fff',
                borderRadius: 18,
                padding: 10,
              }}
            >
              <KText v="body">{page.line.text}</KText>
            </View>
          ) : (
            <View
              style={{
                position: 'absolute',
                bottom: 14,
                left: 16,
                backgroundColor: 'rgba(42,33,64,0.8)',
                borderRadius: 999,
                paddingHorizontal: 12,
                paddingVertical: 6,
              }}
            >
              <KText v="tiny" color="#fff">
                Chạm vào nhân vật xem bạn ấy nói gì
              </KText>
            </View>
          )}
        </View>
        <View
          style={{
            flex: 1,
            backgroundColor: c.bg,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            marginTop: -24,
            padding: 20,
            gap: 8,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
            {story.pages.map((_, i) => (
              <View
                key={i}
                style={{
                  width: i === phase.i ? 26 : 10,
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: i === phase.i ? c.accent : c.line,
                }}
              />
            ))}
          </View>
          {text ? <Karaoke text={page.line.text} playing={play * 100 + phase.i} /> : null}
          {text && romaji && page.line.romaji ? (
            <KText v="small" color={c.accent}>
              {page.line.romaji}
            </KText>
          ) : null}
          {showVi ? <KText muted>{page.line.vi}</KText> : null}
          <View
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto' }}
          >
            <RoundButton
              icon="chevron-left"
              label="Trang trước"
              onPress={() => phase.i > 0 && setPhase({ kind: 'page', i: phase.i - 1 })}
            />
            <BigButton label="Nghe lại" icon="volume-2" tone="warm" small onPress={() => setPlay(play + 1)} />
            <RoundButton
              icon="chevron-right"
              label="Trang sau"
              tone="accent"
              onPress={() => setPhase(phase.i + 1 < pages ? { kind: 'page', i: phase.i + 1 } : { kind: 'choice' })}
            />
          </View>
        </View>
      </KScreen>
    );
  }

  if (phase.kind === 'choice') {
    return (
      <KScreen scroll standalone bg={c.soft}>
        <TopBar title="Bé sẽ làm gì?" />
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          <Mascot kind={cfg.mascot} size={70} />
          <Card style={{ flex: 1 }}>
            <KText v="h2">{cfg.lang === 'en' ? 'What would you do?' : 'どうする？'}</KText>
            <KText muted>Nếu là bạn ấy, bé sẽ làm gì?</KText>
          </Card>
        </View>
        {story.choices.map((ch, i) => (
          <Card
            key={i}
            onPress={() => setPhase({ kind: 'outcome', choice: ch })}
            label={ch.label.vi}
            style={{ gap: 4, minHeight: 88, justifyContent: 'center' }}
          >
            {text ? <KText v="h2">{ch.label.text}</KText> : null}
            {text && romaji && ch.label.romaji ? (
              <KText v="small" color={c.accent}>
                {ch.label.romaji}
              </KText>
            ) : null}
            <KText muted={text}>{ch.label.vi}</KText>
          </Card>
        ))}
      </KScreen>
    );
  }

  if (phase.kind === 'outcome') {
    const good = phase.choice.good;
    return (
      <KScreen standalone bg={good ? '#DFF3D8' : c.soft}>
        <TopBar title={good ? 'Hay quá!' : 'Mình thử nghĩ lại nhé'} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
          <Bob>
            <Critter who={story.pages[0].scene.actors[0].who} mood={good ? 'happy' : 'sad'} size={170} />
          </Bob>
          {text ? (
            <KText v="h1" center>
              {phase.choice.outcome.text}
            </KText>
          ) : null}
          {text && romaji && phase.choice.outcome.romaji ? (
            <KText v="small" color={c.accent} center>
              {phase.choice.outcome.romaji}
            </KText>
          ) : null}
          <KText v="h2" muted={text} center>
            {phase.choice.outcome.vi}
          </KText>
        </View>
        {good ? (
          <BigButton
            label="Đọc tiếp"
            icon="chevron-right"
            onPress={() => {
              finish(story.id, story.value);
              setPhase({ kind: 'end' });
            }}
          />
        ) : (
          <BigButton label="Chọn lại" icon="rotate-ccw" tone="sun" onPress={() => setPhase({ kind: 'choice' })} />
        )}
      </KScreen>
    );
  }

  return <StoryEnd story={story} onReplay={() => setPhase({ kind: 'page', i: 0 })} />;
}

function StoryEnd({ story, onReplay }: { story: Story; onReplay: () => void }) {
  const cfg = useKids();
  const { c } = cfg;
  const romaji = useKid((s) => s.romaji);
  return (
    <KScreen scroll standalone>
      <View style={{ alignItems: 'center', gap: 6, paddingTop: 10 }}>
        <KText v="hero" center>
          {cfg.lang === 'en' ? 'The End' : 'おしまい'}
        </KText>
        <Bob>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {story.pages[0].scene.actors.slice(0, 2).map((a, i) => (
              <Critter key={i} who={a.who} mood="happy" size={110} />
            ))}
          </View>
        </Bob>
      </View>
      <Card bg={c.accent} style={{ borderBottomColor: c.accentDark, gap: 4 }}>
        <KText v="small" color="#E8ECFF">
          Điều bé học được hôm nay
        </KText>
        <KText v="h1" color="#fff">
          {story.lesson.text}
        </KText>
        {romaji && story.lesson.romaji ? (
          <KText v="small" color="#FFE0EB">
            {story.lesson.romaji}
          </KText>
        ) : null}
        <KText color="#E8ECFF">{story.lesson.vi}</KText>
      </Card>
      <Card style={{ flexDirection: 'row', gap: 10 }}>
        <Feather name="users" size={24} color={c.muted} />
        <KText v="small" style={{ flex: 1 }}>
          Bố mẹ hỏi bé: {story.parentQ}
        </KText>
      </Card>
      <BigButton
        label="Bé nói ý của mình"
        icon="mic"
        tone="warm"
        onPress={() => router.push({ pathname: '/mic', params: { story: story.id } })}
      />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <BigButton label="Đọc lại" tone="white" small style={{ flex: 1 }} onPress={onReplay} />
        <BigButton
          label="Truyện khác"
          tone="white"
          small
          style={{ flex: 1 }}
          onPress={() => router.replace('/(tabs)/stories')}
        />
      </View>
    </KScreen>
  );
}

/**
 * Bé chạm truyện hoặc chủ đề từ của bản Pro: không hiện giá, chỉ mời học phần miễn phí hoặc gọi bố mẹ
 * (Google Play Families). `?story=` cho truyện, `?topic=` cho chủ đề từ.
 */
export function LockedScreen() {
  const { story: sid, topic: tid } = useLocalSearchParams<{ story?: string; topic?: string }>();
  const cfg = useKids();
  const { c } = cfg;
  const { stories, topics } = useContent();
  const topic = tid ? topics.find((t) => t.id === tid) : undefined;
  const story = stories.find((s) => s.id === sid);
  const value = story?.value ?? 'share';
  const total = stories.filter((s) => s.value === value).length;
  return (
    <KScreen bg={c.soft}>
      <TopBar />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <Bob>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            <Mascot kind={cfg.mascot} size={90} />
            <View
              style={{
                width: 130,
                height: 100,
                borderRadius: 16,
                backgroundColor: c.accentDark,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <LockBadge />
            </View>
          </View>
        </Bob>
        {topic ? (
          <>
            <KText v="h1" center>
              {topic.emoji} Chủ đề này đang ngủ trong rương Pro
            </KText>
            <KText v="body" center muted>
              Bản miễn phí có {FREE_WORDS} từ để bé học thoả thích. Muốn mở chủ đề &quot;{topic.title.vi}&quot; thì nhờ
              bố mẹ nhé!
            </KText>
          </>
        ) : (
          <>
            <KText v="h1" center>
              Truyện này đang ngủ trong rương Pro
            </KText>
            <KText v="body" center muted>
              Chủ đề &quot;{valueName(value)}&quot; có {Math.min(FREE_STORIES_PER_VALUE, total)} truyện miễn phí cho bé
              đọc thoả thích. Muốn mở thêm thì nhờ bố mẹ nhé!
            </KText>
          </>
        )}
      </View>
      {topic ? (
        <BigButton label="Học từ miễn phí" icon="grid" onPress={() => router.replace('/(tabs)')} />
      ) : (
        <BigButton label="Đọc truyện miễn phí" icon="book-open" onPress={() => router.replace('/(tabs)/stories')} />
      )}
      <BigButton label="Gọi bố mẹ" icon="lock" tone="white" small onPress={() => router.push('/pro')} />
    </KScreen>
  );
}
