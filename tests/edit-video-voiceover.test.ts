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
