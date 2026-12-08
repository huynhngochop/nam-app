/**
 * "Bố mẹ cùng học": câu nói hằng ngày giữa bố mẹ và con theo tình huống (bản miễn phí mở 50 câu, Pro mở hết),
 * tìm từ/câu không dấu, và danh sách đã lưu. Danh sách dài dùng FlashList (CLAUDE.md).
 */
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import Feather from '@expo/vector-icons/Feather';
import { useKids } from '../config';
import { useKid } from '../store';
import { say } from '../speech';
import { savedItems, search, type Hit } from '../logic/search';
import { BigButton, Card, KScreen, KText, TopBar } from '../ui/kit';
import { useContent } from './home';
import { useAccess } from './access';

const SAVED = 'saved';

function IconTap({
  icon,
  label,
  onPress,
  color,
  filled,
}: {
  icon: React.ComponentProps<typeof Feather>['name'];
  label: string;
  onPress: () => void;
  color: string;
  filled?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: filled ?? 'transparent',
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Feather name={icon} size={22} color={color} />
    </Pressable>
  );
}

/** Một dòng câu nói hoặc từ: chạm để nghe, nút nghe chậm, nút lưu. Mục của bản Pro thì hiện ổ khoá. */
const ItemRow = React.memo(function ItemRow({ item, saved, locked }: { item: Hit; saved: boolean; locked: boolean }) {
  const cfg = useKids();
  const { c } = cfg;
  const romaji = useKid((s) => s.romaji);
  const toggleSaved = useKid((s) => s.toggleSaved);
  const play = (slow?: boolean) => say(item.text, cfg.ttsLang, { slow });
  const isWord = item.kind === 'word';
  const openPro = () => router.push(isWord ? { pathname: '/locked', params: { topic: item.group } } : '/pro');
  const badge = isWord
    ? { label: 'Từ', bg: c.soft, fg: c.ink }
    : item.who === 'C'
      ? { label: 'Con nói', bg: c.green, fg: '#FFFFFF' }
      : { label: 'Bố mẹ nói', bg: c.accent, fg: '#FFFFFF' };
  return (
    <Pressable
      onPress={locked ? openPro : () => play()}
      onLongPress={
        isWord && !locked
          ? () => router.push({ pathname: '/word/[id]', params: { id: item.group, i: String(item.index) } })
          : undefined
      }
      accessibilityRole="button"
      accessibilityLabel={locked ? `${item.vi}. Bản Pro` : `Nghe: ${item.text}. ${item.vi}`}
      style={({ pressed }) => ({
        backgroundColor: c.card,
        borderRadius: 20,
        padding: 12,
        marginBottom: 10,
        borderBottomWidth: 4,
        borderBottomColor: c.line,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        opacity: pressed ? 0.85 : locked ? 0.7 : 1,
      })}
    >
      {isWord ? <Text style={{ fontSize: 34 }}>{item.emoji}</Text> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <View
          style={{
            alignSelf: 'flex-start',
            backgroundColor: badge.bg,
            borderRadius: 999,
            paddingHorizontal: 8,
            paddingVertical: 2,
          }}
        >
          <KText v="tiny" color={badge.fg}>
            {badge.label}
          </KText>
        </View>
        <KText v="body">{item.text}</KText>
        {romaji && item.romaji ? (
          <KText v="small" color={c.accent}>
            {item.romaji}
          </KText>
        ) : null}
        <KText v="small" muted>
          {item.vi}
        </KText>
      </View>
      {locked ? (
        <IconTap icon="lock" label="Mở bằng bản Pro" onPress={openPro} color={c.ink} filled={c.sun} />
      ) : (
        <View style={{ alignItems: 'center' }}>
          <IconTap icon="volume-2" label="Nghe" onPress={() => play()} color={c.accent} />
          <IconTap icon="clock" label="Nghe chậm" onPress={() => play(true)} color={c.muted} />
          <IconTap
            icon="star"
            label={saved ? 'Bỏ lưu' : 'Lưu lại'}
            onPress={() => toggleSaved(item.id)}
            color={saved ? c.ink : c.muted}
            filled={saved ? c.sun : undefined}
          />
        </View>
      )}
    </Pressable>
  );
});

function HitList({ data, empty }: { data: Hit[]; empty: React.ReactNode }) {
  const saved = useKid((s) => s.saved);
  const access = useAccess();
  const savedSet = useMemo(() => new Set(saved), [saved]);
  const render = useCallback(
    ({ item }: { item: Hit }) => (
      <ItemRow
        item={item}
        saved={savedSet.has(item.id)}
        locked={item.kind === 'word' ? !access.wordOpen(item.id) : !access.phraseOpen(item.id)}
      />
    ),
    [savedSet, access],
  );
  if (!data.length) return <>{empty}</>;
  return (
    <FlashList
      data={data}
      extraData={[savedSet, access]}
      keyExtractor={(h) => `${h.kind}:${h.id}`}
      renderItem={render}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    />
  );
}

export function TogetherScreen() {
  const { c } = useKids();
  const content = useContent();
  const saved = useKid((s) => s.saved);
  const access = useAccess();
  const total = useMemo(() => content.phrases.reduce((n, s) => n + s.phrases.length, 0), [content]);
  return (
    <KScreen scroll standalone>
      <TopBar
        title="Bố mẹ cùng học"
        right={
          <Pressable
            onPress={() => router.push('/search')}
            accessibilityRole="button"
            accessibilityLabel="Tìm từ và câu"
            style={{
              width: 52,
              height: 52,
              borderRadius: 18,
              backgroundColor: c.card,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Feather name="search" size={24} color={c.accent} />
          </Pressable>
        }
      />
      <KText muted>
        {total} câu nói hằng ngày giữa bố mẹ và con, chia theo {content.phrases.length} tình huống. Chạm vào câu để
        nghe, chạm đồng hồ để nghe chậm, chạm ngôi sao để lưu lại ôn sau.
        {access.isPro
          ? ''
          : ` Bản miễn phí mở ${access.freePhrases} câu (vài câu đầu của mỗi tình huống); bản Pro mở hết.`}
      </KText>
      <Card
        onPress={() => router.push(`/together/${SAVED}`)}
        bg={c.sun}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomColor: c.sunDark }}
        label={`Đã lưu: ${saved.length} mục`}
      >
        <Feather name="star" size={30} color={c.ink} />
        <View style={{ flex: 1 }}>
          <KText v="body">Đã lưu</KText>
          <KText v="tiny">{saved.length ? `${saved.length} từ và câu` : 'Chưa lưu mục nào'}</KText>
        </View>
        <Feather name="chevron-right" size={24} color={c.ink} />
      </Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {content.phrases.map((s) => (
          <Card
            key={s.id}
            onPress={() => router.push(`/together/${s.id}`)}
            bg={s.tint}
            style={{ width: '47.5%', flexDirection: 'row', alignItems: 'center', gap: 10 }}
            label={s.title.vi}
          >
            <Text style={{ fontSize: 34 }}>{s.emoji}</Text>
            <View style={{ flex: 1 }}>
              <KText v="small" lines={2}>
                {s.title.vi}
              </KText>
              <KText v="tiny" muted lines={1}>
                {s.title.text} ·{' '}
                {access.isPro
                  ? s.phrases.length
                  : `${s.phrases.filter((p) => access.phraseOpen(p.id)).length}/${s.phrases.length}`}
              </KText>
            </View>
          </Card>
        ))}
      </View>
    </KScreen>
  );
}

export function TogetherListScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const content = useContent();
  const saved = useKid((s) => s.saved);
  const section = content.phrases.find((s) => s.id === id);
  const data = useMemo<Hit[]>(() => {
    if (id === SAVED) return savedItems(content, saved);
    if (!section) return [];
    return section.phrases.map((p, index) => ({
      kind: 'phrase',
      id: p.id,
      text: p.text,
      romaji: p.romaji,
      vi: p.vi,
      emoji: section.emoji,
      group: section.id,
      index,
      who: p.who,
    }));
    // Danh sách "Đã lưu" chỉ chụp lại khi mở màn, để bỏ lưu không làm dòng biến mất dưới tay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content, id, section]);

  if (id !== SAVED && !section)
    return (
      <KScreen>
        <TopBar title="Không tìm thấy" />
        <KText v="h2" center>
          Không có tình huống này. Mình quay lại nhé!
        </KText>
        <BigButton label="Bố mẹ cùng học" icon="users" onPress={() => router.replace('/together')} />
      </KScreen>
    );

  return (
    <KScreen standalone bg={section?.tint}>
      <TopBar title={section ? `${section.emoji} ${section.title.vi}` : 'Đã lưu'} />
      <HitList
        data={data}
        empty={
          <KText muted center>
            Chưa lưu mục nào. Chạm ngôi sao bên cạnh một từ hoặc câu để lưu lại ôn sau.
          </KText>
        }
      />
    </KScreen>
  );
}

export function SearchScreen() {
  const { c } = useKids();
  const content = useContent();
  const [q, setQ] = useState('');
  const hits = useMemo(() => search(content, q), [content, q]);
  return (
    <KScreen standalone>
      <TopBar title="Tìm từ và câu" />
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: c.card,
          borderRadius: 18,
          paddingHorizontal: 14,
          minHeight: 52,
          borderBottomWidth: 4,
          borderBottomColor: c.line,
        }}
      >
        <Feather name="search" size={22} color={c.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Gõ từ tiếng Việt hoặc ngoại ngữ…"
          placeholderTextColor={c.muted}
          autoFocus
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          accessibilityLabel="Ô tìm từ và câu"
          style={{ flex: 1, fontSize: 17, color: c.ink, paddingVertical: 10 }}
        />
        {q ? (
          <Pressable onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel="Xoá ô tìm" hitSlop={8}>
            <Feather name="x" size={22} color={c.muted} />
          </Pressable>
        ) : null}
      </View>
      <HitList
        data={hits}
        empty={
          <KText muted center>
            {q.trim()
              ? `Chưa có kết quả cho “${q.trim()}”. Thử gõ ngắn hơn hoặc gõ không dấu.`
              : 'Ví dụ: “con mèo”, “ăn cơm”, “cảm ơn”. Giữ lâu một từ để mở thẻ từ.'}
          </KText>
        }
      />
    </KScreen>
  );
}
