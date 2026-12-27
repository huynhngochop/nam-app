import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addClips, makeClip, newProject, setStabilize } from '../apps/edit-video/src/editor/ops';
import { resolveForEngine } from '../apps/edit-video/src/engine/timeline';
import type { Project, VideoClip } from '../apps/edit-video/src/engine/types';

const NOW = 1_700_000_000_000;

function two(): Project {
  const p = newProject('p1', 'Thử', NOW);
  return addClips(
    p,
    [
      makeClip('v1', { uri: 'file:///v1.mp4', kind: 'video', durationMs: 6000 }),
      makeClip('i1', { uri: 'file:///i1.jpg', kind: 'image', durationMs: 3000 }),
    ],
    NOW,
  );
}

test('setStabilize bật/tắt chống rung cho video, giữ nguyên khi giống cũ', () => {
  const p = two();
  const on = setStabilize(p, 'v1', 2, NOW + 1);
  assert.equal((on.main[0] as VideoClip).stabilize, 2);
  assert.equal(setStabilize(on, 'v1', 2, NOW + 2), on);
  const off = setStabilize(on, 'v1', 0, NOW + 3);
  assert.equal((off.main[0] as VideoClip).stabilize, undefined);
  assert.equal(setStabilize(p, 'v1', 0, NOW), p);
});

test('setStabilize bỏ qua ảnh và clip không có', () => {
  const p = two();
  assert.equal(setStabilize(p, 'i1', 2, NOW + 1), p);
  assert.equal(setStabilize(p, 'zzz', 2, NOW + 1), p);
});

test('resolveForEngine gửi mức chống rung cho engine (mặc định 0)', () => {
  const p = setStabilize(two(), 'v1', 3, NOW + 1);
  const r = resolveForEngine(p) as unknown as { main: { stabilize?: number }[] };
  assert.equal(r.main[0].stabilize, 3);
  const r0 = resolveForEngine(two()) as unknown as { main: { stabilize?: number }[] };
  assert.equal(r0.main[0].stabilize, 0);
});
