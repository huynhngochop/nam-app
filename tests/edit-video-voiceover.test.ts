import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Project } from '../apps/edit-video/src/engine/types';
import { validateProject } from '../apps/edit-video/src/engine/timeline';
import { addVoiceAudio } from '../apps/edit-video/src/editor/ops-round3';
import {
  VOICE_MAX_MS,
  fmtClock,
  keepRecording,
  voiceTitle,
  voiceWindow,
} from '../apps/edit-video/src/editor/voiceover';

const proj = (ms = 10_000): Project =>
  ({
    schemaVersion: 1,
    id: 'p',
    canvas: { aspect: '9:16', background: { type: 'color', color: '#000000' } },
    fps: 30,
    main: [{ type: 'image', id: 'a', uri: 'file:///a.jpg', durationMs: ms }],
    createdAt: 1,
    updatedAt: 1,
  }) as unknown as Project;

test('thu từ đầu phát tới hết video', () => {
  assert.deepEqual(voiceWindow(proj(), 3000), { startMs: 3000, maxMs: 7000 });
  assert.deepEqual(voiceWindow(proj(), -5), { startMs: 0, maxMs: 10_000 });
});

test('đầu phát sát cuối video thì thu lại từ đầu', () => {
  assert.deepEqual(voiceWindow(proj(), 9800), { startMs: 0, maxMs: 10_000 });
  assert.deepEqual(voiceWindow(proj(), 12_000), { startMs: 0, maxMs: 10_000 });
});

test('dự án trống không thu được, video dài thì thu tối đa 10 phút', () => {
  assert.equal(voiceWindow({ ...proj(), main: [] }, 0), null);
  assert.equal(voiceWindow(proj(30 * 60_000), 0)!.maxMs, VOICE_MAX_MS);
});

test('tên giọng thu tăng dần, không trùng số đã có', () => {
  let p = proj();
  assert.equal(voiceTitle(p), 'Giọng thu 1');
  p = addVoiceAudio(p, 'v1', { uri: 'file:///v1.m4a', durationMs: 2000, title: voiceTitle(p) }, 0, 2);
  assert.equal(voiceTitle(p), 'Giọng thu 2');
  p = addVoiceAudio(p, 'v2', { uri: 'file:///v2.m4a', durationMs: 2000, title: 'Giọng thu 7' }, 0, 3);
  p = addVoiceAudio(p, 'tts', { uri: 'file:///t.m4a', durationMs: 2000, title: 'Giọng đọc: chào' }, 0, 4);
  assert.equal(voiceTitle(p), 'Giọng thu 8');
});

test('bản thu chèn thành rãnh voice tại chỗ bắt đầu, dự án vẫn hợp lệ', () => {
  const w = voiceWindow(proj(), 4000)!;
  const p = addVoiceAudio(proj(), 'v', { uri: 'file:///v.m4a', durationMs: 2500, title: 'Giọng thu 1' }, w.startMs, 5);
  const a = p.audio![0]!;
  assert.equal(a.kind, 'voice');
  assert.equal(a.startMs, 4000);
  assert.equal(a.trimOutMs, 2500);
  assert.deepEqual(validateProject(p), []);
});

test('bỏ bản thu bấm nhầm, đồng hồ hiện phút:giây', () => {
  assert.equal(keepRecording(50), false);
  assert.equal(keepRecording(800), true);
  assert.equal(fmtClock(0), '0:00');
  assert.equal(fmtClock(7_400), '0:07');
  assert.equal(fmtClock(83_000), '1:23');
});

test('micro chỉ được mở cho app này, có lời giải thích', () => {
  const root = join(__dirname, '..');
  const app = JSON.parse(readFileSync(join(root, 'apps/edit-video/app.json'), 'utf8'));
  const blocked: string[] = app.expo.android.blockedPermissions;
  assert.ok(!blocked.includes('android.permission.RECORD_AUDIO'));
  assert.ok(blocked.includes('android.permission.CAMERA'));
  const audio = app.expo.plugins.find((x: unknown) => Array.isArray(x) && x[0] === 'expo-audio');
  assert.match(String(audio[1].microphonePermission), /Thu giọng/);
  const policy = JSON.parse(readFileSync(join(root, '.github/permission-policy.json'), 'utf8'));
  assert.ok(!policy.apps['edit-video'].deny.includes('android.permission.RECORD_AUDIO'));
  assert.ok(policy.apps['edit-video'].deny.includes('android.permission.CAMERA'));
});

