import React, { useCallback, useMemo, useState } from 'react';
import { Image, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { Badge, Button, Chip, Chips, EmptyState, ListItem, Row, Screen, T } from '@nam/ui';
import { relativeTime } from '@nam/core';
import { KIND_LABEL, useEvents } from '../../src/events';
import { useMN } from '../../src/store';
import type { EventKind } from '../../src/types';

const KINDS: EventKind[] = ['person', 'vehicle', 'package', 'animal', 'motion', 'sound', 'tamper', 'offline'];

/** Thông báo: mọi sự kiện mới nhất trước, lọc theo loại; mở tab thì đánh dấu đã xem. */
export default function Alerts() {
  const events = useEvents((s) => s.events);
  const markSeen = useEvents((s) => s.markSeen);
  const cams = useMN((s) => s.cameras);
  const [kind, setKind] = useState<EventKind | null>(null);
  const list = useMemo(() => (kind ? events.filter((e) => e.kind === kind) : events), [events, kind]);
  // Tab giữ nguyên khi chuyển tab, nên đánh dấu đã xem mỗi lần tab được mở (không chỉ lần đầu).
  useFocusEffect(
    useCallback(() => {
      const t = setTimeout(() => markSeen(), 1500);
      return () => clearTimeout(t);
    }, [markSeen]),
  );
  const name = (id: string) => cams.find((c) => c.id === id)?.name ?? 'Camera đã xoá';

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: 16, paddingTop: 8, gap: 8 }}>
        <Row between>
          <T v="title" accessibilityRole="header">
            Thông báo
          </T>
          {events.length ? (
            <Button title="Xoá hết" variant="text" size="sm" onPress={() => useEvents.getState().clear()} />
          ) : null}
        </Row>
        <Chips scroll>
          <Chip label="Tất cả" selected={!kind} onPress={() => setKind(null)} />
          {KINDS.map((k) => (
            <Chip key={k} label={KIND_LABEL[k]} selected={kind === k} onPress={() => setKind(kind === k ? null : k)} />
          ))}
        </Chips>
      </View>
      <View style={{ flex: 1, paddingHorizontal: 16 }}>
        <FlashList
          data={list}
          keyExtractor={(e) => e.id}
          ListEmptyComponent={
            <EmptyState
              icon="bell"
              title="Chưa có sự kiện"
              body="Camera có ONVIF hoặc tài khoản Ezviz/Imou sẽ báo về đây khi có người, xe, gói hàng."
            />
          }
          renderItem={({ item }) => (
            <ListItem
              title={`${KIND_LABEL[item.kind]} · ${name(item.camId)}`}
              subtitle={`${relativeTime(item.at)}${item.label ? ` · ${item.label}` : ''}${item.source === 'hub' ? ' · từ Hub' : ''}`}
              left={
                item.thumb ? (
                  <Image
                    source={{ uri: item.thumb }}
                    style={{ width: 72, height: 44, borderRadius: 6, backgroundColor: '#1f2630' }}
                  />
                ) : (
                  <View style={{ width: 72, height: 44, borderRadius: 6, backgroundColor: '#1f2630' }} />
                )
              }
              right={!item.seen ? <Badge label="Mới" tone="warning" /> : undefined}
              onPress={() => router.push(`/camera/${item.camId}`)}
            />
          )}
        />
      </View>
    </Screen>
  );
}
