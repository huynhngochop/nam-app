import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addClips,
  addText,
  audioMs,
  clipMs,
  defaultName,
  deleteClip,
  estimateExportMb,
  formatMs,
  makeClip,
  moveClip,
  newProject,
  projectMs,
  removeOverlay,
  rename,
  setAspect,
  setFilter,
  setMusic,
  setSpeed,
  setTransition,
  setTransitionAll,
  splitAt,
  textsAt,
  trimClip,
  updateText,
} from '../apps/edit-video/src/editor/ops';
import { metaOf, type Project } from '../apps/edit-video/src/editor/model';
import { validateProject } from '../apps/edit-video/src/engine/timeline';
import { applyTemplate, handTemplates } from '../apps/edit-video/src/templates';

const NOW = 1_700_000_000_000;

function sample(): Project {
  const p = newProject('p1', 'Thử', NOW);
  return addClips(
    p,
    [
      makeClip('v1', { uri: 'file:///v1.mp4', kind: 'video', durationMs: 10_000 }),
      makeClip('i1', { uri: 'file:///i1.jpg', kind: 'image' }),
      makeClip('v2', { uri: 'file:///v2.mp4', kind: 'video', durationMs: 4_000 }),
    ],
    NOW,
  );
}

test('dự án mới hợp lệ với bộ máy và tính đúng độ dài', () => {
  const p = sample();
  assert.deepEqual(validateProject(p), []);
  assert.equal(projectMs(p), 10_000 + 3_000 + 4_000);
  assert.equal(metaOf(p).sources?.['file:///v1.mp4'], 10_000);
});

test('tách đoạn dưới đầu phát, không tách sát mép', () => {
  const p = sample();
  const s = splitAt(p, 4_000, 'v1b', NOW + 1);
  assert.equal(s.main.length, 4);
  assert.equal(projectMs(s), projectMs(p));
  assert.equal(clipMs(s.main[0]), 4_000);
  assert.equal(s.updatedAt, NOW + 1);
  // Sát ranh giới (dưới 100 ms) thì giữ nguyên.
  assert.equal(splitAt(p, 10_050, 'x', NOW), p);
});

test('cắt video không vượt file gốc, ảnh đổi thời lượng', () => {
  const p = sample();
  const a = trimClip(p, 'v1', 2_000, 50_000, NOW);
  const v = a.main[0];
  assert.equal(v.type, 'video');
  if (v.type === 'video') {
    assert.equal(v.trimInMs, 2_000);
    assert.equal(v.trimOutMs, 10_000);
  }
  // Cắt ngắn rồi kéo dài lại được tới hết file gốc.
  const b = trimClip(trimClip(p, 'v1', 0, 5_000, NOW), 'v1', 0, 9_000, NOW);
  const vb = b.main[0];
  assert.ok(vb.type === 'video' && vb.trimOutMs === 9_000);
  const c = trimClip(p, 'i1', 0, 5_000, NOW);
  assert.equal(clipMs(c.main[1]), 5_000);
  assert.equal(trimClip(p, 'khong-co', 0, 1, NOW), p);
});

test('tốc độ chỉ cho video và bị giới hạn 0,25–4', () => {
  const p = sample();
  const fast = setSpeed(p, 'v1', 2, NOW);
  assert.equal(clipMs(fast.main[0]), 5_000);
  assert.equal(setSpeed(p, 'i1', 2, NOW), p);
  const v = setSpeed(p, 'v1', 10, NOW).main[0];
  assert.ok(v.type === 'video' && v.speed === 4);
});

test('chuyển cảnh: không đặt ở đoạn cuối, áp cho mọi chỗ nối', () => {
  const p = sample();
  assert.equal(setTransition(p, 'v2', 'fade', 500, NOW), p);
  const one = setTransition(p, 'v1', 'slide-left', 400, NOW);
  assert.deepEqual(one.main[0].transitionOut, { type: 'slide-left', durationMs: 400 });
  const all = setTransitionAll(p, 'fade', 500, NOW);
  assert.ok(all.main[0].transitionOut && all.main[1].transitionOut && !all.main[2].transitionOut);
  const none = setTransition(one, 'v1', 'none', 400, NOW);
  assert.equal(none.main[0].transitionOut, undefined);
});

