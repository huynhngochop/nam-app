import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addClips, makeClip, newProject, setReverse, setTransition } from '../apps/edit-video/src/editor/ops';
import { TRANSITIONS } from '../apps/edit-video/src/engine/catalog';
import {
  clipDurationMs,
  isOverlapTransition,
  projectDurationMs,
  resolveForEngine,
  validateProject,
} from '../apps/edit-video/src/engine/timeline';
import type { Project } from '../apps/edit-video/src/engine/types';

const NOW = 1_700_000_000_000;

function two(): Project {
  const p = newProject('p1', 'Thử', NOW);
  return addClips(
    p,
    [
      makeClip('a', { uri: 'file:///a.mp4', kind: 'video', durationMs: 6000 }),
      makeClip('b', { uri: 'file:///b.mp4', kind: 'video', durationMs: 6000 }),
    ],
    NOW,
  );
}

type Resolved = ReturnType<typeof resolveForEngine>;
const layers = (r: Resolved) => r.overlays.filter((o) => o.type === 'video') as unknown as Record<string, unknown>[];

test('mã x- có trong catalog và nhận ra là chồng lớp', () => {
  const xs = TRANSITIONS.filter((t) => isOverlapTransition(t.id));
  assert.equal(xs.length, 7);
  assert.ok(!isOverlapTransition('dissolve'));
});

test('hoà tan chồng: thành một lớp video ở sau điểm cắt, timeline không đổi', () => {
  const p = setTransition(two(), 'a', 'x-dissolve', 800, NOW + 1);
  assert.equal(projectDurationMs(p), 12_000);
  const r = resolveForEngine(p);
  assert.equal(r.durationMs, 12_000);
  const [l] = layers(r);
  assert.equal(layers(r).length, 1);
  assert.equal(l.uri, 'file:///a.mp4');
  assert.equal(l.startMs, 6000);
  assert.equal(l.endMs, 6800);
  // Tiếp phần nguồn ngay sau điểm ra của clip trước.
  assert.equal(l.trimInMs, 6000);
  assert.equal(l.trimOutMs, 6800);
  assert.equal(l.volume, 0);
  assert.equal(l.fit, 'cover');
  assert.equal(l.width, 1);
  assert.deepEqual(l.animationOut, { type: 'fade', durationMs: 800 });
  // Clip chính không còn nửa vào/ra.
  assert.equal(r.main[0].transitionOut, null);
  assert.equal(r.main[1].transitionIn, null);
  assert.deepEqual(validateProject(p), []);
});

test('tốc độ 2x: đoạn nguồn lấy tiếp dài gấp đôi thời gian chuyển cảnh', () => {
  let p = two();
  p = { ...p, main: p.main.map((c) => (c.id === 'a' && c.type === 'video' ? { ...c, speed: 2 } : c)) };
  p = setTransition(p, 'a', 'x-dissolve', 600, NOW + 1);
  const [l] = layers(resolveForEngine(p));
  assert.equal(l.speed, 2);
  assert.equal(l.trimInMs, 6000);
  assert.equal(l.trimOutMs, 6000 + 1200);
});

test('chuyển cảnh trượt dùng keyframe, không mờ', () => {
  const p = setTransition(two(), 'a', 'x-slide-left', 500, NOW + 1);
  const [l] = layers(resolveForEngine(p)) as {
    keyframes: { atMs: number; x: number }[];
    animationOut: { type: string };
  }[];
  assert.equal(l.animationOut.type, 'none');
  assert.equal(l.keyframes.length, 2);
  assert.equal(l.keyframes[0].atMs, 0);
  assert.equal(l.keyframes[1].atMs, 500);
  assert.ok(l.keyframes[1].x < -1);
});

test('thời gian chuyển cảnh bị chặn bởi nửa clip ngắn hơn', () => {
  const p = setTransition(two(), 'a', 'x-dissolve', 99_000, NOW + 1);
  const [l] = layers(resolveForEngine(p));
  assert.equal((l.endMs as number) - (l.startMs as number), 3000);
});

test('clip trước là ảnh: lớp ảnh, không có trim', () => {
  let p = newProject('p2', 'Ảnh', NOW);
  p = addClips(
    p,
    [
      makeClip('i', { uri: 'file:///i.jpg', kind: 'image' }),
      makeClip('b', { uri: 'file:///b.mp4', kind: 'video', durationMs: 6000 }),
    ],
    NOW,
  );
  p = setTransition(p, 'i', 'x-dissolve', 600, NOW + 1);
  const [l] = layers(resolveForEngine(p));
  assert.equal(l.kind, 'image');
  assert.equal(l.trimOutMs, -1);
});

test('clip trước đảo ngược: không dựng lớp, rơi về mờ dần', () => {
  let p = setReverse(two(), 'a', true, NOW + 1);
  p = setTransition(p, 'a', 'x-dissolve', 600, NOW + 2);
  const r = resolveForEngine(p);
  assert.equal(layers(r).length, 0);
  assert.equal(r.main[0].transitionOut?.type, 'fade');
  assert.equal(r.main[1].transitionIn?.type, 'fade');
});

test('chuyển cảnh cũ giữ nguyên, không sinh lớp', () => {
  const p = setTransition(two(), 'a', 'slide-left', 500, NOW + 1);
  const r = resolveForEngine(p);
  assert.equal(layers(r).length, 0);
  assert.equal(r.main[0].transitionOut?.type, 'slide-left');
  assert.equal(clipDurationMs(p.main[0]), 6000);
});

test('lớp chuyển cảnh nằm dưới lớp người dùng (z âm)', () => {
  const p = setTransition(two(), 'a', 'x-dissolve', 500, NOW + 1);
  const [l] = layers(resolveForEngine(p));
  assert.equal(l.z, -1);
});
