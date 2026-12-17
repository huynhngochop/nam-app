import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppBar, Chip, Chips, EmptyState, Screen, T, radius, useTheme } from '@nam/ui';
import { conditionById } from '../../src/data/conditions';
import { KIND_LABEL, NOTES, tipsFor } from '../../src/data/tips';
import type { TipKind } from '../../src/data/types';
import { EvidenceBadge, FOLK_BG, FOLK_LINE, FolkSeal, Note, SourceLine } from '../../src/components';
import { goBack } from '../../src/nav';
import { BottomAd } from '../../src/adSlots';

/** Mẹo tự chăm sóc, thuốc, mẹo dân gian của một bệnh, kèm nhãn bằng chứng, nguồn và câu lưu ý bắt buộc. */
export default function Tips() {
  const { c, scheme } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const cond = conditionById(String(id));
  const [kind, setKind] = useState<TipKind>('self');
  const tips = useMemo(() => (cond ? tipsFor(cond, kind) : []), [cond, kind]);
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
        <T v="title" accessibilityRole="header">
          Mẹo &amp; thuốc: đã kiểm chứng chưa?
        </T>
        <T v="caption" muted>
          {cond.name}
        </T>
        <Chips scroll>
          {(Object.keys(KIND_LABEL) as TipKind[]).map((k) => (
            <Chip key={k} label={KIND_LABEL[k]} selected={kind === k} onPress={() => setKind(k)} />
          ))}
        </Chips>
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
