import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppBar, EmptyState, Icon, Screen, T, radius, useTheme, type IconName } from '@nam/ui';
import { Title } from '../../src/look';
import { conditionById } from '../../src/data/conditions';
import { KIND_LABEL, NOTES, tipsFor } from '../../src/data/tips';
import type { TipKind } from '../../src/data/types';
import { EvidenceBadge, FOLK_BG, FOLK_LINE, FolkSeal, Note, SourceLine } from '../../src/components';
import { goBack } from '../../src/nav';
import { BottomAd } from '../../src/adSlots';

const KIND_ICON: Record<TipKind, IconName> = { self: 'sun', meds: 'plus-square', folk: 'feather' };

/** Mẹo tự chăm sóc, thuốc, mẹo dân gian của một bệnh, kèm nhãn bằng chứng, nguồn và câu lưu ý bắt buộc. */
export default function Tips() {
  const { c, scheme } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const cond = conditionById(String(id));
  const [kind, setKind] = useState<TipKind>('self');
  const all = useMemo(() => (cond ? tipsFor(cond) : []), [cond]);
  const tips = useMemo(() => all.filter((t) => t.kind === kind), [all, kind]);
  if (!cond)
    return (
      <Screen>
        <AppBar onBack={goBack} />
        <EmptyState
          icon="search"
          title="Không tìm thấy bệnh này"
          action="Mở danh mục"
          onAction={() => router.replace('/catalog')}
        />
      </Screen>
    );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen scroll>
        <AppBar onBack={goBack} />
        <Title size={26} accessibilityRole="header">
          Mẹo, thuốc &amp; dân gian
        </Title>
        <T v="caption" muted>
          {cond.name} · có nhãn mức kiểm chứng cho từng mục
        </T>
        <View style={{ flexDirection: 'row', gap: 8 }} accessibilityRole="tablist">
          {(Object.keys(KIND_LABEL) as TipKind[]).map((k) => {
            const on = kind === k;
            const n = all.filter((t) => t.kind === k).length;
            const folk = k === 'folk';
            const bg = on ? (folk ? '#a4342a' : c.a) : folk ? FOLK_BG[scheme] : c.surface;
            return (
              <Pressable
                key={k}
                onPress={() => setKind(k)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${KIND_LABEL[k]}, ${n} mục`}
                style={{
                  flex: 1,
                  minHeight: 72,
                  borderRadius: radius.md,
                  padding: 10,
                  gap: 4,
                  backgroundColor: bg,
                  borderWidth: 1,
                  borderColor: on ? bg : folk ? FOLK_LINE[scheme] : c.line,
                }}
              >
                <Icon name={KIND_ICON[k]} size={18} color={on ? '#ffffff' : folk ? '#a4342a' : c.a} />
                <T v="caption" weight="semibold" color={on ? '#ffffff' : c.ink} numberOfLines={2}>
                  {KIND_LABEL[k]}
                </T>
                <T v="micro" color={on ? 'rgba(255,255,255,0.85)' : c.inkMuted}>
                  {n} mục
                </T>
              </Pressable>
            );
          })}
        </View>
        {kind !== 'self' ? (
          <Note
            strong
            text="Nhiều mẹo và bài thuốc dưới đây chưa được kiểm chứng đầy đủ. App không ghi liều và không thay đơn thuốc. Hỏi bác sĩ hoặc dược sĩ trước khi áp dụng."
          />
        ) : null}
        {tips.map((t) => {
          const folk = t.kind === 'folk';
          return (
            <View
              key={t.id}
              style={{
                padding: 14,
                gap: 8,
                borderRadius: radius.md,
                borderWidth: 1,
                backgroundColor: folk ? FOLK_BG[scheme] : c.surface,
                borderColor: folk ? FOLK_LINE[scheme] : c.line,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <EvidenceBadge level={t.level} />
                {folk ? <FolkSeal small /> : null}
              </View>
              <T v="headline">{t.title}</T>
              <T v="body">{t.body}</T>
              <SourceLine ids={t.sources} />
              <Note text={NOTES[t.kind]} strong={t.kind !== 'self'} />
            </View>
          );
        })}
        {!tips.length ? (
          <T v="body" muted>
            Chưa có mục nào cho bệnh này. Biên tập viên đang bổ sung.
          </T>
        ) : null}
        <T v="caption" muted>
          Mức bằng chứng do chuyên gia xác nhận trước khi phát hành.
        </T>
      </Screen>
      <BottomAd />
    </View>
  );
}
