import React, { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { AppBar, Banner, Button, Card, Chip, Chips, Row, Screen, T, TextField } from '@nam/ui';
import { ApiError, assessWriting, serverEnabled } from '../../src/api';
import { WRITING_MIN_WORDS, WRITING_MINUTES, WRITING_PROMPTS, wordCount } from '../../src/assessment';
import { useXuan } from '../../src/store';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Phần Viết: bài luận ngắn kiểu Task 2, AI chấm theo 4 tiêu chí của IELTS Writing. */
export default function WritingTest() {
  const patchTest = useXuan((s) => s.patchTest);
  const authed = useXuan((s) => !!s.auth);
  const [pid, setPid] = useState(WRITING_PROMPTS[0].id);
  const [text, setText] = useState('');
  const [secs, setSecs] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const prompt = WRITING_PROMPTS.find((p) => p.id === pid)!;
  const words = wordCount(text);
  const ai = serverEnabled() && authed;

  // đồng hồ chỉ chạy khi đã bắt đầu viết
  const started = text.length > 0;
  useEffect(() => {
    if (!started) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [started]);

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await assessWriting(prompt.text, text);
      patchTest({ W: { band: r.overall, prompt: prompt.text, words, scores: r } });
      router.replace('/test');
    } catch (e) {
      setErr(e instanceof ApiError ? e.messageVi : 'Chưa chấm được, thử lại nhé.');
    } finally {
      setBusy(false);
    }
  };

  const over = secs > WRITING_MINUTES * 60;
  return (
    <Screen
      scroll
      footer={
        <Button
          title={words < WRITING_MIN_WORDS ? `Cần ít nhất ${WRITING_MIN_WORDS} từ` : 'Nộp bài cho AI chấm'}
          icon="send"
          loading={busy}
          disabled={!ai || busy || words < WRITING_MIN_WORDS}
          onPress={submit}
        />
      }
    >
      <AppBar title="Viết" onBack={() => router.back()} />
      {!ai ? <Banner text="Phần Viết cần kết nối máy chủ và đăng nhập để AI chấm." /> : null}
      <T v="caption" muted>
        Chọn 1 đề
      </T>
      <Chips scroll>
        {WRITING_PROMPTS.map((p) => (
          <Chip key={p.id} label={p.title} selected={p.id === pid} onPress={() => setPid(p.id)} />
        ))}
      </Chips>
      <Card variant="fill">
        <T v="body" weight="semibold">
          {prompt.text}
        </T>
        <T v="caption" muted>
          Viết 150–250 từ trong khoảng {WRITING_MINUTES} phút. Nêu rõ quan điểm, có ví dụ, chia đoạn.
        </T>
      </Card>
      <TextField
        multiline
        value={text}
        onChangeText={setText}
        placeholder="Viết bài của bạn bằng tiếng Anh…"
        autoCapitalize="sentences"
        style={{ minHeight: 240, textAlignVertical: 'top' }}
        accessibilityLabel="Bài viết"
      />
      <Row between>
        <T v="caption" muted={words >= 150} accent={words < 150}>
          {words} từ{words < 150 ? ' · nên viết từ 150 từ' : ''}
        </T>
        <T v="caption" muted={!over} accent={over}>
          {mmss(secs)} / {WRITING_MINUTES}:00
        </T>
      </Row>
      {err ? <Banner tone="negative" text={err} /> : null}
    </Screen>
  );
}
