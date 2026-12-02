import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Badge, Button, Card, EmptyState, IconButton, ProgressBar, Row, Screen, T, useTheme } from '@nam/ui';
import { useXuan } from '../../src/store';
import { overallOf } from '../../src/plan';
import { levelOf } from '../../src/plan4';
import { buildQueue, nextLabel, wordById, type Grade } from '../../src/vocab';
import { speak, stopSpeaking } from '../../src/voice';

const NEW_PER_DAY = 8;

/** 20 · Thẻ từ: mặt trước là từ, chạm để lật; tự chấm Quên / Nhớ mang máng / Nhớ chắc → lịch ôn kế tiếp. */
export default function Review() {
  const { c } = useTheme();
  const p = useLocalSearchParams<{ deck?: string; lesson?: string }>();
  const accent = useXuan((s) => s.settings.accent);
  const reviewCard = useXuan((s) => s.reviewCard);
  // hàng thẻ cố định lúc mở màn; thẻ "Quên" được đưa xuống cuối hàng
  const [queue, setQueue] = useState<string[]>(() => {
    const st = useXuan.getState();
    const level = levelOf(st.skills?.bands ?? {}, overallOf(st.bands));
    return buildQueue(st.cards, { band: level, newCount: NEW_PER_DAY, deck: p.deck || undefined });
  });
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const total = queue.length;
  const w = wordById(queue[i] ?? '');
  const prev = useXuan((s) => (w ? s.cards[w.id] : undefined));

  useEffect(() => () => stopSpeaking(), []);

  if (!total || !w)
    return (
      <Screen>
        <EmptyState
          icon="check-circle"
          title={total ? 'Xong buổi ôn' : 'Không có thẻ đến hạn'}
          body={total ? `Bạn đã ôn ${total} thẻ.` : 'Quay lại sau, hoặc chọn một bộ từ để học thêm.'}
          action="Xong"
          onAction={() => {
            if (total && p.lesson) useXuan.getState().markDone(p.lesson);
            router.back();
          }}
        />
      </Screen>
    );

  const grade = (g: Grade) => {
    reviewCard(w.id, g);
    if (g === 'again') setQueue((q) => [...q, w.id]);
    setFlipped(false);
    setI((n) => n + 1);
  };

  return (
    <Screen
      footer={
        flipped ? (
          <Row gap={8}>
            <GradeBtn label="Quên" sub={nextLabel(prev, 'again')} onPress={() => grade('again')} tone="neg" />
            <GradeBtn label="Mang máng" sub={nextLabel(prev, 'hard')} onPress={() => grade('hard')} tone="mid" />
            <GradeBtn label="Nhớ chắc" sub={nextLabel(prev, 'good')} onPress={() => grade('good')} tone="pos" />
          </Row>
        ) : (
          <Button title="Lật thẻ" icon="refresh-cw" onPress={() => setFlipped(true)} />
        )
      }
    >
      <Row gap={12} style={{ marginTop: 8 }}>
        <IconButton icon="x" label="Đóng" onPress={() => router.back()} />
        <View style={{ flex: 1 }}>
          <ProgressBar value={Math.min(1, i / total)} color={c.positive} />
        </View>
        <T v="caption" weight="semibold" muted>
          {Math.min(i + 1, total)}/{total}
        </T>
      </Row>

      <Card style={{ flex: 1, gap: 12 }}>
        <Row between>
          <Badge label={prev ? `ôn lần ${prev.seen + 1}` : 'từ mới'} tone={prev ? 'neutral' : 'positive'} />
          <T v="caption" muted>
            {w.pos}
          </T>
        </Row>
        <Row gap={10}>
          <T v="display" style={{ flexShrink: 1 }}>
            {w.word}
          </T>
          <IconButton icon="volume-2" label="Nghe phát âm" onPress={() => speak(w.word, accent, 'slow')} />
        </Row>
        <T v="body" muted>
          {w.ipa}
        </T>
        {flipped ? (
          <>
            <T v="title">{w.vi}</T>
            {w.colls.length ? (
              <View style={{ gap: 6 }}>
                <T v="caption" weight="semibold" muted>
                  HAY ĐI VỚI
                </T>
                <Row gap={6} style={{ flexWrap: 'wrap' }}>
                  {w.colls.map((x) => (
                    <View
                      key={x}
                      style={{ backgroundColor: c.surface2, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 }}
                    >
                      <T v="caption">{x}</T>
                    </View>
                  ))}
                </Row>
              </View>
            ) : null}
            <Card variant="fill" onPress={() => speak(w.example, accent, 'exam')}>
              <T v="body">{w.example}</T>
              <T v="caption" muted>
                Chạm để nghe câu mẫu
              </T>
            </Card>
            {w.note ? (
              <T v="caption" color={c.a2}>
                Lưu ý: {w.note}
              </T>
            ) : null}
          </>
        ) : (
          <T v="caption" muted>
            Nhớ nghĩa và một cụm hay đi kèm, rồi lật thẻ.
          </T>
        )}
      </Card>
    </Screen>
  );
}

function GradeBtn({
  label,
  sub,
  onPress,
  tone,
}: {
  label: string;
  sub: string;
  onPress: () => void;
  tone: 'neg' | 'mid' | 'pos';
}) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Button
        title={label}
        size="md"
        variant={tone === 'pos' ? 'primary' : tone === 'neg' ? 'danger' : 'secondary'}
        style={tone === 'neg' ? { borderWidth: 1, borderColor: c.negative } : undefined}
        onPress={onPress}
      />
      <T v="caption" muted center style={{ fontSize: 11 }}>
        {sub}
      </T>
    </View>
  );
}
