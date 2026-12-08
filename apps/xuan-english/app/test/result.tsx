import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppBar, Button, Card, Grid, Row, Screen, SectionHeader, Skeleton, T, useTheme } from '@nam/ui';
import { assessSummary, saveSkillResult, serverEnabled } from '../../src/api';
import { overallIelts, SKILL_VI, SKILLS, weakestSkill, type Skill } from '../../src/assessment';
import { CRITERIA, ieltsRound, type Bands } from '../../src/plan';
import { useXuan } from '../../src/store';

/** Kết quả bài kiểm tra đầu vào: band từng kỹ năng, band tổng và nhận xét của AI. */
export default function TestResult() {
  const { c } = useTheme();
  const test = useXuan((s) => s.test);
  const auth = useXuan((s) => s.auth);
  const target = useXuan((s) => s.goal?.target);
  const patchTest = useXuan((s) => s.patchTest);
  const [loading, setLoading] = useState(false);

  const bands = useMemo(() => {
    const b: Partial<Record<Skill, number>> = {};
    for (const k of SKILLS) if (test?.[k]) b[k] = test[k]!.band;
    return b;
  }, [test]);
  const overall = overallIelts(bands);
  const have = SKILLS.filter((k) => bands[k] !== undefined);
  const missing = SKILLS.filter((k) => bands[k] === undefined);
  const weak = weakestSkill(bands);

  const notes = useMemo(() => {
    const n: string[] = [];
    if (test?.L) n.push(`Listening: ${test.L.correct}/${test.L.total} correct`);
    if (test?.R) n.push(`Reading: ${test.R.correct}/${test.R.total} correct`);
    if (test?.W) n.push(`Writing priorities: ${test.W.scores.priorities_vi.join('; ')}`);
    if (test?.S) n.push(`Speaking criteria: ${JSON.stringify(test.S.bands)}`);
    return n;
  }, [test]);

  // Nhận xét tổng của AI: gọi 1 lần cho mỗi bộ kết quả, làm lại một phần thì gọi lại
  const key = have.map((k) => `${k}${bands[k]}`).join('');
  const stale = test?.summary?.key !== key;
  useEffect(() => {
    if (!serverEnabled() || !auth || have.length < 2 || !stale) return;
    let alive = true;
    setLoading(true);
    assessSummary({ bands, overall, notes, target })
      .then((r) => alive && patchTest({ summary: { key, text: r.summary_vi, priorities: r.priorities_vi } }))
      .catch(() => undefined)
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const use = () => {
    const st = useXuan.getState();
    st.setSkills('test', bands);
    // Lộ trình luyện nói tính theo 4 tiêu chí nói. Chưa làm phần Nói thì tạm lấy trung bình các kỹ năng đã làm.
    if (!test?.S && have.length) {
      const avg = ieltsRound(have.reduce((a, k) => a + bands[k]!, 0) / have.length);
      st.recordBands('self', Object.fromEntries(CRITERIA.map((k) => [k, avg])) as Bands);
    }
    if (auth) saveSkillResult(auth.userId, 'test', bands, overall).catch(() => undefined);
    router.replace('/goals');
  };

  if (!test || !have.length)
    return (
      <Screen>
        <AppBar title="Kết quả" onBack={() => router.back()} />
        <T v="body" muted>
          Bạn chưa làm phần nào. Làm ít nhất phần Nghe hoặc Đọc để xem kết quả.
        </T>
        <Button title="Bắt đầu kiểm tra" onPress={() => router.replace('/test')} />
      </Screen>
    );

  const detail: Record<Skill, string | null> = {
    L: test.L ? `${test.L.correct}/${test.L.total} câu đúng` : null,
    R: test.R ? `${test.R.correct}/${test.R.total} câu đúng` : null,
    W: test.W
      ? `Ý ${test.W.scores.tr} · Mạch ${test.W.scores.cc} · Từ ${test.W.scores.lr} · Ngữ pháp ${test.W.scores.gra}`
      : null,
    S: test.S
      ? `Trôi chảy ${test.S.bands.FC} · Từ ${test.S.bands.LR} · Ngữ pháp ${test.S.bands.GRA} · Phát âm ${test.S.bands.P}`
      : null,
  };

  return (
    <Screen
      scroll
      footer={
        <Row gap={10}>
          {missing.length ? (
            <Button title="Làm tiếp" variant="secondary" onPress={() => router.replace('/test')} />
          ) : null}
          <Button title="Dùng kết quả · đặt mục tiêu" icon="arrow-right" onPress={use} />
        </Row>
      }
    >
      <AppBar title="Kết quả" onBack={() => router.replace('/test')} />
      <Row gap={16}>
        <View
          style={{
            width: 88,
            height: 88,
            borderRadius: 44,
            borderWidth: 6,
            borderColor: c.a,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <T v="display" accent>
            {(overall ?? ieltsRound(have.reduce((a, k) => a + bands[k]!, 0) / have.length)).toFixed(1)}
          </T>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <T v="headline">{overall !== null ? 'Band IELTS ước tính' : 'Band tạm tính'}</T>
          <T v="caption" muted>
            {missing.length
              ? `Chưa làm: ${missing.map((k) => SKILL_VI[k]).join(', ')}. Làm đủ 4 phần để có band tổng.`
              : 'Trung bình 4 kỹ năng, làm tròn như IELTS. Đây là ước tính để xếp lộ trình, không phải điểm chính thức.'}
          </T>
        </View>
      </Row>

      <Grid min={2} gap={10}>
        {SKILLS.map((k) => (
          <Card key={k} variant={k === weak && have.length > 1 ? 'outlineAccent' : 'default'}>
            <Row between>
              <T v="headline">{SKILL_VI[k]}</T>
              <T v="title" accent={bands[k] !== undefined} muted={bands[k] === undefined}>
                {bands[k] !== undefined ? bands[k]!.toFixed(1) : '–'}
              </T>
            </Row>
            <T v="caption" muted>
              {detail[k] ?? 'Chưa làm'}
            </T>
          </Card>
        ))}
      </Grid>

      <SectionHeader title="Nhận xét của AI" />
      {loading ? (
        <Card>
          <Skeleton w="90%" />
          <Skeleton w="70%" />
          <Skeleton w="80%" />
        </Card>
      ) : test.summary && !stale ? (
        <Card>
          <T v="body">{test.summary.text}</T>
          {test.summary.priorities.map((p, i) => (
            <T key={i} v="body">
              {i + 1}. {p}
            </T>
          ))}
        </Card>
      ) : (
        <Card variant="fill">
          <T v="body">
            {weak && have.length > 1
              ? `Kỹ năng cần ưu tiên: ${SKILL_VI[weak]} (${bands[weak]!.toFixed(1)}).`
              : 'Làm thêm phần nữa để so sánh các kỹ năng.'}
          </T>
          {!serverEnabled() || !auth ? (
            <T v="caption" muted>
              Kết nối máy chủ và đăng nhập để AI viết nhận xét chi tiết.
            </T>
          ) : null}
        </Card>
      )}

      {test.W ? (
        <>
          <SectionHeader title={`Bài viết · ${test.W.words} từ`} />
          <Card>
            {test.W.scores.strengths_vi.map((s, i) => (
              <T key={`s${i}`} v="body">
                ✓ {s}
              </T>
            ))}
            {test.W.scores.priorities_vi.map((s, i) => (
              <T key={`p${i}`} v="body">
                → {s}
              </T>
            ))}
          </Card>
          {test.W.scores.fixes.map((f, i) => (
            <Card key={i} variant="fill">
              <T v="body" muted style={{ textDecorationLine: 'line-through' }}>
                {f.wrong}
              </T>
              <T v="body" weight="semibold">
                {f.right}
              </T>
              {f.vi ? (
                <T v="caption" muted>
                  {f.vi}
                </T>
              ) : null}
            </Card>
          ))}
        </>
      ) : null}
    </Screen>
  );
}
