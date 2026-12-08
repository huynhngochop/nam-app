import React from 'react';
import { router } from 'expo-router';
import { AppBar, Button, Card, Icon, Row, Screen, T, useTheme } from '@nam/ui';
import { serverEnabled } from '../../src/api';
import { SKILL_VI, type Skill } from '../../src/assessment';
import { useXuan } from '../../src/store';

type Section = {
  key: Skill;
  icon: 'headphones' | 'book-open' | 'edit-3' | 'mic';
  minutes: number;
  desc: string;
  ai: boolean;
};
const SECTIONS: Section[] = [
  {
    key: 'L',
    icon: 'headphones',
    minutes: 8,
    desc: '3 đoạn nghe từ dễ tới khó, 12 câu. Mỗi đoạn nghe tối đa 2 lần.',
    ai: false,
  },
  { key: 'R', icon: 'book-open', minutes: 10, desc: '3 bài đọc từ dễ tới khó, 12 câu.', ai: false },
  {
    key: 'W',
    icon: 'edit-3',
    minutes: 20,
    desc: 'Viết 1 bài luận ngắn (150–250 từ). AI chấm theo 4 tiêu chí.',
    ai: true,
  },
  {
    key: 'S',
    icon: 'mic',
    minutes: 5,
    desc: 'Nói với giám khảo Emma như phòng thi. AI chấm theo 4 tiêu chí.',
    ai: true,
  },
];
const ROUTE: Record<Skill, string> = { L: '/test/listening', R: '/test/reading', W: '/test/writing', S: '/session' };

/** Bài kiểm tra đầu vào 4 kỹ năng: chọn phần để làm, phần nào xong hiện band. */
export default function TestHub() {
  const { c } = useTheme();
  const test = useXuan((s) => s.test);
  const authed = useXuan((s) => !!s.auth);
  const startTest = useXuan((s) => s.startTest);
  const ai = serverEnabled() && authed;

  const done = (k: Skill) => (test?.[k] ? test[k]!.band : undefined);
  const doneCount = SECTIONS.filter((s) => done(s.key) !== undefined).length;
  const next = SECTIONS.find((s) => done(s.key) === undefined && (ai || !s.ai));
  const canSee = done('L') !== undefined || done('R') !== undefined || doneCount > 0;

  const open = (s: Section) => {
    if (!test) startTest();
    if (s.key === 'S') router.push({ pathname: '/session', params: { kind: 'placement', mode: 'exam' } });
    else router.push(ROUTE[s.key] as never);
  };

  return (
    <Screen
      scroll
      footer={
        <Row gap={10}>
          {canSee ? (
            <Button
              title="Xem kết quả"
              variant={next ? 'secondary' : 'primary'}
              onPress={() => router.push('/test/result')}
            />
          ) : null}
          {next ? (
            <Button title={`Làm phần ${SKILL_VI[next.key]}`} icon="arrow-right" onPress={() => open(next)} />
          ) : null}
        </Row>
      }
    >
      <AppBar onBack={() => (router.canGoBack() ? router.back() : router.replace('/placement'))} />
      <T v="display">Kiểm tra trình độ</T>
      <T v="body" muted>
        Khoảng 40 phút cho đủ 4 kỹ năng. Làm phần nào trước cũng được, thoát ra vẫn giữ kết quả. Xong hết, AI sẽ ước
        tính band IELTS của bạn.
      </T>

      {SECTIONS.map((s) => {
        const b = done(s.key);
        const locked = s.ai && !ai;
        return (
          <Card key={s.key} onPress={locked ? undefined : () => open(s)} accessibilityLabel={`Phần ${SKILL_VI[s.key]}`}>
            <Row gap={12}>
              <Icon
                name={b !== undefined ? 'check-circle' : s.icon}
                size={24}
                color={b !== undefined ? c.positive : c.a}
              />
              <T v="headline" style={{ flex: 1 }}>
                {SKILL_VI[s.key]}
              </T>
              {b !== undefined ? (
                <T v="headline" accent>
                  {b.toFixed(1)}
                </T>
              ) : (
                <T v="caption" muted>
                  ~{s.minutes} phút
                </T>
              )}
            </Row>
            <T v="caption" muted>
              {locked ? 'Cần kết nối máy chủ và đăng nhập để AI chấm. Bạn vẫn làm được phần Nghe và Đọc.' : s.desc}
            </T>
            {b !== undefined ? (
              <T v="caption" accent>
                Đã xong · bấm để làm lại
              </T>
            ) : null}
          </Card>
        );
      })}
    </Screen>
  );
}
