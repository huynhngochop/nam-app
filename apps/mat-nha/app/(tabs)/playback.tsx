import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { Chip, Chips, EmptyState, Icon, ListItem, Row, Screen, T, useTheme, useToast } from '@nam/ui';
import { hhmm } from '@nam/core';
import { playbackUrl } from '../../src/connectors';
import { KIND_LABEL, useEvents } from '../../src/events';
import { useAppActive } from '../../src/hooks';
import { CamView } from '../../src/native/CamView';
import { sortCams, useMN } from '../../src/store';
import type { CamError, CamEvent, EventKind } from '../../src/types';

const PLAY_ERR: Partial<Record<CamError, string>> = {
  AUTH: 'Camera báo sai mật khẩu',
  NOT_FOUND: 'Không có bản ghi ở giờ này (thẻ nhớ hoặc đầu ghi chưa ghi)',
  NETWORK: 'Mất kết nối tới camera',
  UNSUPPORTED: 'Camera không cho xem lại kiểu này',
};

const DAY = 86_400_000;
const startOf = (ms: number) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
const KIND_COLOR: Partial<Record<EventKind, string>> = {
  person: '#ffb547',
  vehicle: '#8db6ff',
  package: '#34d399',
  tamper: '#ff5d5d',
  offline: '#8c96a4',
};
const FILTERS: EventKind[] = ['person', 'vehicle', 'package', 'animal', 'motion', 'sound', 'offline'];

/** Xem lại: chọn camera và ngày, thanh 24 giờ có đánh dấu sự kiện, chạm để phát từ thẻ nhớ / đầu ghi. */
export default function Playback() {
  const { c } = useTheme();
  const toast = useToast();
  const params = useLocalSearchParams<{ cam?: string }>();
  const cams = sortCams(useMN((s) => s.cameras));
  const events = useEvents((s) => s.events);
  const [camId, setCamId] = useState<string | undefined>(params.cam);
  const [day, setDay] = useState(startOf(Date.now()));
  const [kind, setKind] = useState<EventKind | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (params.cam) setCamId(params.cam);
  }, [params.cam]);
  const cam = cams.find((x) => x.id === camId) ?? cams.find((x) => x.caps.playback !== 'none') ?? cams[0];

  const dayEvents = useMemo(
    () =>
      events.filter(
        (e) => (!cam || e.camId === cam.id) && e.at >= day && e.at < day + DAY && (!kind || e.kind === kind),
      ),
    [events, cam, day, kind],
  );

  // Tab giữ nguyên khi chuyển tab: chỉ phát khi đang mở tab và app ở màn hình (không phát có tiếng ở nền).
  const appActive = useAppActive();
  const [focused, setFocused] = useState(true);
  const [playErr, setPlayErr] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const play = async (input: number) => {
    if (!cam) return;
    // Chạm vào giờ chưa tới (hôm nay) thì xem từ lúc này lùi lại, không tạo khoảng "đến" trước "từ".
    const ms = Math.min(input, Date.now() - 60_000);
    setAt(ms);
    setPlayErr(null);
    try {
      const from = new Date(Math.max(day, ms - 10_000));
      const to = new Date(Math.min(day + DAY - 1000, Date.now(), ms + 3 * 3_600_000));
      const u = await playbackUrl(cam, from, to);
      if (!u) {
        toast('Camera này chưa hỗ trợ xem lại trong Mắt Nhà', { tone: 'error' });
        return;
      }
      setUrl(u);
    } catch (e) {
      toast((e as Error).message, { tone: 'error' });
    }
  };

  if (!cams.length) {
    return (
      <Screen>
        <EmptyState
          icon="play-circle"
          title="Chưa có camera"
          body="Thêm camera để xem lại video từ thẻ nhớ hoặc đầu ghi."
          action="Thêm camera"
          onAction={() => router.push('/add')}
        />
      </Screen>
    );
  }

  const today = startOf(Date.now());
  const label = day === today ? 'Hôm nay' : day === today - DAY ? 'Hôm qua' : new Date(day).toLocaleDateString('vi-VN');

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: 16, paddingTop: 8, gap: 8 }}>
        <T v="title" accessibilityRole="header">
          Phát lại
        </T>
        <Chips scroll>
          {cams.map((x) => (
            <Chip
              key={x.id}
              label={x.name}
              selected={x.id === cam?.id}
              onPress={() => {
                setCamId(x.id);
                setUrl(null);
                setAt(null);
              }}
            />
          ))}
        </Chips>
      </View>
      <View
        style={{
          marginHorizontal: 12,
          aspectRatio: 16 / 9,
          backgroundColor: '#000',
          marginTop: 8,
          borderRadius: 22,
          overflow: 'hidden',
        }}
      >
        {url ? (
          <CamView
            style={StyleSheet.absoluteFill}
            url={url}
            active={focused && appActive}
            muted={false}
            texture
            onCamState={(e) =>
              setPlayErr(e.state === 'error' ? (PLAY_ERR[e.code ?? 'UNKNOWN'] ?? 'Không phát được đoạn này') : null)
            }
            tcp={cam?.tcp}
            fit="contain"
          />
        ) : null}
        {url && playErr ? (
          <View
            style={[
              StyleSheet.absoluteFill,
              { alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.6)' },
            ]}
          >
            <T v="caption" color="#e8ecf1" center>
              {playErr}
            </T>
          </View>
        ) : null}
        {url ? null : (
          <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', padding: 24 }]}>
            <T v="caption" color="#9aa3ae" center>
              {cam?.caps.playback === 'none'
                ? 'Camera này chưa xem lại được trong Mắt Nhà. Xem lại trong app của hãng.'
                : 'Chạm vào thanh thời gian hoặc một sự kiện để xem lại'}
            </T>
          </View>
        )}
        {at ? (
          <View style={styles.time}>
            <T v="micro" color="#fff">
              {label} · {hhmm(new Date(at))}
            </T>
          </View>
        ) : null}
      </View>
      <View style={{ paddingHorizontal: 16, gap: 10, paddingTop: 12 }}>
        <Row between>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ngày trước"
            onPress={() => setDay(day - DAY)}
            hitSlop={10}
          >
            <Icon name="chevron-left" />
          </Pressable>
          <T v="headline">{label}</T>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ngày sau"
            onPress={() => day < today && setDay(day + DAY)}
            hitSlop={10}
          >
            <Icon name="chevron-right" color={day < today ? c.ink : c.line} />
          </Pressable>
        </Row>
        <Timeline day={day} events={dayEvents} at={at} onSeek={(ms) => void play(ms)} />
        <Chips scroll>
          <Chip label="Tất cả" selected={!kind} onPress={() => setKind(null)} />
          {FILTERS.map((k) => (
            <Chip key={k} label={KIND_LABEL[k]} selected={kind === k} onPress={() => setKind(kind === k ? null : k)} />
          ))}
        </Chips>
      </View>
      <View style={{ flex: 1, paddingHorizontal: 16 }}>
        <FlashList
          data={dayEvents}
          keyExtractor={(e) => e.id}
          ListEmptyComponent={
            <T v="caption" muted center style={{ paddingVertical: 24 }}>
              Không có sự kiện nào trong ngày này.
            </T>
          }
          renderItem={({ item }) => (
            <ListItem
              title={`${KIND_LABEL[item.kind]}${item.label ? ` · ${item.label}` : ''}`}
              subtitle={hhmm(new Date(item.at))}
              left={<View style={[styles.mark, { backgroundColor: KIND_COLOR[item.kind] ?? c.a }]} />}
              onPress={() => void play(item.at)}
            />
          )}
        />
      </View>
    </Screen>
  );
}

