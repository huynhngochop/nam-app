import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import {
  AppBar,
  Button,
  Card,
  Chip,
  Chips,
  Icon,
  Row,
  Screen,
  Segmented,
  StepBar,
  Stepper,
  T,
  useTheme,
} from '@nam/ui';
import { saveSkillResult } from '../src/api';
import { overallIelts, SKILL_VI, SKILLS, type Skill } from '../src/assessment';
import { CRITERIA, CRITERION_VI, overallOf, type Bands, type Criterion } from '../src/plan';
import { useXuan } from '../src/store';

/** Mô tả dễ hiểu cho từng mức nói, để người học tự đánh giá nhanh. */
const SELF: Record<Criterion, { band: number; text: string }[]> = {
  FC: [
    { band: 4.5, text: 'Ngập ngừng nhiều, câu rất ngắn' },
    { band: 5.5, text: 'Nói được nhưng hay dừng tìm từ' },
    { band: 6.5, text: 'Nói dài được, đôi lúc lặp ý' },
    { band: 7.5, text: 'Nói trôi, nối ý tự nhiên' },
    { band: 8.5, text: 'Nói dài tự nhiên như tiếng mẹ đẻ' },
  ],
  LR: [
    { band: 4.5, text: 'Chỉ dùng từ cơ bản' },
    { band: 5.5, text: 'Đủ từ cho chủ đề quen, hay lặp' },
    { band: 6.5, text: 'Dùng được vài cụm từ hay' },
    { band: 7.5, text: 'Linh hoạt, dùng collocation tự nhiên' },
    { band: 8.5, text: 'Từ chính xác, đa dạng, hiếm khi lặp' },
  ],
  GRA: [
    { band: 4.5, text: 'Hay sai thì, câu đơn' },
    { band: 5.5, text: 'Có câu phức nhưng sai khá nhiều' },
    { band: 6.5, text: 'Câu phức khá ổn, còn lỗi nhỏ' },
    { band: 7.5, text: 'Phần lớn câu đúng' },
    { band: 8.5, text: 'Gần như không sai, câu đa dạng' },
  ],
  P: [
    { band: 4.5, text: 'Người nghe khó hiểu' },
    { band: 5.5, text: 'Hiểu được, hay mất âm cuối' },
    { band: 6.5, text: 'Rõ ràng, còn giọng Việt' },
    { band: 7.5, text: 'Rõ, có trọng âm và ngữ điệu' },
    { band: 8.5, text: 'Dễ nghe như người bản xứ' },
  ],
};

type Mode = 'test' | 'real' | 'self';
const ICON: Record<Skill, 'headphones' | 'book-open' | 'edit-3' | 'mic'> = {
  L: 'headphones',
  R: 'book-open',
  W: 'edit-3',
  S: 'mic',
};

