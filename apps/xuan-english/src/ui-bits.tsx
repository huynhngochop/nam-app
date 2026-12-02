/** Thành phần nhỏ dùng chung cho các màn học mới. */
import React from 'react';
import { View } from 'react-native';
import { AdBanner, T, useTheme } from '@nam/ui';
import { useXuan } from './store';
import { SKILLS, SKILL_VI, type Skill } from './assessment';

/**
 * Quảng cáo cho màn KHÔNG có thanh menu (quy tắc 29/11/2026): đặt cuối `footer` của `Screen`, sau nút chính,
 * cách nút một khoảng. Không dùng ở màn đang làm bài (thẻ từ, luyện tập, đang viết/nghe/đọc, nói 1:1, thi thử).
 */
export function FooterAd() {
  const isPro = useXuan((s) => s.isPro);
  if (isPro) return null;
  return (
    <View style={{ marginTop: 12 }}>
      <AdBanner />
    </View>
  );
}

/** Ô band 4 kỹ năng (màn Hôm nay). `optional`: kỹ năng đang là tùy chọn (Viết dưới 5.0). */
export function SkillBoxes({
  bands,
  weakest,
  optional,
}: {
  bands: Record<Skill, number>;
  weakest: Skill | null;
  optional?: Skill[];
}) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {SKILLS.map((k) => {
        const opt = optional?.includes(k);
        const weak = !opt && k === weakest;
        return (
          <View
            key={k}
            accessible
            accessibilityLabel={`${SKILL_VI[k]} ${bands[k].toFixed(1)}${opt ? ', tùy chọn' : weak ? ', yếu nhất' : ''}`}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: 8,
              borderRadius: 12,
              borderWidth: weak ? 2 : 1,
              borderStyle: opt ? 'dashed' : 'solid',
              borderColor: weak ? c.a2 : c.line,
              backgroundColor: opt ? c.surface2 : c.surface,
            }}
          >
            <T v="caption" muted>
              {SKILL_VI[k]}
            </T>
            <T v="headline" color={opt ? c.inkMuted : undefined}>
              {bands[k].toFixed(1)}
            </T>
            <T v="caption" style={{ fontSize: 10 }} color={weak ? c.a2 : c.inkMuted}>
              {opt ? 'tùy chọn' : weak ? 'yếu nhất' : ' '}
            </T>
          </View>
        );
      })}
    </View>
  );
}
