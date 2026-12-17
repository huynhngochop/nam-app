import React from 'react';
import { Linking, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Card, Icon, Row, T, radius, useTheme } from '@nam/ui';
import { EVIDENCE_LABEL, NOTES } from './data/tips';
import { REVIEWER, SOURCE_USE_LABEL, sourceById } from './data/sources';
import { TIER_LABEL } from './data/conditions';
import type { Evidence, Tier, TipKind } from './data/types';

/** Đỏ son của dấu "DÂN GIAN" (đủ tương phản trên nền giấy và nền trắng). */
export const SEAL = '#a4342a';
/** Nền thẻ dân gian: giấy vàng nhạt, viền nâu nhạt. */
export const FOLK_BG = { light: '#fbf3e2', dark: '#2a2219' };
export const FOLK_LINE = { light: '#d9b98c', dark: '#5a4632' };

/** Dấu triện "DÂN GIAN". */
export function FolkSeal({ small }: { small?: boolean }) {
  const { scheme } = useTheme();
  const col = scheme === 'dark' ? '#f08a7c' : SEAL;
  return (
    <View
      accessibilityLabel="Mẹo dân gian"
      style={{
        alignSelf: 'flex-start',
        borderWidth: 2,
        borderColor: col,
        borderRadius: 4,
        paddingHorizontal: small ? 4 : 6,
        transform: [{ rotate: '-3deg' }],
      }}
    >
      <T v="micro" color={col} style={{ letterSpacing: 0.8 }}>
        Dân gian
      </T>
    </View>
  );
}

/** Câu lưu ý bắt buộc. `strong` = khung đỏ gạch (thuốc, dân gian); thường = dòng chữ nhạt. */
export function Note({ text, strong }: { text: string; strong?: boolean }) {
  const { c, scheme } = useTheme();
  if (!strong)
    return (
      <Row gap={8} style={{ alignItems: 'flex-start' }}>
        <Icon name="info" size={14} color={c.inkMuted} style={{ marginTop: 2 }} />
        <T v="caption" muted style={{ flex: 1 }} accessibilityRole="text">
          {text}
        </T>
      </Row>
    );
  return (
    <View
      accessibilityRole="alert"
      style={{
        flexDirection: 'row',
        gap: 8,
        padding: 10,
        borderRadius: radius.sm,
        backgroundColor: scheme === 'dark' ? '#3a211b' : '#fcebdd',
      }}
    >
      <Icon name="alert-circle" size={16} color={scheme === 'dark' ? '#f4b39c' : '#7a2e0e'} style={{ marginTop: 1 }} />
      <T v="caption" weight="semibold" color={scheme === 'dark' ? '#f4b39c' : '#7a2e0e'} style={{ flex: 1 }}>
        {text}
      </T>
    </View>
  );
}

export function noteFor(kind: TipKind) {
  return <Note text={NOTES[kind]} strong={kind !== 'self'} />;
}

const EVIDENCE_TONE: Record<Evidence, { bg: string; fg: string; bgD: string; fgD: string }> = {
  good: { bg: '#3b6b33', fg: '#ffffff', bgD: '#9cc78f', fgD: '#14200f' },
  maybe: { bg: '#f1e1bc', fg: '#5e3f08', bgD: '#4a3a1a', fgD: '#f3d99b' },
  weak: { bg: '#ece1cf', fg: '#57432f', bgD: '#2d251e', fgD: '#d8c6ad' },
  no: { bg: '#fdecea', fg: '#912018', bgD: '#3a1d19', fgD: '#f28b82' },
};

export function EvidenceBadge({ level }: { level: Evidence }) {
  const { scheme } = useTheme();
  const t = EVIDENCE_TONE[level];
  const dark = scheme === 'dark';
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: radius.pill,
        backgroundColor: dark ? t.bgD : t.bg,
      }}
    >
      <T v="caption" weight="bold" color={dark ? t.fgD : t.fg}>
        {EVIDENCE_LABEL[level]}
      </T>
    </View>
  );
}

export function TierBadge({ tier }: { tier: Tier }) {
  return (
    <Badge label={TIER_LABEL[tier].short} tone={tier === 'tu' ? 'accent' : tier === 'bs' ? 'warning' : 'negative'} />
  );
}

/** Dòng "Nguồn: …" bấm được, mở màn nguồn của bài. */
export function SourceLine({ ids, exerciseId }: { ids: string[]; exerciseId?: string }) {
  const { c } = useTheme();
  const names = [...new Set(ids.map((id) => sourceById(id)?.publisher).filter(Boolean))].join(' · ');
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push({ pathname: '/sources/[id]', params: { id: exerciseId ?? 'all' } })}
      style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6 }}
    >
      <Icon name="link" size={14} color={c.a} />
      <T v="caption" accent weight="semibold" style={{ flex: 1 }}>
        Nguồn: {names}
      </T>
    </Pressable>
  );
}

/** Thẻ nguồn đầy đủ (màn Nguồn). */
export function SourceCard({ id }: { id: string }) {
  const s = sourceById(id);
  if (!s) return null;
  return (
    <Card
      onPress={s.url ? () => Linking.openURL(s.url!).catch(() => {}) : undefined}
      accessibilityLabel={`${s.publisher}: ${s.title}`}
    >
      <Badge label={SOURCE_USE_LABEL[s.use]} tone={s.use === 'tham-khao' ? 'neutral' : 'accent'} />
      <T v="headline">
        {s.publisher} – {s.title}
      </T>
      <T v="caption" muted>
        {s.license} · lấy ngày {s.accessed.split('-').reverse().join('/')}
      </T>
      {s.url ? (
        <T v="caption" accent weight="semibold">
          Mở bài gốc ↗
        </T>
      ) : null}
    </Card>
  );
}

/** Nhãn người duyệt; chưa có thì báo rõ là chờ duyệt. */
export function ReviewerLine() {
  return (
    <T v="caption" muted>
      {REVIEWER
        ? `Duyệt bởi ${REVIEWER.name} (${REVIEWER.role}) · ${REVIEWER.date}`
        : 'Nội dung đang chờ bác sĩ / kỹ thuật viên PHCN duyệt.'}
    </T>
  );
}
