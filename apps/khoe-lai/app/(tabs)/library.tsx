import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Badge, Chip, Chips, Row, SearchField, T, Toggle, useLayout, useTheme } from '@nam/ui';
import { REGION_LABEL } from '../../src/data/exercises';
import { searchExercises } from '../../src/lib/search';
import type { Exercise, Region } from '../../src/data/types';
import { Title } from '../../src/look';
import { PoseFigure } from '../../src/figures';
import { FolkSeal } from '../../src/components';

const REGIONS = Object.keys(REGION_LABEL) as Region[];

/** Thư viện bài tập: tìm không dấu, lọc vùng, lọc "không cần dụng cụ". */
export default function Library() {
  const { c } = useTheme();
  const layout = useLayout();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [region, setRegion] = useState<Region | 'all'>('all');
  const [noGear, setNoGear] = useState(false);
  const list = useMemo(
    () => searchExercises(q).filter((e) => (region === 'all' || e.region === region) && (!noGear || !e.equipment)),
    [q, region, noGear],
  );
  const renderItem = ({ item: e }: { item: Exercise }) => (
    <Pressable
      onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: e.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${e.name}${e.folk ? ', bài dân gian' : ''}`}
      style={{
        flexDirection: 'row',
        gap: 12,
        alignItems: 'center',
        padding: 10,
        marginBottom: 8,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: c.line,
        backgroundColor: c.surface,
      }}
    >
      <View
        style={{
          width: 100,
          height: 78,
          borderRadius: 14,
          backgroundColor: c.at,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <PoseFigure id={e.id} size={98} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <T v="headline">{e.name}</T>
        <Row gap={6} wrap>
          <Badge label={REGION_LABEL[e.region]} />
          <Badge label={`Mức ${e.level}`} />
          <Badge label={`${e.minutes} phút`} />
          {e.folk ? <FolkSeal small /> : null}
        </Row>
        {e.folk ? (
          <T v="caption" weight="semibold" color="#7a2e0e">
            Có thể chưa đúng với bệnh của bạn · hỏi bác sĩ trước khi tập
          </T>
        ) : null}
      </View>
    </Pressable>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <View style={{ paddingHorizontal: layout.gutter, gap: 10, paddingTop: 12, paddingBottom: 8 }}>
        <Title size={28} accessibilityRole="header">
          Thư viện bài tập
        </Title>
        <SearchField value={q} onChangeText={setQ} placeholder="Tên bài tập, vùng đau…" />
        <Chips scroll>
          <Chip label="Tất cả" selected={region === 'all'} onPress={() => setRegion('all')} />
          {REGIONS.map((r) => (
            <Chip key={r} label={REGION_LABEL[r]} selected={region === r} onPress={() => setRegion(r)} />
          ))}
        </Chips>
        <Row between>
          <Row gap={8}>
            <Toggle value={noGear} onChange={setNoGear} label="Không cần dụng cụ" />
            <T v="body">Không cần dụng cụ</T>
          </Row>
          <T v="caption" muted>
            {list.length} bài
          </T>
        </Row>
      </View>
      <FlashList
        data={list}
        keyExtractor={(e) => e.id}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: layout.gutter, paddingBottom: 16 }}
        ListEmptyComponent={
          <T v="body" muted center style={{ paddingVertical: 32 }}>
            Chưa có bài phù hợp. Thử từ khóa khác hoặc bỏ bộ lọc.
          </T>
        }
      />
    </View>
  );
}
