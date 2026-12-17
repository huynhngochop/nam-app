import React from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppBar, Badge, Button, EmptyState, Row, Screen, T, radius, useTheme } from '@nam/ui';
import { exerciseById, REGION_LABEL } from '../../src/data/exercises';
import { NOTES } from '../../src/data/tips';
import { PoseFigure } from '../../src/figures';
import { FolkSeal, Note, ReviewerLine, SourceLine } from '../../src/components';
import { goBack } from '../../src/nav';
import { openYouTube } from '../../src/links';
import { BottomAd } from '../../src/adSlots';

/** Chi tiết một bài tập: hình, các bước, lỗi hay gặp, khi nào dừng, nguồn và lưu ý. */
export default function ExerciseScreen() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const ex = exerciseById(String(id));
  if (!ex)
    return (
      <Screen>
        <AppBar onBack={goBack} />
        <EmptyState
          icon="search"
          title="Không tìm thấy bài tập"
          action="Mở thư viện"
          onAction={() => router.replace('/(tabs)/library')}
        />
      </Screen>
    );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen scroll>
        <AppBar onBack={goBack} />
        <View
          style={{
            alignItems: 'center',
            borderRadius: radius.lg,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.line,
            paddingVertical: 12,
          }}
        >
          <PoseFigure pose={ex.pose} size={260} animate />
        </View>
        {ex.folk ? <FolkSeal /> : null}
        <T v="display" accessibilityRole="header">
          {ex.name}
        </T>
        <Row gap={6} wrap>
          <Badge label={REGION_LABEL[ex.region]} />
          <Badge label={`Mức ${ex.level}`} />
          <Badge label={`${ex.minutes} phút`} />
          {ex.equipment ? <Badge label={ex.equipment} /> : null}
        </Row>
        <T v="headline">{ex.dose}</T>
        {ex.steps.map((s, i) => (
          <T key={i} v="body">
            {i + 1}. {s}
          </T>
        ))}
        {ex.tips.map((t) => (
          <T key={t} v="caption" muted>
            • {t}
          </T>
        ))}
        <T v="body" color="#b54708" weight="semibold">
          {ex.stopIf}
        </T>
        {ex.folk ? <Note text={NOTES.folkExercise} strong /> : null}
        <SourceLine ids={ex.sources} exerciseId={ex.id} />
        <Button
          title="Tìm video bài này trên YouTube"
          icon="youtube"
          variant="text"
          onPress={() => openYouTube(ex.name)}
        />
        <T v="caption" muted>
          Video do người khác đăng trên YouTube, Khỏe Lại chưa kiểm duyệt. Làm theo các bước trong app nếu khác nhau.
        </T>
        <ReviewerLine />
        <Note text={NOTES.exercise} />
      </Screen>
      <BottomAd />
    </View>
  );
}
