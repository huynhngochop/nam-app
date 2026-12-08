import React, { useMemo } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppBar, Button, Card, Row, Screen, T, useTheme } from '@nam/ui';
import { useXuan } from '../../src/store';
import { grammarById, recommendGrammar } from '../../src/grammar';
import { overallOf } from '../../src/plan';
import { levelOf } from '../../src/plan4';
import { speak } from '../../src/voice';
import { FooterAd } from '../../src/ui-bits';

/** 21 · Bài ngữ pháp: vì sao học (lỗi thật), quy tắc 30 giây, cách dùng trong IELTS → luyện. */
export default function GrammarLesson() {
  const { c } = useTheme();
  const p = useLocalSearchParams<{ id?: string; lesson?: string }>();
  const errors = useXuan((s) => s.errors);
  const accent = useXuan((s) => s.settings.accent);
  const rec = useMemo(() => {
    const st = useXuan.getState();
    return recommendGrammar(st.errors, st.grammarDone, levelOf(st.skills?.bands ?? {}, overallOf(st.bands)));
  }, []);
  // mã bài không có (đường dẫn cũ, mở thử) → bài nên học
  const l = grammarById(p.id ?? '') ?? rec.lesson;
  const mine = useMemo(
    () => errors.filter((e) => e.code && l.codes.includes(e.code) && e.status !== 'closed').slice(0, 2),
    [errors, l],
  );

  return (
    <Screen
      scroll
      footer={
        <>
          <Button
            title={`Luyện ${l.quiz.length} câu`}
            icon="edit-3"
            onPress={() => router.push({ pathname: '/grammar/quiz', params: { id: l.id, lesson: p.lesson ?? '' } })}
          />
          <FooterAd />
        </>
      }
    >
      <AppBar title={l.title} onBack={() => router.back()} />
      {mine.length ? (
        <Card variant="danger">
          <T v="caption" weight="semibold" color={c.a2}>
            VÌ SAO BẠN HỌC BÀI NÀY
          </T>
          {mine.map((e) => (
            <View key={e.id} style={{ gap: 2 }}>
              <T v="body" style={{ textDecorationLine: 'line-through' }} muted>
                {e.wrong_text}
              </T>
              <T v="body" weight="semibold" color={c.positive}>
                {e.right_text}
              </T>
            </View>
          ))}
        </Card>
      ) : null}

      <Card>
        <T v="headline">Quy tắc trong 30 giây</T>
        {l.rules.map((r) => (
          <Row key={r.name} gap={10} style={{ alignItems: 'flex-start' }}>
            <T v="body" weight="semibold" color={c.a} style={{ width: 96 }}>
              {r.name}
            </T>
            <View style={{ flex: 1 }}>
              <T v="body">{r.rule}</T>
              <T v="caption" muted>
                {r.eg}
              </T>
            </View>
          </Row>
        ))}
      </Card>

      <Card>
        <T v="headline">Dùng trong IELTS thế nào</T>
        {l.uses.map((u) => (
          <Row key={u.text} gap={10} style={{ alignItems: 'flex-start' }}>
            <T v="body" weight="bold" color={c.a2} style={{ width: 28 }}>
              {u.where === 'S' ? 'Nói' : u.where}
            </T>
            <T v="body" style={{ flex: 1 }} onPress={() => speak(u.text, accent, 'exam')}>
              {u.text}
            </T>
          </Row>
        ))}
        <T v="caption" muted>
          Chạm câu để nghe. Giám khảo AI sẽ gài lại cấu trúc này ở buổi nói tới.
        </T>
      </Card>
    </Screen>
  );
}