function Timeline({
  day,
  events,
  at,
  onSeek,
}: {
  day: number;
  events: CamEvent[];
  at: number | null;
  onSeek: (ms: number) => void;
}) {
  const { c } = useTheme();
  const [w, setW] = useState(1);
  return (
    <Pressable
      accessibilityRole="adjustable"
      accessibilityLabel="Thanh thời gian 24 giờ. Chạm để xem lại từ giờ đó"
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      onPress={(e) => onSeek(day + Math.max(0, Math.min(1, e.nativeEvent.locationX / w)) * DAY)}
      style={{
        height: 56,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: c.line,
        backgroundColor: c.surface,
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 12,
          height: 16,
          borderRadius: 5,
          backgroundColor: c.surface2,
        }}
      />
      {events.slice(0, 300).map((e) => (
        <View
          key={e.id}
          style={{
            position: 'absolute',
            top: 10,
            height: 14,
            width: 3,
            left: ((e.at - day) / DAY) * w,
            backgroundColor: KIND_COLOR[e.kind] ?? c.a,
          }}
        />
      ))}
      {at ? (
        <View
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            width: 2,
            left: ((at - day) / DAY) * w,
            backgroundColor: c.ink,
          }}
        />
      ) : null}
      <View
        style={{
          position: 'absolute',
          left: 8,
          right: 8,
          bottom: 4,
          flexDirection: 'row',
          justifyContent: 'space-between',
        }}
      >
        {['00:00', '06:00', '12:00', '18:00', '24:00'].map((t) => (
          <T key={t} v="micro" muted>
            {t}
          </T>
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  time: {
    position: 'absolute',
    left: 10,
    top: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 9,
    backgroundColor: 'rgba(7,9,13,0.62)',
  },
  mark: { width: 10, height: 36, borderRadius: 5 },
});
