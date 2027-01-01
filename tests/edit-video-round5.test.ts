import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Project } from '../apps/edit-video/src/engine/types';
import { clipTransformAt, validateProject } from '../apps/edit-video/src/engine/timeline';
import {
  addKeyframe,
  canPasteStyle,
  clearKeyframes,
  clipOffsetAt,
  clipboardLabel,
  copyItem,
  dropMissingLayers,
  findMissing,
  isUserFile,
  keyframeNear,
  keyframesOf,
  missingCount,
  pasteItem,
  pasteStyle,
  pinchPps,
  removeKeyframe,
  setTransformAt,
} from '../apps/edit-video/src/editor/ops-round5';
import {
  FLAT_CURVE,
  addCurvePoint,
  removeCurvePoint,
  setCurvePoint,
  speedToUnit,
  unitToSpeed,
} from '../apps/edit-video/src/editor/speedCurves';
import { setSpeedCurve } from '../apps/edit-video/src/editor/ops';

const M = 'file:///data/user/0/vn.namapp.editvideo/files/media/';

const proj = (): Project =>
  ({
    schemaVersion: 1,
    id: 'p',
    canvas: { aspect: '9:16', background: { type: 'color', color: '#000000' } },
    fps: 30,
    main: [
      { type: 'video', id: 'v1', uri: `${M}a.mp4`, trimInMs: 0, trimOutMs: 4000, filter: { preset: 'warm' } },
      { type: 'image', id: 'i1', uri: `${M}b.jpg`, durationMs: 3000 },
    ],
    overlays: [
      {
        type: 'text',
        id: 't1',
        text: 'Xin chào',
        startMs: 500,
        endMs: 2500,
        style: { color: '#ff0000', bold: true },
        words: [{ text: 'Xin', startMs: 500, endMs: 900 }],
      },
      { type: 'text', id: 't2', text: 'Hai', startMs: 0, endMs: 1000 },
    ],
    audio: [{ id: 'a1', uri: 'file:///data/user/0/x/cache/music.m4a', startMs: 0, trimOutMs: 5000 }],
    meta: { sources: { [`${M}a.mp4`]: 9000 }, audioTitles: { a1: 'Hẹn hò' } },
    createdAt: 1,
    updatedAt: 1,
  }) as unknown as Project;

/* B12 */

test('sao chép rồi dán đoạn ngay sau đoạn đang chọn, mang theo độ dài file gốc sang dự án khác', () => {
  const item = copyItem(proj(), 'v1');
  assert.ok(item && item.kind === 'clip');
  assert.equal(clipboardLabel(item), 'video');
  const other = { ...proj(), id: 'q', main: [proj().main[1]], meta: {} } as Project;
  const out = pasteItem(other, item, { newId: 'n1', atMs: 0, afterClipId: 'i1' }, 9);
  assert.deepEqual(
    out.main.map((c) => c.id),
    ['i1', 'n1'],
  );
  assert.equal((out.meta as { sources: Record<string, number> }).sources[`${M}a.mp4`], 9000);
  assert.equal(out.updatedAt, 9);
  assert.deepEqual(validateProject(out), []);
});

test('dán đoạn theo đầu phát khi không chọn đoạn nào', () => {
  const p = proj();
  const out = pasteItem(p, copyItem(p, 'i1')!, { newId: 'n', atMs: 1000 }, 2);
  assert.deepEqual(
    out.main.map((c) => c.id),
    ['v1', 'n', 'i1'],
  );
});

test('dán chữ ở đầu phát, giữ độ dài, bỏ từng chữ của phụ đề, không quá cuối video', () => {
  const p = proj();
  const item = copyItem(p, 't1')!;
  assert.equal(clipboardLabel(item), 'chữ');
  const out = pasteItem(p, item, { newId: 't9', atMs: 6000 }, 3);
  const o = out.overlays!.find((x) => x.id === 't9')!;
  assert.equal(o.startMs, 6000);
  assert.equal(o.endMs, 7000); // video dài 7 giây
  assert.equal('words' in o, false);
  assert.deepEqual(validateProject(out), []);
});

test('dán âm thanh giữ tên bài', () => {
  const p = proj();
  const out = pasteItem(p, copyItem(p, 'a1')!, { newId: 'a2', atMs: 1500 }, 4);
  assert.equal(out.audio!.find((a) => a.id === 'a2')!.startMs, 1500);
  assert.equal((out.meta as { audioTitles: Record<string, string> }).audioTitles.a2, 'Hẹn hò');
});

test('dán kiểu: bộ lọc sang đoạn khác, kiểu chữ sang chữ khác', () => {
  const p = proj();
  const clip = copyItem(p, 'v1')!;
  assert.equal(canPasteStyle(p, clip, 'v1'), false);
  assert.equal(canPasteStyle(p, clip, 't2'), false);
  const a = pasteStyle(p, clip, 'i1', 5);
  assert.deepEqual(a.main[1].filter, { preset: 'warm' });
  assert.equal(a.main[1].uri, `${M}b.jpg`);
  assert.equal(pasteStyle(a, clip, 'i1', 6), a);
  const txt = copyItem(p, 't1')!;
  const b = pasteStyle(p, txt, 't2', 7);
  const t2 = b.overlays!.find((x) => x.id === 't2') as { text: string; style: unknown };
  assert.equal(t2.text, 'Hai');
  assert.deepEqual(t2.style, { color: '#ff0000', bold: true });
});

