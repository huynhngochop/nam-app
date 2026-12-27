/**
 * Thư viện nhạc có sẵn trong máy (100 bài, không cần mạng): ô tìm (bỏ dấu), lọc theo tâm trạng và phong cách, nghe thử
 * từng bài, bấm "Dùng" để đặt làm nhạc nền. Danh sách ảo hoá bằng FlashList nên mở tức thì dù có nhiều bài.
 */
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { Chip, Chips, Icon, T, TextField, radius, useTheme } from '@nam/ui';
import {
  BUILT_IN_MUSIC,
  GENRE_LABEL,
  MOOD_LABEL,
  MUSIC_FILTERS,
  genresInLibrary,
  musicSource,
  searchMusic,
  type BuiltInTrack,
} from '../../resources/music';
import { formatMs } from '../../editor/ops';

const ROW_HEIGHT = 64;

/** Một người nghe thử dùng chung: bài mới thì dừng bài cũ; trả về hàm dừng. */
let player: AudioPlayer | null = null;
function stopPreview() {
  try {
    player?.pause();
    player?.remove();
  } catch {
    // Trình phát đã bị giải phóng.
  }
  player = null;
}

const Row = memo(function Row({
  track,
  playing,
  current,
  onPreview,
  onUse,
}: {
  track: BuiltInTrack;
  playing: boolean;
  current: boolean;
  onPreview: (t: BuiltInTrack) => void;
  onUse: (t: BuiltInTrack) => void;
}) {
  const { c } = useTheme();
  const mood = MOOD_LABEL[track.moods[0]] ?? '';
  const genre = GENRE_LABEL[track.genre ?? ''] ?? '';
  return (
    <View
      style={{
        height: ROW_HEIGHT,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 4,
        borderBottomWidth: 1,
        borderBottomColor: c.line,
      }}
    >
      <Pressable
        onPress={() => onPreview(track)}
        accessibilityRole="button"
        accessibilityLabel={`${playing ? 'Dừng nghe' : 'Nghe thử'} ${track.name}`}
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: playing ? c.a : c.surface2,
        }}
      >
        <Icon name={playing ? 'pause' : 'play'} size={18} color={playing ? c.onAccent : c.ink} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <T v="body" weight="semibold" numberOfLines={1}>
          {track.name}
        </T>
        <T v="caption" muted numberOfLines={1}>
          {[genre, mood, `${track.bpm} bpm`, formatMs(track.durationMs)].filter(Boolean).join(' · ')}
        </T>
      </View>
      <Pressable
        onPress={() => onUse(track)}
        accessibilityRole="button"
        accessibilityLabel={`Dùng bài ${track.name}`}
        style={{
          paddingHorizontal: 14,
          height: 34,
          borderRadius: radius.pill,
          justifyContent: 'center',
          backgroundColor: current ? c.surface2 : c.a,
        }}
      >
        <T v="caption" weight="bold" color={current ? c.inkMuted : c.onAccent}>
          {current ? 'Đang dùng' : 'Dùng'}
        </T>
      </Pressable>
    </View>
  );
});

export function MusicLibrary({
  currentTitle,
  onUse,
  height = 340,
}: {
  /** Tên bài đang dùng (để đánh dấu). */
  currentTitle?: string;
  onUse: (t: BuiltInTrack) => void;
  height?: number;
}) {
  const [text, setText] = useState('');
  const [filter, setFilter] = useState('all');
  const [genre, setGenre] = useState<string | undefined>(undefined);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const playingIdRef = useRef<string | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stopPreview();
    };
  }, []);

  const genres = useMemo(() => genresInLibrary(), []);
  const list = useMemo(() => searchMusic({ text, filter, genre }), [text, filter, genre]);

  const preview = useCallback((t: BuiltInTrack) => {
    const wasPlaying = player && playingIdRef.current === t.id;
    stopPreview();
    if (wasPlaying) {
      playingIdRef.current = null;
      setPlayingId(null);
      return;
    }
    try {
      const p = createAudioPlayer(musicSource(t));
      p.loop = true;
      p.play();
      player = p;
      playingIdRef.current = t.id;
      setPlayingId(t.id);
    } catch {
      playingIdRef.current = null;
      setPlayingId(null);
    }
  }, []);
  const use = useCallback(
    (t: BuiltInTrack) => {
      stopPreview();
      playingIdRef.current = null;
      setPlayingId(null);
      onUse(t);
    },
    [onUse],
  );

  return (
    <View style={{ gap: 10 }}>
      <TextField
        value={text}
        onChangeText={setText}
        placeholder={`Tìm trong ${BUILT_IN_MUSIC.length} bài: tên, tâm trạng, phong cách`}
        accessibilityLabel="Tìm nhạc"
        returnKeyType="search"
      />
      <Chips scroll>
        {MUSIC_FILTERS.map((f) => (
          <Chip key={f.id} label={f.label} selected={filter === f.id} onPress={() => setFilter(f.id)} />
        ))}
      </Chips>
      <Chips scroll>
        <Chip label="Mọi phong cách" selected={!genre} onPress={() => setGenre(undefined)} />
        {genres.map((g) => (
          <Chip
            key={g}
            label={GENRE_LABEL[g] ?? g}
            selected={genre === g}
            onPress={() => setGenre(genre === g ? undefined : g)}
          />
        ))}
      </Chips>
      <T v="caption" muted>
        {list.length} bài
      </T>
      <View style={{ height }}>
        <FlashList
          data={list}
          keyExtractor={(x) => x.id}
          extraData={`${playingId}|${currentTitle}`}
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <Row
              track={item}
              playing={playingId === item.id}
              current={!!currentTitle && currentTitle === item.name}
              onPreview={preview}
              onUse={use}
            />
          )}
          ListEmptyComponent={
            <T muted style={{ padding: 16, textAlign: 'center' }}>
              Không có bài nào khớp. Thử bỏ bớt bộ lọc.
            </T>
          }
        />
      </View>
    </View>
  );
}