test('xoá, đổi chỗ, đổi tỉ lệ, đổi tên', () => {
  const p = sample();
  assert.deepEqual(
    moveClip(p, 0, 2, NOW).main.map((c) => c.id),
    ['i1', 'v2', 'v1'],
  );
  assert.equal(moveClip(p, 1, 1, NOW), p);
  assert.equal(deleteClip(p, 'i1', NOW).main.length, 2);
  assert.equal(setAspect(p, '9:16', NOW), p);
  assert.equal(setAspect(p, '1:1', NOW).canvas.aspect, '1:1');
  assert.equal(rename(p, '   ', NOW), p);
  assert.equal(rename(p, 'Chuyến đi Đà Lạt', NOW).name, 'Chuyến đi Đà Lạt');
});

test('bộ lọc: "Gốc" là bỏ bộ lọc, áp cho cả video khi không chọn đoạn', () => {
  const p = sample();
  const a = setFilter(p, 'v1', 'warm', 0.5, NOW);
  assert.deepEqual(a.main[0].filter, { preset: 'warm', intensity: 0.5 });
  assert.equal(setFilter(a, 'v1', 'original', 1, NOW).main[0].filter, undefined);
  assert.deepEqual(setFilter(p, null, 'mono', 2, NOW).filter, { preset: 'mono', intensity: 1 });
});

test('chữ: thêm ở đầu phát, sửa, hiện đúng lúc, xoá', () => {
  let p = addText(sample(), 't1', 'Xin chào', 2_000, NOW);
  assert.equal(textsAt(p, 2_500).length, 1);
  assert.equal(textsAt(p, 5_500).length, 0);
  p = updateText(p, 't1', { endMs: 1_000, style: { color: '#FFD84D' } }, NOW);
  const x = textsAt(p, 2_050)[0];
  assert.equal(x.endMs, 2_100); // ít nhất 100 ms
  assert.equal(x.style?.color, '#FFD84D');
  assert.equal(x.style?.bold, true); // giữ kiểu cũ
  assert.deepEqual(validateProject(p), []);
  assert.equal((removeOverlay(p, 't1', NOW).overlays ?? []).length, 0);
});

test('nhạc nền: thay bài cũ, lặp tới hết video, có tên', () => {
  let p = setMusic(sample(), { id: 'm1', uri: 'file:///a.m4a', title: 'Bài một', durationMs: 5_000 }, NOW);
  p = setMusic(p, { id: 'm2', uri: 'file:///b.m4a', title: 'Bài hai', durationMs: 6_000 }, NOW);
  assert.equal(p.audio?.length, 1);
  assert.equal(audioMs(p, p.audio![0]), projectMs(p));
  assert.equal(metaOf(p).audioTitles?.m2, 'Bài hai');
  assert.deepEqual(validateProject(p), []);
});

test('hiển thị thời gian, dung lượng ước tính, tên mặc định', () => {
  assert.equal(formatMs(7_400), '0:07');
  assert.equal(formatMs(7_400, true), '0:07.4');
  assert.equal(formatMs(3_903_000), '1:05:03');
  assert.equal(estimateExportMb(60_000, 1080), 91);
  assert.equal(estimateExportMb(60_000, 720), 46);
  assert.equal(defaultName(new Date(2026, 11, 17, 9, 5)), 'Dự án 17/12 09:05');
});

test('dự án áp từ mẫu (phần C) chỉnh được bằng các thao tác của màn chỉnh sửa', () => {
  const tpl = handTemplates()[0];
  const media = [
    { uri: 'file:///a.jpg', kind: 'image' as const },
    { uri: 'file:///b.mp4', kind: 'video' as const, durationMs: 8_000 },
    { uri: 'file:///c.jpg', kind: 'image' as const },
  ];
  const p = applyTemplate(tpl, media, { projectId: 'tp', name: tpl.name, now: NOW }) as Project;
  assert.deepEqual(validateProject(p), []);
  assert.equal(p.canvas.aspect, tpl.aspect);
  const total = projectMs(p);
  assert.ok(total > 0);
  const first = p.main[0];
  const cut = splitAt(p, Math.round(clipMs(first) / 2), 'tp-cut', NOW);
  assert.equal(cut.main.length, p.main.length + 1);
  assert.equal(projectMs(cut), total);
  assert.deepEqual(validateProject(cut), []);
});
