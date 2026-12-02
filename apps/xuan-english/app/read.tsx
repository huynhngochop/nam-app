import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Card, T } from '@nam/ui';
import { readSets } from '../src/practice';
import { PracticeScreen } from '../src/practice-ui';

/** 26 · Đọc: luyện theo dạng câu (TFNG, nối tiêu đề, chọn đáp án), giải thích vì sao đúng sau khi chấm. */
export default function Read() {
  const p = useLocalSearchParams<{ lesson?: string; exam?: string }>();
  return (
    <PracticeScreen
      skill="R"
      sets={readSets()}
      exam={p.exam === '1'}
      lesson={p.lesson}
      renderBody={(set) => (
        <Card variant="fill">
          <T v="body" style={{ lineHeight: 24 }}>
            {set.text}
          </T>
        </Card>
      )}
    />
  );
}
