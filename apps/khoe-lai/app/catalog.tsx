import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppBar, Chip, Chips, Icon, SearchField, T, useLayout, useTheme } from '@nam/ui';
import { CONDITIONS, GROUP_NAMES, TIER_LABEL } from '../src/data/conditions';
import { searchConditions } from '../src/lib/search';
import type { Condition, Tier } from '../src/data/types';
import { goBack } from '../src/nav';
import { BottomAd } from '../src/adSlots';
import { GROUP_STYLE, GroupBadge } from '../src/look';

type Row = { k: 'g'; name: string; count: number; open: boolean } | { k: 'c'; c: Condition };

/** Danh mục toàn bộ bệnh: tìm không dấu, lọc theo mức an toàn, nhóm mở/đóng. */
export default function Catalog() {
  const { c } = useTheme();
  const layout = useLayout();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [tier, setTier] = useState<Tier | 'all'>('all');
  const [open, setOpen] = useState<string>('Thắt lưng');
  const rows = useMemo(() => {
    const hits = searchConditions(q).filter((x) => tier === 'all' || x.tier === tier);
    const out: Row[] = [];
    for (const g of GROUP_NAMES) {
      const items = hits.filter((x) => x.group === g);
      if (!items.length) continue;
      const isOpen = q.trim() ? true : open === g;
      out.push({ k: 'g', name: g, count: items.length, open: isOpen });
      if (isOpen) items.forEach((x) => out.push({ k: 'c', c: x }));
    }
    return out;
  }, [q, tier, open]);
  const dot = (t: Tier) => (t === 'tu' ? c.a : t === 'bs' ? '#b54708' : c.negative);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingHorizontal: layout.gutter, gap: 10, paddingBottom: 8 }}>
        <View style={{ paddingTop: insets.top }}>
          <AppBar onBack={goBack} title={`Danh mục ${CONDITIONS.length} bệnh`} />
        </View>
        <SearchField value={q} onChangeText={setQ} placeholder="Gõ tên bệnh: gối, vai, đột quỵ…" />
        <Chips scroll>
          <Chip label="Tất cả" selected={tier === 'all'} onPress={() => setTier('all')} />
          {(['tu', 'bs', 'gs'] as Tier[]).map((t) => (
            <Chip key={t} label={TIER_LABEL[t].label} selected={tier === t} onPress={() => setTier(t)} />
          ))}
        </Chips>
      </View>
      <FlashList
        data={rows}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: layout.gutter, paddingBottom: 24 }}
        getItemType={(r) => r.k}
        keyExtractor={(r) => (r.k === 'g' ? `g:${r.name}` : r.c.id)}
        ListEmptyComponent={
          <T v="body" muted center style={{ paddingVertical: 32 }}>
            Chưa có bệnh này trong danh mục.
          </T>
        }
        renderItem={({ item: r }) =>
          r.k === 'g' ? (
            <Pressable
              onPress={() => setOpen(open === r.name ? '' : r.name)}
              accessibilityRole="button"
              accessibilityState={{ expanded: r.open }}
              style={{
                minHeight: 56,
                marginTop: 8,
                paddingHorizontal: 14,
                borderRadius: 14,
                backgroundColor: GROUP_STYLE[r.name]?.tint ?? c.surface,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <GroupBadge group={r.name} size={34} />
              <T v="headline" style={{ flex: 1 }} color={GROUP_STYLE[r.name]?.ink}>
                {r.name}
              </T>
              <View style={{ backgroundColor: c.surface, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 }}>
                <T v="caption" accent weight="bold">
                  {r.count}
                </T>
              </View>
              <Icon name={r.open ? 'chevron-up' : 'chevron-down'} color={c.inkMuted} />
            </Pressable>
          ) : (
            <Pressable
              onPress={() => router.push({ pathname: '/condition/[id]', params: { id: r.c.id } })}
              accessibilityRole="button"
              accessibilityLabel={`${r.c.name}, ${TIER_LABEL[r.c.tier].label}`}
              style={{
                minHeight: 48,
                paddingHorizontal: 14,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                borderBottomWidth: 1,
                borderColor: c.line,
                backgroundColor: c.surface,
              }}
            >
              <View
                style={{
                  width: 10,
                  height: 10,
                  backgroundColor: dot(r.c.tier),
                  borderRadius: r.c.tier === 'tu' ? 5 : 2,
                  transform: r.c.tier === 'gs' ? [{ rotate: '45deg' }] : undefined,
                }}
              />
              <T v="body" style={{ flex: 1 }}>
                {r.c.name}
              </T>
              <T v="caption" muted>
                {TIER_LABEL[r.c.tier].short}
              </T>
            </Pressable>
          )
        }
      />
      <BottomAd />
    </View>
  );
}
