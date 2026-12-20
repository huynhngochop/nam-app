import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addClips,
  clipMs,
  makeClip,
  newProject,
  setReverse,
  splitAt,
  trimClip,
} from '../apps/edit-video/src/editor/ops';
import {
  REVERSE_MAX_MS,
  resolveForEngine,
  sourceTimeMs,
  validateProject,
} from '../apps/edit-video/src/engine/timeline';
import type { Project, VideoClip } from '../apps/edit-video/src/engine/types';

const NOW = 1_700_000_000_000;

function one(durationMs = 10_000): Project {
  const p = newProject('p1', 'Thử', NOW);
  return addClips(p, [makeClip('v1', { uri: 'file:///v1.mp4', kind: 'video', durationMs })], NOW);
}
const vid = (p: Project, i = 0) => p.main[i] as VideoClip;

test('setReverse bật/tắt và không đổi khi giống cũ', () => {
  const p = one();
  const r = setReverse(p, 'v1', true, NOW + 1);
  assert.equal(vid(r).reverse, true);
  assert.equal(setReverse(r, 'v1', true, NOW + 2), r);
  const off = setReverse(r, 'v1', false, NOW + 3);
  assert.equal(vid(off).reverse, undefined);
  assert.equal(setReverse(p, 'v1', false, NOW), p);
});

test('setReverse từ chối đoạn quá dài và clip ảnh/không có', () => {
  const long = one(REVERSE_MAX_MS + 1000);
  assert.equal(setReverse(long, 'v1', true, NOW), long);
  const p = one();
  assert.equal(setReverse(p, 'zzz', true, NOW), p);
});

test('sourceTimeMs đi từ điểm ra về điểm vào khi phát ngược', () => {
  let p = trimClip(one(), 'v1', 2000, 8000, NOW + 1);
  p = setReverse(p, 'v1', true, NOW + 2);
  const c = vid(p);
  assert.equal(sourceTimeMs(c, 0), 8000);
  assert.equal(sourceTimeMs(c, 1000), 7000);
  assert.equal(sourceTimeMs(c, 6000), 2000);
  assert.equal(clipMs(c), 6000);
});

test('sourceTimeMs có tốc độ: 2x ngược', () => {
  let p = setReverse(one(), 'v1', true, NOW + 1);
  p = { ...p, main: [{ ...vid(p), speed: 2 }] };
  assert.equal(sourceTimeMs(vid(p), 1000), 8000);
});

test('tách đoạn ngược: phần phát trước nằm ở cuối nguồn, độ dài giữ nguyên', () => {
  const p = setReverse(one(), 'v1', true, NOW + 1);
  const s = splitAt(p, 4000, 'v2', NOW + 2);
  assert.equal(s.main.length, 2);
  const [a, b] = [vid(s, 0), vid(s, 1)];
  // Phát 0..4s ứng với nguồn 6..10s; phát 4..10s ứng với nguồn 0..6s.
  assert.equal(a.trimInMs, 6000);
  assert.equal(a.trimOutMs, 10_000);
  assert.equal(b.trimInMs ?? 0, 0);
  assert.equal(b.trimOutMs, 6000);
  assert.equal(a.reverse, true);
  assert.equal(b.reverse, true);
  assert.equal(clipMs(a) + clipMs(b), 10_000);
  assert.deepEqual(validateProject(s), []);
});

test('tách đoạn xuôi không đổi', () => {
  const s = splitAt(one(), 4000, 'v2', NOW + 2);
  assert.equal(vid(s, 0).trimOutMs, 4000);
  assert.equal(vid(s, 1).trimInMs, 4000);
});

test('resolveForEngine chuyển cờ reverse sang native', () => {
  const p = setReverse(one(), 'v1', true, NOW + 1);
  const json = resolveForEngine(p) as { main: { reverse?: boolean }[] };
  assert.equal(json.main[0].reverse, true);
});
