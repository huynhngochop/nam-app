/**
 * E3 hiệu ứng âm thanh: 64 tiếng đóng sẵn theo 8 nhóm, không cần mạng. Chạm tên để nghe thử, bấm "Thêm" để đặt vào
 * rãnh âm thanh tại đầu phát; sau đó kéo trên timeline như mọi mục khác.
 */
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { Chip, Chips, Icon, T, TextField, radius, useTheme } from '@nam/ui';
import { uid } from '@nam/core';
import type { Project } from '../../engine/types';
import { addSfxAudio } from '../../editor/ops-round4';
import { SFX_GROUPS, sfxIn, sfxSource, sfxUri, type SfxSound } from '../../resources/sfx';
import { editor3 as e3 } from '../../i18n/editor3';
import type { Apply } from './sheets';

const ROW_HEIGHT = 56;

let player: AudioPlayer | null = null;
function stopPreview() {
  try {
    player?.pause();
    player?.remove();
  } catch {
    // đã giải phóng
  }
  player = null;
}

const fmtSec = (ms: number) => `${(Math.round(ms / 100) / 10).toLocaleString('vi-VN')} giây`;

const Row = memo(function Row({
  s,
  playing,
  onPreview,
  onAdd,
}: {
  s: SfxSound;
  playing: boolean;
  onPreview: (s: SfxSound) => void;
  onAdd: (s: SfxSound) => void;
}) {
  const { c } = useTheme();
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
        onPress={() => onPreview(s)}
        accessibilityRole="button"
        accessibilityLabel={`${e3.sfx.listen} ${s.name}`}
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: playing ? c.a : c.surface2,
        }}
      >
        <Icon name={playing ? 'pause' : 'play'} size={16} color={playing ? c.onAccent : c.ink} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <T v="body" weight="semibold" numberOfLines={1}>
          {s.name}
        </T>
        <T v="caption" muted>
          {fmtSec(s.durationMs)}
        </T>
      </View>
      <Pressable
        onPress={() => onAdd(s)}
        accessibilityRole="button"
        accessibilityLabel={`${e3.sfx.add} ${s.name}`}
        style={{
          paddingHorizontal: 14,
          height: 32,
          borderRadius: radius.pill,
          justifyContent: 'center',
          backgroundColor: c.a,
        }}
      >
        <T v="caption" weight="bold" color={c.onAccent}>
          {e3.sfx.add}
        </T>
      </Pressable>
    </View>
  );
});

export function SfxBody({
  project,
  timeMs,
  apply,
  toast,
  onAdded,
}: {
  project: Project;
  timeMs: number;
  apply: Apply;
  toast: (s: string) => void;
  onAdded: (audioId: string) => void;
}) {
  const [group, setGroup] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const playingRef = useRef<string | null>(null);
  const busy = useRef(false);
  useEffect(() => () => stopPreview(), []);
  const list = useMemo(() => sfxIn(group, text), [group, text]);

  const preview = useCallback((s: SfxSound) => {
    const again = player && playingRef.current === s.id;
    stopPreview();
    playingRef.current = null;
    setPlayingId(null);
    if (again) return;
    try {
      const p = createAudioPlayer(sfxSource(s));
      p.play();
      player = p;
      playingRef.current = s.id;
      setPlayingId(s.id);
      // Tiếng ngắn: tự bỏ dấu "đang phát" khi hết.
      setTimeout(() => {
        if (playingRef.current === s.id) {
          playingRef.current = null;
          setPlayingId(null);
        }
      }, s.durationMs + 150);
    } catch {
      // không phát được thì thôi
    }
  }, []);

  const add = useCallback(
    async (s: SfxSound) => {
      if (busy.current || !project.main.length) return;
      busy.current = true;
      stopPreview();
      try {
        const uri = await sfxUri(s);
        const id = uid();
        apply((p, now) => addSfxAudio(p, id, { uri, durationMs: s.durationMs, title: s.name }, timeMs, now));
        toast(e3.sfx.added(s.name));
        onAdded(id);
      } catch {
        toast(e3.sfx.fail);
      } finally {
        busy.current = false;
      }
    },
    [apply, onAdded, project.main.length, timeMs, toast],
  );

  return (
    <View style={{ gap: 10 }}>
      <TextField value={text} onChangeText={setText} placeholder={e3.sfx.search} accessibilityLabel={e3.sfx.search} />
      <Chips scroll>
        <Chip label={e3.sfx.all} selected={!group} onPress={() => setGroup(null)} />
        {SFX_GROUPS.map((g) => (
          <Chip key={g.id} label={g.label} selected={group === g.id} onPress={() => setGroup(g.id)} />
        ))}
      </Chips>
      <T v="caption" muted>
        {e3.sfx.count(list.length)}
      </T>
      <View style={{ height: 320 }}>
        <FlashList
          data={list}
          keyExtractor={(x) => x.id}
          extraData={playingId}
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <Row s={item} playing={playingId === item.id} onPreview={preview} onAdd={(s) => void add(s)} />
          )}
        />
      </View>
    </View>
  );
}
