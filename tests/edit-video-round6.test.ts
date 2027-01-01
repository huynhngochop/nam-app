import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Project, VideoClip } from '../apps/edit-video/src/engine/types';
import { resolveForEngine, validateProject } from '../apps/edit-video/src/engine/timeline';
import { EFFECT_GROUPS, VIDEO_EFFECTS } from '../apps/edit-video/src/engine/catalog';
import { SLOW_MO_PRESETS, applySlowMo, isSlow, setSmoothSlow } from '../apps/edit-video/src/editor/ops-round6';
import { setSpeedCurve } from '../apps/edit-video/src/editor/ops';

const M = 'file:///data/user/0/vn.namapp.editvideo/files/media/';

const proj = (): Project =>
  ({
    schemaVersion: 1,
    id: 'p',
    canvas: { aspect: '9:16', background: { type: 'color', color: '#000000' } },
    fps: 30,
    main: [
      { type: 'video', id: 'v1', uri: `${M}a.mp4`, trimInMs: 0, trimOutMs: 4000 },
      { type: 'image', id: 'i1', uri: `${M}b.jpg`, durationMs: 3000 },
    ],
    overlays: [],
    audio: [],
    createdAt: 1,
    updatedAt: 1,
  }) as unknown as Project;

const v1 = (p: Project) => p.main[0] as VideoClip;

test('một chạm quay chậm: tốc độ đều, bỏ đường cong, bật chế độ mượt, engine nhận smoothSlow', () => {
  const curved = setSpeedCurve(
    proj(),
    'v1',
    [
      { at: 0, speed: 1 },
      { at: 1, speed: 2 },
    ],
    2,
  );
  const out = applySlowMo(curved, 'v1', 0.25, 3);
  assert.equal(v1(out).speed, 0.25);
  assert.equal(v1(out).speedCurve, undefined);
  assert.equal(v1(out).smoothSlow, true);
  assert.equal(out.updatedAt, 3);
  assert.equal(applySlowMo(out, 'v1', 0.25, 4), out);
  assert.equal(applySlowMo(out, 'i1', 0.5, 4), out);
  assert.deepEqual(validateProject(out), []);
  const r = resolveForEngine(out) as unknown as { main: { smoothSlow?: boolean }[] };
  assert.equal(r.main[0].smoothSlow, true);
  assert.equal((resolveForEngine(proj()) as unknown as { main: { smoothSlow?: boolean }[] }).main[0].smoothSlow, false);
});

test('bật tắt chế độ mượt, nhận biết đoạn chạy chậm', () => {
  const on = setSmoothSlow(proj(), 'v1', true, 5);
  assert.equal(v1(on).smoothSlow, true);
  assert.equal(setSmoothSlow(on, 'v1', true, 6), on);
  const off = setSmoothSlow(on, 'v1', false, 7);
  assert.equal(v1(off).smoothSlow, undefined);
  assert.equal(setSmoothSlow(proj(), 'i1', true, 8).updatedAt, 1);
  assert.equal(isSlow(v1(proj())), false);
  assert.equal(isSlow(v1(applySlowMo(proj(), 'v1', 0.5, 9))), true);
  const curved = setSpeedCurve(
    proj(),
    'v1',
    [
      { at: 0, speed: 2 },
      { at: 0.5, speed: 0.5 },
      { at: 1, speed: 2 },
    ],
    2,
  );
  assert.equal(isSlow(v1(curved)), true);
  for (const s of SLOW_MO_PRESETS) assert.ok(s.speed >= 0.25 && s.speed < 1);
});

test('danh mục hiệu ứng: mỗi nhóm có hiệu ứng, mã không trùng, đủ nhóm làm đẹp, ánh sáng, tiệc, chia khung', () => {
  const ids = VIDEO_EFFECTS.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const g of EFFECT_GROUPS)
    assert.ok(
      VIDEO_EFFECTS.some((e) => e.group === g.id),
      `nhóm ${g.id} trống`,
    );
  for (const id of ['skin-smooth', 'skin-glow', 'hd', 'sunshine', 'snow', 'hearts', 'split-9', 'zoom-blur'] as const) {
    assert.ok(ids.includes(id), id);
  }
  assert.equal(EFFECT_GROUPS[0].id, 'beauty');
});
