import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { Button, Card, Row, T } from '@nam/ui';
import { listenSets } from '../src/practice';
import { PracticeScreen } from '../src/practice-ui';
import { useXuan } from '../src/store';
import { speakScript, stopSpeaking } from '../src/voice';

/** 25 · Nghe: luyện theo dạng câu, nghe lại khi luyện tập (thi thử chỉ nghe 1 lần), xem lời thoại sau khi chấm. */
export default function Listen() {
  useKeepAwake();
  const p = useLocalSearchParams<{ lesson?: string; exam?: string }>();
  const exam = p.exam === '1';
  useEffect(() => () => stopSpeaking(), []);
  return (
    <PracticeScreen
      skill="L"
      sets={listenSets()}
      exam={exam}
      lesson={p.lesson}
      onLeave={stopSpeaking}
      renderBody={(set, checked) => <Player key={set.id} set={set} exam={exam} checked={checked} />}
    />
  );
}

function Player({
  set,
  exam,
  checked,
}: {
  set: ReturnType<typeof listenSets>[number];
  exam: boolean;
  checked: boolean;
}) {
  const accent = useXuan((s) => s.settings.accent);
  const [playing, setPlaying] = useState(false);
  const [plays, setPlays] = useState(0);
  const [script, setScript] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  const play = () => {
    if (playing) {
      stop.current?.();
      setPlaying(false);
      return;
    }
    setPlaying(true);
    setPlays((n) => n + 1);
    stop.current = speakScript(set.script, accent, () => setPlaying(false));
  };
  const locked = exam && plays >= 1 && !playing && !checked;

  return (
    <Card style={{ backgroundColor: '#121826', borderColor: '#121826' }}>
      <T v="caption" color="#c9d0e3">
        {set.intro}
      </T>
      <Row gap={10}>
        <Button
          title={playing ? 'Dừng' : plays ? 'Nghe lại' : 'Phát bài nghe'}
          icon={playing ? 'pause' : 'play'}
          disabled={locked}
          onPress={play}
        />
      </Row>
      <T v="caption" color="#9aa4bd">
        {exam
          ? plays
            ? 'Thi thử: chỉ nghe 1 lần.'
            : 'Thi thử: chỉ nghe 1 lần, đọc câu hỏi trước khi phát.'
          : `Đã nghe ${plays} lần`}
      </T>
      {checked ? (
        <Button title={script ? 'Ẩn lời thoại' : 'Xem lời thoại'} variant="text" onPress={() => setScript(!script)} />
      ) : null}
      {checked && script ? (
        <View style={{ gap: 6 }}>
          {set.script.map((l, k) => (
            <T key={k} v="caption" color={l.who === 'B' ? '#f5c97a' : '#e3e8f5'}>
              {l.who ? `${l.who}: ` : ''}
              {l.text}
            </T>
          ))}
        </View>
      ) : null}
    </Card>
  );
}
