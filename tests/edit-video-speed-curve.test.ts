import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Project, VideoClip } from '../apps/edit-video/src/engine/types';
import {
  SPEED_CURVE_STEPS,
  clipDurationMs,
  clipSpeed,
  resolveForEngine,
  setClipSpeedCurve,
  sourceTimeMs,
  speedAt,
  speedSteps,
  splitClip,
  subCurve,
  validateProject,
} from '../apps/edit-video/src/engine/timeline';
import { SPEED_CURVE_PRESETS, presetOf } from '../apps/edit-video/src/editor/speedCurves';
import { setSpeed, setSpeedCurve } from '../apps/edit-video/src/editor/ops';

const vid = (extra: Partial<VideoClip> = {}): VideoClip => ({
  type: 'video',
  id: 'v',
  uri: 'file:///v.mp4',
  trimInMs: 1000,
  trimOutMs: 9000,
  ...extra,
});
const proj = (c: VideoClip): Project =>
  ({
    schemaVersion: 1,
    id: 'p',
    canvas: { aspect: '9:16', background: { type: 'color', color: '#000000' } },
    fps: 30,
    main: [c],
    createdAt: 1,
    updatedAt: 1,
  }) as unknown as Project;

test('đường cong phẳng 2x cho cùng độ dài như tốc độ đều 2x', () => {
  const c = vid({
    speedCurve: [
      { at: 0, speed: 2 },
      { at: 1, speed: 2 },
    ],
  });
  assert.equal(clipDurationMs(c), 4000);
  assert.equal(clipDurationMs(vid({ speed: 2 })), 4000);
  assert.ok(Math.abs(clipSpeed(c) - 2) < 1e-9);
  assert.equal(speedSteps(c)!.length, SPEED_CURVE_STEPS);
});

test('nội suy tuyến tính và kẹp trong 0.25..4', () => {
  const pts = [
    { at: 0, speed: 1 },
    { at: 0.5, speed: 3 },
    { at: 1, speed: 10 },
  ];
  assert.equal(speedAt(pts, 0.25), 2);
  assert.equal(speedAt(pts, 1), 4);
  assert.equal(speedAt(pts, -1), 1);
});

test('thời gian nguồn tăng dần, cuối đoạn trên timeline ứng với điểm ra', () => {
  for (const preset of SPEED_CURVE_PRESETS) {
    const c = vid({ speedCurve: preset.points });
    const dur = clipDurationMs(c);
    let prev = -1;
    for (let t = 0; t <= dur; t += 50) {
      const s = sourceTimeMs(c, t);
      assert.ok(s >= prev, `${preset.id} tại ${t}`);
      prev = s;
    }
    assert.ok(Math.abs(sourceTimeMs(c, dur) - 9000) <= 2, preset.id);
    assert.equal(sourceTimeMs(c, 0), 1000);
  }
});

test('mẫu "Ra nhanh" làm đoạn ngắn hơn, "Anh hùng" có đoạn chậm nên dài hơn phần nhanh', () => {
  const out = vid({ speedCurve: SPEED_CURVE_PRESETS.find((p) => p.id === 'flash-out')!.points });
  assert.ok(clipDurationMs(out) < 8000);
  const hero = vid({ speedCurve: SPEED_CURVE_PRESETS.find((p) => p.id === 'hero')!.points });
  assert.ok(clipDurationMs(hero) > clipDurationMs(vid({ speed: 1.5 })));
});

test('tách đoạn có đường cong: tổng độ dài gần như giữ nguyên, mỗi nửa giữ phần đường cong của mình', () => {
  const c = vid({ speedCurve: SPEED_CURVE_PRESETS[0].points });
  const p = proj(c);
  const total = clipDurationMs(c);
  const q = splitClip(p, 'v', Math.round(total * 0.4), 'v2');
  assert.equal(q.main.length, 2);
  const sum = q.main.reduce((a, x) => a + clipDurationMs(x), 0);
  assert.ok(Math.abs(sum - total) <= total * 0.03, `${sum} vs ${total}`);
  for (const x of q.main) assert.deepEqual(validateProject({ ...q, main: [x] }), []);
});

test('subCurve đưa đoạn [a,b] về 0..1', () => {
  const s = subCurve(
    [
      { at: 0, speed: 1 },
      { at: 0.5, speed: 3 },
      { at: 1, speed: 1 },
    ],
    0.25,
    0.75,
  );
  assert.deepEqual(s, [
    { at: 0, speed: 2 },
    { at: 0.5, speed: 3 },
    { at: 1, speed: 2 },
  ]);
});

test('bộ máy nhận bậc thang; đảo ngược thì bỏ đường cong; dữ liệu sai bị từ chối', () => {
  const c = vid({ speedCurve: SPEED_CURVE_PRESETS[1].points });
  const main = resolveForEngine(proj(c)).main[0] as unknown as { speedSteps: number[]; durationMs: number };
  assert.equal(main.speedSteps.length, SPEED_CURVE_STEPS);
  assert.equal(main.durationMs, clipDurationMs(c));
  const rev = resolveForEngine(proj({ ...c, reverse: true })).main[0] as unknown as { speedSteps: number[] };
  assert.deepEqual(rev.speedSteps, []);
  const bad = proj(
    vid({
      speedCurve: [
        { at: 0.2, speed: 1 },
        { at: 1, speed: 9 },
      ],
    }),
  );
  assert.ok(validateProject(bad).some((i) => i.path.endsWith('speedCurve')));
});

test('mỗi mẫu hợp lệ; chọn mẫu rồi chọn tốc độ đều thì bỏ đường cong', () => {
  for (const pr of SPEED_CURVE_PRESETS) {
    const p = setClipSpeedCurve(proj(vid()), 'v', pr.points);
    assert.deepEqual(validateProject(p), [], pr.id);
    assert.equal(presetOf((p.main[0] as VideoClip).speedCurve), pr.id);
  }
  const a = setSpeedCurve(proj(vid()), 'v', SPEED_CURVE_PRESETS[2].points, 5);
  const b = setSpeed(a, 'v', 1, 6);
  assert.equal((b.main[0] as VideoClip).speedCurve, undefined);
  assert.equal(setSpeedCurve(proj(vid()), 'v', null, 7).updatedAt, 1);
});
