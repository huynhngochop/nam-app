import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppBar, Card, EmptyState, Row, T } from '@nam/ui';
import { itemsOf } from '../src/items';
import { speakQueue, stopAudio } from '../src/audio';
import { useBun } from '../src/store';
import { Btn, JpText, Meaning, StudyScreen, useT } from '../src/ui';

/**
 * Đọc to mỗi ngày (3 phút): phát liền các câu đã học gần đây ở chế độ đọc nhại: nghe xong câu,
 * im lặng bằng 1,2 lần câu để người học đọc lại. Không chấm điểm, chỉ giữ thói quen mở miệng.
 */
export default function Aloud() {
  const { L, A } = useT();
  const cards = useBun((s) => s.cards);
  const [playing, setPlaying] = useState(false);
  const [noAudio, setNoAudio] = useState(false);
  const items = useMemo(() => {
    const recent = Object.entries(cards)
      .filter(([id, k]) => k.reps > 0 && !id.includes(':'))
      .sort((a, b) => b[1].due - a[1].due)
      .slice(0, 8)
      .map(([id]) => id);
    return itemsOf(recent);
  }, [cards]);
  useEffect(() => () => stopAudio(), []);

  const toggle = () => {
    if (playing) {
      stopAudio();
      setPlaying(false);
      return;
    }
    const ok = speakQueue(items, { gap: 1.2 });
    setNoAudio(!ok);
    setPlaying(ok);
  };

  return (
    <StudyScreen
      actions={
        items.length ? (
          <Btn title={playing ? A('stop') : A('start')} icon={playing ? 'square' : 'play'} full onPress={toggle} />
        ) : undefined
      }
    >
      <AppBar title={L('readAloud')} onBack={() => router.back()} />
      {!items.length ? (
        <EmptyState icon="mic" title={L('nothingDue')} />
      ) : (
        <>
          <T v="body" muted>
            {L('readAloudSub')}
          </T>
          {noAudio ? (
            <Card variant="tint">
              <T v="caption">{L('noAudio')}</T>
            </Card>
          ) : null}
          {items.map((it) => (
            <Card key={it.id}>
              <Row gap={10}>
                <View style={{ flex: 1, gap: 4 }}>
                  <JpText ruby={it.ruby} size={20} />
                  <Meaning pair={it} v="caption" />
                </View>
              </Row>
            </Card>
          ))}
        </>
      )}
    </StudyScreen>
  );
}