/** 0b · Đầu vào: làm bài kiểm tra 4 kỹ năng · nhập điểm IELTS thật · tự đánh giá nhanh. */
export default function Placement() {
  const { c } = useTheme();
  const recordBands = useXuan((s) => s.recordBands);
  const setSkills = useXuan((s) => s.setSkills);
  const startTest = useXuan((s) => s.startTest);
  const test = useXuan((s) => s.test);
  const auth = useXuan((s) => s.auth);
  const prevSkills = useXuan((s) => s.skills);
  const [mode, setMode] = useState<Mode>('test');
  const [b, setB] = useState<Bands>({ FC: 5.5, LR: 5.5, GRA: 5.5, P: 5.5 });
  const [real, setReal] = useState<Record<Skill, number>>(() => ({
    L: prevSkills?.bands.L ?? 6,
    R: prevSkills?.bands.R ?? 6,
    W: prevSkills?.bands.W ?? 6,
    S: prevSkills?.bands.S ?? 6,
  }));
  const realOverall = overallIelts(real)!;

  const saveReal = () => {
    setSkills('real_exam', real);
    // Lộ trình luyện nói tính theo 4 tiêu chí nói; phiếu điểm IELTS chỉ có band Nói tổng nên dùng chung cho cả 4.
    recordBands('real_exam', { FC: real.S, LR: real.S, GRA: real.S, P: real.S });
    if (auth) saveSkillResult(auth.userId, 'real_exam', real, realOverall).catch(() => undefined);
    router.replace('/goals');
  };
  const saveSelf = () => {
    recordBands('self', b);
    router.replace('/goals');
  };
  const begin = () => {
    if (!test) startTest();
    router.push('/test');
  };

  const footer =
    mode === 'test' ? (
      <Button title={test ? 'Làm tiếp bài kiểm tra' : 'Bắt đầu kiểm tra'} icon="arrow-right" onPress={begin} />
    ) : mode === 'real' ? (
      <Button title={`Lưu: band ${realOverall.toFixed(1)} · tiếp tục`} onPress={saveReal} />
    ) : (
      <Button title={`Lưu: band nói ${overallOf(b).toFixed(1)} · tiếp tục`} onPress={saveSelf} />
    );

  return (
    <Screen scroll={mode === 'self'} footer={footer}>
      <AppBar onBack={() => router.replace('/welcome')} />
      <StepBar count={3} index={1} />
      <T v="title">Trình độ hiện tại</T>
      <Segmented
        options={[
          { key: 'test', label: 'Kiểm tra' },
          { key: 'real', label: 'Có điểm thi' },
          { key: 'self', label: 'Tự đánh giá' },
        ]}
        value={mode}
        onChange={setMode}
      />

      {mode === 'test' ? (
        <>
          <T v="body" muted>
            Làm bài ngắn đủ 4 kỹ năng, khoảng 40 phút. Nghe và Đọc chấm ngay trong máy, Viết và Nói do AI chấm.
          </T>
          <Card variant="fill">
            {SKILLS.map((k) => (
              <Row key={k} gap={12}>
                <Icon name={ICON[k]} size={20} color={c.a} />
                <T v="body" style={{ flex: 1 }}>
                  {SKILL_VI[k]}
                </T>
                <T v="caption" muted>
                  {test?.[k] ? `Đã xong · ${test[k]!.band.toFixed(1)}` : k === 'W' ? '~20 phút' : '~8 phút'}
                </T>
              </Row>
            ))}
          </Card>
          <T v="caption" muted>
            Kết quả là band IELTS ước tính để xếp lộ trình, không phải điểm chính thức.
          </T>
        </>
      ) : mode === 'real' ? (
        <>
          <T v="body" muted>
            Nhập band từng kỹ năng trên phiếu điểm IELTS của bạn.
          </T>
          <Card>
            {SKILLS.map((k, i) => (
              <View
                key={k}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  paddingVertical: 6,
                  borderTopWidth: i ? 1 : 0,
                  borderColor: c.line,
                }}
              >
                <Icon name={ICON[k]} size={20} color={c.a} />
                <T v="headline" style={{ flex: 1 }}>
                  {SKILL_VI[k]}
                </T>
                <Stepper
                  value={real[k]}
                  min={1}
                  max={9}
                  step={0.5}
                  format={(n) => n.toFixed(1)}
                  onChange={(n) => setReal({ ...real, [k]: n })}
                />
              </View>
            ))}
          </Card>
          <Row between>
            <T v="headline">Band tổng (Overall)</T>
            <T v="title" accent>
              {realOverall.toFixed(1)}
            </T>
          </Row>
        </>
      ) : (
        <>
          <T v="body" muted>
            Chọn mô tả gần với bạn nhất khi nói tiếng Anh.
          </T>
          {CRITERIA.map((k) => (
            <View key={k} style={{ gap: 8 }}>
              <Row between>
                <T v="headline">{CRITERION_VI[k]}</T>
                <T v="headline" accent>
                  {b[k].toFixed(1)}
                </T>
              </Row>
              <Chips>
                {SELF[k].map((o) => (
                  <Chip
                    key={o.band}
                    label={o.text}
                    selected={b[k] === o.band}
                    onPress={() => setB({ ...b, [k]: o.band })}
                  />
                ))}
              </Chips>
            </View>
          ))}
        </>
      )}
    </Screen>
  );
}
