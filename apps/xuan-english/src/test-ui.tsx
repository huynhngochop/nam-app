/** Thành phần dùng chung cho bài kiểm tra đầu vào: hiện một câu hỏi và nhận câu trả lời. */
import React, { memo } from 'react';
import { Pressable, View } from 'react-native';
import { Chip, Chips, Radio, Row, T, TextField, useTheme } from '@nam/ui';
import { TFNG_VI, type Question } from './assessment';

type Props = {
  q: Question;
  n: number;
  value: string | number | undefined;
  onChange: (id: string, v: string | number) => void;
};

export const QuestionView = memo(function QuestionView({ q, n, value, onChange }: Props) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <T v="body" weight="semibold">
        {n}. {q.prompt}
      </T>
      {q.kind === 'gap' ? (
        <TextField
          value={typeof value === 'string' ? value : ''}
          onChangeText={(t) => onChange(q.id, t)}
          placeholder="Câu trả lời"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="done"
          accessibilityLabel={`Câu ${n}`}
        />
      ) : q.kind === 'tfng' ? (
        <Chips>
          {(['T', 'F', 'NG'] as const).map((k) => (
            <Chip key={k} label={TFNG_VI[k]} selected={value === k} onPress={() => onChange(q.id, k)} />
          ))}
        </Chips>
      ) : (
        <View style={{ gap: 6 }}>
          {q.options.map((o, i) => (
            <Pressable
              key={i}
              accessibilityRole="radio"
              accessibilityState={{ selected: value === i }}
              onPress={() => onChange(q.id, i)}
              style={({ pressed }) => ({
                borderRadius: 12,
                borderWidth: 1,
                borderColor: value === i ? c.a : c.line,
                backgroundColor: value === i ? c.at : c.surface,
                paddingVertical: 10,
                paddingHorizontal: 12,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Row gap={10}>
                <Radio on={value === i} />
                <T v="body" style={{ flex: 1 }}>
                  {String.fromCharCode(65 + i)}. {o}
                </T>
              </Row>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
});

/** Đếm câu đã trả lời trong một nhóm câu hỏi. */
export function answeredCount(qs: Question[], answers: Record<string, string | number | undefined>) {
  return qs.filter((q) => {
    const v = answers[q.id];
    return v !== undefined && v !== '';
  }).length;
}