test('C3: độ rõ của chữ làm tròn 1%, 1 thì bỏ trường, chỉ áp cho chữ', async () => {
  const { setTextOpacity } = await import('../apps/edit-video/src/editor/ops-round3');
  const base = {
    ...proj(),
    overlays: [
      { type: 'text', id: 't', text: 'A', startMs: 0, endMs: 1000 },
      { type: 'sticker', id: 's', uri: 'file:///s.png', startMs: 0, endMs: 1000 },
    ],
  } as unknown as Project;
  const a = setTextOpacity(base, 't', 0.456, 9);
  assert.equal(a.overlays![0]!.opacity, 0.46);
  assert.equal(a.updatedAt, 9);
  assert.deepEqual(validateProject(a), []);
  const b = setTextOpacity(a, 't', 1.4, 10);
  assert.equal('opacity' in b.overlays![0]!, false);
  assert.equal(setTextOpacity(base, 's', 0.5, 11), base);
  assert.equal(setTextOpacity(base, 't', 1, 12), base);
});

test('B10: tách tiếng thành rãnh riêng đúng chỗ, đúng đoạn cắt; đoạn video tắt tiếng', async () => {
  const { canDetachAudio, detachAudio } = await import('../apps/edit-video/src/editor/ops-round4');
  const p = {
    ...proj(2000),
    main: [
      { type: 'image', id: 'a', uri: 'file:///a.jpg', durationMs: 2000 },
      {
        type: 'video',
        id: 'v',
        uri: 'file:///v.mp4',
        trimInMs: 1000,
        trimOutMs: 4000,
        volume: 0.8,
        audioFadeInMs: 300,
      },
      { type: 'video', id: 'fast', uri: 'file:///f.mp4', trimOutMs: 2000, speed: 2 },
      { type: 'video', id: 'rev', uri: 'file:///r.mp4', trimOutMs: 2000, reverse: true },
    ],
  } as unknown as Project;
  assert.equal(canDetachAudio(p, 'v'), true);
  assert.equal(canDetachAudio(p, 'a'), false);
  assert.equal(canDetachAudio(p, 'fast'), false);
  assert.equal(canDetachAudio(p, 'rev'), false);
  const d = detachAudio(p, 'v', 'x', 7);
  const a = d.audio!.find((x) => x.id === 'x')!;
  assert.deepEqual(
    {
      uri: a.uri,
      startMs: a.startMs,
      trimInMs: a.trimInMs,
      trimOutMs: a.trimOutMs,
      volume: a.volume,
      fadeInMs: a.fadeInMs,
    },
    { uri: 'file:///v.mp4', startMs: 2000, trimInMs: 1000, trimOutMs: 4000, volume: 0.8, fadeInMs: 300 },
  );
  assert.equal((d.main[1] as { volume?: number }).volume, 0);
  assert.equal((d.meta as { audioTitles: Record<string, string> }).audioTitles.x, 'Tiếng video 1');
  assert.deepEqual(validateProject(d), []);
  // Đã tắt tiếng thì không tách lần hai; đoạn không tách được thì giữ nguyên dự án.
  assert.equal(detachAudio(d, 'v', 'y', 8), d);
  assert.equal(detachAudio(p, 'fast', 'y', 8), p);
});

test('B4: mép mục dính vào điểm gần nhất trong ngưỡng, bỏ chính mục đang kéo', async () => {
  const { snapDelta, snapPoints } = await import('../apps/edit-video/src/editor/snap');
  const pts = snapPoints(
    [0, 3000],
    6000,
    [
      { id: 'me', startMs: 1000, endMs: 2000 },
      { id: 'other', startMs: 4200, endMs: 5000 },
    ],
    2500,
  );
  // Kéo cả mục (mép 1000..2000) dời 950 ms: mép cuối 2950 dính vào đầu đoạn 2 ở 3000.
  assert.deepEqual(snapDelta([1000, 2000], 950, pts, 100, 'me'), { dMs: 1000, atMs: 3000 });
  // Xa mọi điểm thì giữ nguyên.
  assert.deepEqual(snapDelta([1000, 2000], 300, pts, 100, 'me'), { dMs: 300, atMs: null });
  // Không dính vào mép của chính nó (1000), dính vào đầu phát 2500 khi kéo mép đầu tới 2480.
  assert.deepEqual(snapDelta([1000], 1480, pts, 100, 'me'), { dMs: 1500, atMs: 2500 });
  assert.deepEqual(snapDelta([1000], 30, pts, 100, 'me'), { dMs: 30, atMs: null });
  // Mép cuối kéo tới gần cuối video.
  assert.deepEqual(snapDelta([2000], 3960, pts, 100, 'me'), { dMs: 4000, atMs: 6000 });
});
