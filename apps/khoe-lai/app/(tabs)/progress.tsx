import React, { useMemo } from 'react';
import { Share, View } from 'react-native';
import { router } from 'expo-router';
import { dateKey, track } from '@nam/core';
import { AppBar, Button, Card, IconButton, Row, Screen, T, useTheme } from '@nam/ui';
import { buildReport } from '../../src/lib/report';
import { exerciseById } from '../../src/data/exercises';
import { streak, useKL } from '../../src/store';
import { useCurrent } from '../../src/hooks';

const DAY_LABEL = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/** Tiến độ: chuỗi ngày, số buổi, mức đau 14 ngày, tuần này. Dữ liệu chỉ ở trên máy. */
export default function Progress() {
  const { c } = useTheme();
  const sessions = useKL((s) => s.sessions);
  const painLogs = useKL((s) => s.painLogs);
  const { stageIndex, program, condition, stage } = useCurrent();
  const skipped = useKL((s) => s.skipped);
  const days14 = useMemo(() => {
    const out: { day: string; level?: number }[] = [];
    const map = new Map(painLogs.map((p) => [p.day, p.level]));
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const k = dateKey(d);
      out.push({ day: k, level: map.get(k) });
    }
    return out;
  }, [painLogs]);
  const week = useMemo(() => {
    const done = new Set(sessions.map((s) => s.day));
    const now = new Date();
    const monday = new Date(now);
    monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return { label: DAY_LABEL[d.getDay()], done: done.has(dateKey(d)), future: d > now };
    });
  }, [sessions]);
  const relief = useMemo(() => {
    const both = sessions.filter((s) => s.painBefore !== undefined && s.painAfter !== undefined).slice(-10);
    if (both.length < 2) return null;
    const avg = both.reduce((m, s) => m + (s.painBefore! - s.painAfter!), 0) / both.length;
    return { n: both.length, avg: Math.round(avg * 10) / 10 };
  }, [sessions]);
  const logged = days14.filter((d) => d.level !== undefined);
  const first = logged[0]?.level;
  const last = logged[logged.length - 1]?.level;
  return (
    <Screen scroll>
      <AppBar
        title="Tiến độ"
        large
        right={<IconButton icon="settings" label="Cài đặt" onPress={() => router.push('/settings')} />}
      />
      <Row gap={8}>
        {[
          [String(streak(sessions)), 'ngày liên tiếp'],
          [String(new Set(sessions.map((s) => s.day)).size), 'ngày đã tập'],
          [`${stageIndex + 1}/${program.length}`, 'giai đoạn'],
        ].map(([n, l]) => (
          <Card key={l} style={{ flex: 1, padding: 12, gap: 2 }}>
            <T v="title" accent>
              {n}
            </T>
            <T v="caption" muted>
              {l}
            </T>
          </Card>
        ))}
      </Row>
      <Card>
        <Row between>
          <T v="headline">Mức đau 14 ngày</T>
          {first !== undefined && last !== undefined ? (
            <T v="caption" muted>
              Từ {first} → {last}
            </T>
          ) : null}
        </Row>
        <View
          accessibilityLabel={logged.length ? `Mức đau gần nhất ${last}` : 'Chưa ghi mức đau'}
          style={{
            height: 110,
            flexDirection: 'row',
            alignItems: 'flex-end',
            gap: 4,
            borderBottomWidth: 1,
            borderColor: c.line,
          }}
        >
          {days14.map((d) => (
            <View
              key={d.day}
              style={{
                flex: 1,
                height: d.level === undefined ? 3 : Math.max(4, d.level * 10),
                borderTopLeftRadius: 4,
                borderTopRightRadius: 4,
                backgroundColor: d.level === undefined ? c.line : c.a,
              }}
            />
          ))}
        </View>
        <T v="caption" muted>
          {logged.length
            ? 'Cột cao = đau nhiều. Ghi mức đau mỗi ngày ở màn Hôm nay.'
            : 'Chưa có dữ liệu. Ghi mức đau ở màn Hôm nay.'}
        </T>
      </Card>
      {relief ? (
        <Card variant="tint">
          <T v="headline">
            {relief.avg > 0
              ? `Sau mỗi buổi tập, đau giảm trung bình ${relief.avg} mức`
              : relief.avg < 0
                ? `Sau khi tập, đau tăng trung bình ${-relief.avg} mức`
                : 'Mức đau trước và sau khi tập như nhau'}
          </T>
          <T v="caption" muted>
            {relief.avg < 0
              ? 'Hãy giảm số lần, tập chậm hơn và hỏi bác sĩ nếu vẫn đau tăng.'
              : `Tính trên ${relief.n} buổi gần nhất có ghi mức đau trước và sau.`}
          </T>
        </Card>
      ) : null}
      <Card>
        <T v="headline">Tuần này</T>
        <Row between>
          {week.map((d, i) => (
            <View key={i} style={{ alignItems: 'center', gap: 6 }}>
              <T v="caption" muted>
                {d.label}
              </T>
              <View
                accessibilityLabel={`${d.label}: ${d.done ? 'đã tập' : 'chưa tập'}`}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: d.done ? c.a : c.surface2,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: d.future ? 0.5 : 1,
                }}
              >
                <T v="caption" weight="bold" color={d.done ? c.onAccent : c.inkMuted}>
                  {d.done ? '✓' : '·'}
                </T>
              </View>
            </View>
          ))}
        </Row>
      </Card>
      <Button
        title="Gửi tiến độ cho bác sĩ"
        icon="send"
        variant="secondary"
        onPress={() => {
          track('share_report');
          Share.share({
            message: buildReport({
              conditionName: condition.name,
              stageName: `${stageIndex + 1}/${program.length} · ${stage.name}`,
              sessions,
              painLogs,
              skipped: skipped.map((id) => exerciseById(id)?.name ?? id),
            }),
          }).catch(() => {});
        }}
      />
      <T v="caption" muted>
        Dữ liệu chỉ lưu trên máy của bạn.
      </T>
    </Screen>
  );
}
