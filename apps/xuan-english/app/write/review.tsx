import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppBar, Button, Card, EmptyState, Row, Screen, Segmented, T, useTheme, useToast } from '@nam/ui';
import { useXuan } from '../../src/store';
import { taskById } from '../../src/writing';
import { FooterAd } from '../../src/ui-bits';

/** 24 · Chấm bài viết: band 4 tiêu chí, 3 việc để lên nửa band, lỗi đã sửa, bản viết lại ở band mục tiêu. */
export default function WritingReview() {
  const { c } = useTheme();
  const toast = useToast();
  const p = useLocalSearchParams<{ id?: string }>();
  const w = useXuan((s) => s.writings.find((x) => x.id === p.id) ?? s.writings[0]);
  const target = useXuan((s) => s.goal?.target ?? 7);
  const savePhrase = useXuan((s) => s.savePhrase);
  const [view, setView] = useState<'notes' | 'rewrite'>('notes');

  if (!w)
    return (
      <Screen>
        <EmptyState
          icon="edit-3"
          title="Chưa có bài viết nào"
          action="Viết bài đầu tiên"
          onAction={() => router.replace('/write')}
        />
      </Screen>
    );
  const s = w.scores;
  const task = taskById(w.taskId);
  const first = w.task === 1 ? 'Hoàn thành yêu cầu (TA)' : 'Đáp ứng đề (TR)';
  const rows: [string, number][] = [
    [first, s.tr],
    ['Mạch lạc, liên kết (CC)', s.cc],
    ['Từ vựng (LR)', s.lr],
    ['Ngữ pháp (GRA)', s.gra],
  ];
  const low = Math.min(s.tr, s.cc, s.lr, s.gra);

  return (
    <Screen
      scroll
      footer={
        <>
          <Row gap={10}>
            <Button
              title="Viết lại"
              variant="secondary"
              onPress={() => router.replace({ pathname: '/write', params: { id: w.taskId } })}
            />
            <Button title="Xong" onPress={() => router.back()} />
          </Row>
          <FooterAd />
        </>
      }
    >
      <AppBar title={`Kết quả Task ${w.task}`} onBack={() => router.back()} />
      <Card>
        <Row gap={16}>
          <View
            style={{
              width: 76,
              height: 76,
              borderRadius: 38,
              borderWidth: 6,
              borderColor: s.overall >= target ? c.positive : c.a2,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <T v="title">{s.overall.toFixed(1)}</T>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            {rows.map(([k, v]) => (
              <Row key={k} between>
                <T v="caption" color={v === low ? c.a2 : undefined} weight={v === low ? 'semibold' : undefined}>
                  {k}
                </T>
                <T v="caption" weight="bold" color={v === low ? c.a2 : undefined}>
                  {v.toFixed(1)}
                </T>
              </Row>
            ))}
          </View>
        </Row>
        {task ? (
          <T v="caption" muted numberOfLines={2}>
            {task.title} · {w.text.trim().split(/\s+/).length} từ
          </T>
        ) : null}
      </Card>

      {s.rewrite ? (
        <Segmented
          options={[
            { key: 'notes', label: 'Nhận xét' },
            { key: 'rewrite', label: `Bản band ${target.toFixed(1)}` },
          ]}
          value={view}
          onChange={setView}
        />
      ) : null}

      {view === 'rewrite' && s.rewrite ? (
        <Card variant="tint">
          <T v="caption" muted>
            Giữ nguyên ý của bạn, chỉ nâng câu chữ.
          </T>
          <T v="body" style={{ lineHeight: 24 }}>
            {s.rewrite}
          </T>
        </Card>
      ) : (
        <>
          <T v="caption" weight="semibold" muted>
            {s.priorities_vi.length} VIỆC ĐỂ LÊN NỬA BAND
          </T>
          {s.priorities_vi.map((x, k) => (
            <Card key={x}>
              <T v="body">
                {k + 1} · {x}
              </T>
            </Card>
          ))}
          {s.fixes.length ? (
            <Card>
              <T v="headline">Câu cần sửa</T>
              {s.fixes.map((f) => (
                <View key={f.wrong} style={{ gap: 2 }}>
                  <T v="body" muted style={{ textDecorationLine: 'line-through' }}>
                    {f.wrong}
                  </T>
                  <T
                    v="body"
                    weight="semibold"
                    color={c.positive}
                    onLongPress={() => {
                      savePhrase(f.right, f.vi);
                      toast('Đã lưu vào Từ của tôi');
                    }}
                  >
                    {f.right}
                  </T>
                  <T v="caption" muted>
                    {f.vi}
                  </T>
                </View>
              ))}
              <T v="caption" muted>
                Chạm giữ câu đúng để lưu vào Từ của tôi.
              </T>
            </Card>
          ) : null}
          {s.strengths_vi.length ? (
            <Card variant="fill">
              <T v="caption" weight="semibold" color={c.positive}>
                ĐIỂM TỐT
              </T>
              {s.strengths_vi.map((x) => (
                <T key={x} v="body">
                  • {x}
                </T>
              ))}
            </Card>
          ) : null}
        </>
      )}
    </Screen>
  );
}