/* C2 */

test('keyframe: thêm ở đầu phát, sửa tự thêm điểm, nội suy giữa hai điểm', () => {
  let p = proj();
  assert.equal(clipOffsetAt(p, 'i1', 5000), 1000);
  assert.equal(clipOffsetAt(p, 'i1', 99_999), 3000);
  p = addKeyframe(p, 'v1', 0, 1);
  assert.equal(keyframesOf(p.main[0]).length, 1);
  assert.equal(addKeyframe(p, 'v1', 50, 2), p); // gần điểm cũ: không thêm
  p = setTransformAt(p, 'v1', 3000, { scale: 2, x: 0.3 }, 3);
  const ks = keyframesOf(p.main[0]);
  assert.deepEqual(
    ks.map((k) => [k.atMs, k.scale, k.x]),
    [
      [0, 1, 0],
      [3000, 2, 0.3],
    ],
  );
  const mid = clipTransformAt(p.main[0], 1500);
  assert.ok(mid.scale > 1 && mid.scale < 2);
  // Sửa đúng điểm đã có thì không thêm điểm mới.
  p = setTransformAt(p, 'v1', 3050, { rotation: 30 }, 4);
  assert.equal(keyframesOf(p.main[0]).length, 2);
  assert.equal(keyframesOf(p.main[0])[1].rotation, 30);
  assert.equal(keyframeNear(p.main[0], 2900), 1);
  assert.deepEqual(validateProject(p), []);
});

test('keyframe: xoá hết điểm thì đứng yên ở dáng điểm cuối, xoá tất cả giữ dáng ở đầu phát', () => {
  let p = setTransformAt(addKeyframe(proj(), 'v1', 0, 1), 'v1', 2000, { scale: 1.5 }, 2);
  const cleared = clearKeyframes(p, 'v1', 2000, 3);
  assert.equal(cleared.main[0].motion, undefined);
  assert.equal(cleared.main[0].transform?.scale, 1.5);
  p = removeKeyframe(p, 'v1', 0, 4);
  p = removeKeyframe(p, 'v1', 2000, 5);
  assert.equal(p.main[0].motion, undefined);
  assert.equal(p.main[0].transform?.scale, 1.5);
  assert.equal(removeKeyframe(p, 'v1', 2000, 6), p);
});

test('chưa có keyframe: sửa dáng tĩnh', () => {
  const p = setTransformAt(proj(), 'i1', 500, { x: 0.2 }, 2);
  assert.equal(p.main[1].motion, undefined);
  assert.equal(p.main[1].transform?.x, 0.2);
});

/* A5 */

test('tìm file mất: chỉ file người dùng, bỏ qua nhạc của app trong bộ nhớ đệm', () => {
  assert.equal(isUserFile(`${M}a.mp4`), true);
  assert.equal(isUserFile('file:///data/user/0/x/cache/music.m4a'), false);
  assert.equal(isUserFile('content://media/1'), true);
  assert.equal(isUserFile('asset:/x'), false);
  const p = {
    ...proj(),
    overlays: [...proj().overlays!, { type: 'video', id: 'l1', uri: `${M}c.mp4`, startMs: 0, endMs: 1000 }],
  } as Project;
  const m = findMissing(p, (u) => !u.endsWith('a.mp4') && !u.endsWith('c.mp4'));
  assert.deepEqual(m, { clips: ['v1'], overlays: ['l1'], audio: [] });
  assert.equal(missingCount(m), 2);
  const out = dropMissingLayers(p, m, 8);
  assert.equal(
    out.overlays!.some((o) => o.id === 'l1'),
    false,
  );
  assert.equal(out.main.length, 2);
});

/* B3 */

test('chụm hai ngón: mức phóng theo tỉ lệ khoảng cách, kẹp giới hạn', () => {
  assert.equal(pinchPps(60, 100, 200, 16, 240), 120);
  assert.equal(pinchPps(60, 100, 10, 16, 240), 16);
  assert.equal(pinchPps(60, 100, 1000, 16, 240), 240);
  assert.equal(pinchPps(60, 0, 100, 16, 240), 60);
});

/* B9 tự chỉnh đường cong */

test('đường cong tự chỉnh: thang log, đổi điểm, thêm điểm giữa khoảng rộng nhất, giữ điểm đầu cuối', () => {
  assert.equal(unitToSpeed(speedToUnit(1)), 1);
  assert.equal(unitToSpeed(0), 0.25);
  assert.equal(unitToSpeed(1), 4);
  assert.equal(unitToSpeed(0.5), 1);
  let pts = FLAT_CURVE;
  pts = setCurvePoint(pts, 1, 3);
  assert.deepEqual(
    pts.map((x) => x.speed),
    [1, 3, 1],
  );
  assert.equal(setCurvePoint(pts, 1, 3), pts);
  pts = addCurvePoint(pts);
  assert.deepEqual(
    pts.map((x) => [x.at, x.speed]),
    [
      [0, 1],
      [0.25, 2],
      [0.5, 3],
      [1, 1],
    ],
  );
  assert.equal(pts.length, 4);
  assert.equal(removeCurvePoint(pts, 0), pts);
  assert.equal(removeCurvePoint(pts, pts.length - 1), pts);
  assert.equal(removeCurvePoint(pts, 1).length, 3);
  const p = setSpeedCurve(proj(), 'v1', pts, 5);
  assert.deepEqual(validateProject(p), []);
});
