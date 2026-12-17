import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ImageClip, Project, VideoClip } from '../apps/edit-video/src/engine/types';
import {
  canvasSize,
  clipAt,
  clipDurationMs,
  clipStartsMs,
  defaultBitrate,
  duplicateClip,
  emptyProject,
  evalKeyframes,
  kenBurns,
  KEN_BURNS_PRESETS,
  moveClip,
  projectDurationMs,
  rectToTransform,
  removeClip,
  resolveFilter,
  resolveForEngine,
  setClipSpeed,
  sourceTimeMs,
  splitClip,
  transitionDurationMs,
  trimVideoClip,
  validateProject,
} from '../apps/edit-video/src/engine/timeline';
import { FILTER_PRESETS, TRANSITIONS } from '../apps/edit-video/src/engine/catalog';

const video = (id: string, trimOutMs: number, extra: Partial<VideoClip> = {}): VideoClip => ({
  id,
  type: 'video',
  uri: `file:///v/${id}.mp4`,
  trimOutMs,
  ...extra,
});
const image = (id: string, durationMs: number, extra: Partial<ImageClip> = {}): ImageClip => ({
  id,
  type: 'image',
  uri: `file:///i/${id}.jpg`,
  durationMs,
  ...extra,
});
const project = (...main: Project['main']): Project => ({ ...emptyProject('p1'), main });

test('độ dài clip tính cả cắt và tốc độ', () => {
  assert.equal(clipDurationMs(video('a', 4000, { trimInMs: 1000 })), 3000);
  assert.equal(clipDurationMs(video('a', 4000, { speed: 2 })), 2000);
  assert.equal(clipDurationMs(video('a', 4000, { speed: 10 })), 1000, 'tốc độ bị chặn ở 4x');
  assert.equal(clipDurationMs(image('b', 2500)), 2500);
  assert.equal(clipDurationMs(image('b', 10)), 100, 'ảnh tối thiểu 100 ms');
});

test('vị trí bắt đầu, tổng độ dài, clip tại thời điểm', () => {
  const p = project(video('a', 3000), image('b', 2000), video('c', 1000));
  assert.deepEqual(clipStartsMs(p), [0, 3000, 5000]);
  assert.equal(projectDurationMs(p), 6000);
  assert.equal(clipAt(p, 3000)?.clip.id, 'b', 'đúng ranh giới thì là clip sau');
  assert.equal(clipAt(p, 2999)?.clip.id, 'a');
  assert.equal(clipAt(p, 99999)?.offsetMs, 1000, 'quá cuối thì kẹp vào clip cuối');
  assert.equal(sourceTimeMs(video('a', 9000, { trimInMs: 500, speed: 2 }), 1000), 2500);
});

test('chuyển cảnh không dài quá nửa clip hai bên', () => {
  const p = project(video('a', 600, { transitionOut: { type: 'fade', durationMs: 1000 } }), image('b', 3000));
  assert.equal(transitionDurationMs(p, 0), 300);
  assert.equal(transitionDurationMs(p, 1), 0, 'clip cuối không có chuyển cảnh ra');
  const none = project(video('a', 4000, { transitionOut: { type: 'none' } }), image('b', 3000));
  assert.equal(transitionDurationMs(none, 0), 0);
});

test('tách clip video giữ đúng đoạn nguồn và chuyển cảnh', () => {
  const p = project(video('a', 4000, { trimInMs: 1000, speed: 2, transitionOut: { type: 'fade' } }), image('b', 1000));
  const s = splitClip(p, 'a', 500, 'a2');
  assert.equal(s.main.length, 3);
  const [a, a2] = s.main as VideoClip[];
  assert.equal(a.trimOutMs, 2000);
  assert.equal(a2.trimInMs, 2000);
  assert.equal(a2.trimOutMs, 4000);
  assert.equal(a.transitionOut, undefined);
  assert.equal(a2.transitionOut?.type, 'fade');
  assert.equal(projectDurationMs(s), projectDurationMs(p), 'tách không đổi tổng độ dài');
  assert.equal(splitClip(p, 'a', 50, 'x'), p, 'phần quá ngắn thì không tách');
});

test('tách ảnh có chuyển động giữ liền mạch', () => {
  const p = project(image('a', 2000, { motion: kenBurns('zoom-in', 2000) }));
  const s = splitClip(p, 'a', 1000, 'a2');
  const [a, b] = s.main as ImageClip[];
  assert.equal(a.durationMs + b.durationMs, 2000);
  const endA = evalKeyframes(a.motion!.keyframes, 1000);
  const startB = evalKeyframes(b.motion!.keyframes, 0);
  assert.ok(Math.abs(endA.scale - startB.scale) < 1e-9);
});

test('cắt, đổi tốc độ, di chuyển, xoá, nhân đôi', () => {
  const p = project(video('a', 4000), image('b', 1000));
  const t = trimVideoClip(p, 'a', { inMs: -50, outMs: 99999 }, 5000);
  assert.deepEqual([(t.main[0] as VideoClip).trimInMs, (t.main[0] as VideoClip).trimOutMs], [0, 5000]);
  const t2 = trimVideoClip(p, 'a', { inMs: 3990 }, 5000);
  assert.ok((t2.main[0] as VideoClip).trimOutMs - (t2.main[0] as VideoClip).trimInMs! >= 100);
  assert.equal((setClipSpeed(p, 'a', 0.1).main[0] as VideoClip).speed, 0.25);
  assert.deepEqual(
    moveClip(p, 0, 1).main.map((c) => c.id),
    ['b', 'a'],
  );
  assert.deepEqual(
    removeClip(p, 'a').main.map((c) => c.id),
    ['b'],
  );
  assert.deepEqual(
    duplicateClip(p, 'b', 'b2').main.map((c) => c.id),
    ['a', 'b', 'b2'],
  );
  assert.equal(p.main.length, 2, 'không sửa dự án gốc');
});

test('Ken Burns: mọi kiểu đều có 2 keyframe và lướt không lộ mép', () => {
  for (const preset of KEN_BURNS_PRESETS) {
    const m = kenBurns(preset, 3000, 1);
    assert.equal(m.keyframes.length, 2, preset);
    for (const k of m.keyframes) {
      const s = k.scale ?? 1;
      // Ở 'cover' clip phủ ít nhất cả khung; phần thừa mỗi bên = (s - 1) / 2.
      assert.ok(Math.abs(k.x ?? 0) <= (s - 1) / 2 + 1e-9, `${preset} x`);
      assert.ok(Math.abs(k.y ?? 0) <= (s - 1) / 2 + 1e-9, `${preset} y`);
    }
  }
  const mid = evalKeyframes(kenBurns('zoom-in', 1000, 0.5).keyframes, 500);
  assert.ok(mid.scale > 1 && mid.scale < 1.15);
});

test('rectToTransform đưa tâm vùng chọn vào giữa khung', () => {
  // Ảnh ngang 4:3 trên khung dọc 9:16: ở scale 1 thấy hết chiều cao, một phần chiều ngang.
  const src = 4 / 3;
  const canvas = 9 / 16;
  const full = rectToTransform({ x: (1 - canvas / src) / 2, y: 0, w: canvas / src, h: 1 }, src, canvas);
  assert.ok(Math.abs(full.scale - 1) < 1e-9);
  assert.ok(Math.abs(full.x) < 1e-9 && Math.abs(full.y) < 1e-9);
  const left = rectToTransform({ x: 0, y: 0.25, w: canvas / src / 2, h: 0.5 }, src, canvas);
  assert.ok(Math.abs(left.scale - 2) < 1e-9);
  assert.ok(left.x > 0, 'vùng bên trái thì ảnh dịch sang phải');
});

test('kích thước khung luôn chẵn, bitrate trong khoảng', () => {
  assert.deepEqual(canvasSize('9:16', '1080p'), { width: 1080, height: 1920 });
  assert.deepEqual(canvasSize('16:9', '720p'), { width: 1280, height: 720 });
  assert.deepEqual(canvasSize('4:5', '1080p'), { width: 1080, height: 1350 });
  for (const a of ['9:16', '16:9', '1:1', '4:5', '3:4', '4:3'] as const) {
    const s = canvasSize(a, '480p');
    assert.equal(s.width % 2, 0);
    assert.equal(s.height % 2, 0);
  }
  const b = defaultBitrate(1080, 1920, 30);
  assert.ok(b >= 1_000_000 && b <= 40_000_000);
  assert.ok(defaultBitrate(1080, 1920, 30, 'hevc') < b);
});

test('bộ lọc: preset nhân cường độ, cộng chỉnh thêm, kẹp giá trị', () => {
  const warm = FILTER_PRESETS.find((f) => f.id === 'warm')!;
  const r = resolveFilter({ preset: 'warm', intensity: 0.5, adjust: { brightness: 5 } });
  assert.equal(r.adjust.temperature, (warm.adjust.temperature ?? 0) * 0.5);
  assert.equal(r.adjust.brightness, 1);
  assert.equal(resolveFilter({ adjust: { hue: 999, vignette: -1 } }).adjust.hue, 180);
  assert.equal(resolveFilter({ adjust: { vignette: -1 } }).adjust.vignette, 0);
  assert.equal(new Set(FILTER_PRESETS.map((f) => f.id)).size, FILTER_PRESETS.length, 'không trùng mã');
  assert.equal(new Set(TRANSITIONS.map((t) => t.id)).size, TRANSITIONS.length, 'không trùng mã');
});

test('kiểm tra dự án bắt lỗi hay gặp', () => {
  assert.deepEqual(validateProject(project(video('a', 1000))), []);
  const bad = validateProject({
    ...project(video('a', 1000, { trimInMs: 2000 }), image('a', 0)),
    overlays: [{ id: 't', type: 'text', text: 'x', startMs: 500, endMs: 100 }],
  });
  const paths = bad.map((i) => i.path);
  assert.ok(paths.includes('main[0].trimOutMs'));
  assert.ok(paths.includes('main[1].id'));
  assert.ok(paths.includes('main[1].durationMs'));
  assert.ok(paths.includes('overlays[0]'));
  assert.ok(validateProject(emptyProject('x')).some((i) => i.path === 'main'));
});

test('resolveForEngine điền mặc định và tính sẵn thời điểm', () => {
  const p: Project = {
    ...project(
      video('a', 2000, { transitionOut: { type: 'slide-left', durationMs: 400 }, filter: { preset: 'mono' } }),
      image('b', 3000, { motion: kenBurns('zoom-out', 3000) }),
    ),
    overlays: [
      { id: 't2', type: 'text', text: 'trên', startMs: 0, endMs: 99999, z: 2 },
      { id: 't1', type: 'text', text: 'dưới', startMs: 1000, endMs: 2000, z: 1 },
      { id: 'gone', type: 'text', text: 'sau cuối', startMs: 6000, endMs: 7000 },
    ],
    audio: [{ id: 'm', uri: 'file:///m.m4a', startMs: 1000, trimOutMs: 60000, loop: true, fadeOutMs: 800 }],
  };
  const r = resolveForEngine(p);
  assert.equal(r.durationMs, 5000);
  assert.equal(r.main[1].startMs, 2000);
  assert.deepEqual(r.main[0].transitionOut, { type: 'slide-left', durationMs: 400 });
  assert.deepEqual(r.main[1].transitionIn, { type: 'slide-left', durationMs: 400 });
  assert.equal(r.main[0].transitionIn, null);
  assert.equal(r.main[0].keyframes.length, 1, 'clip tĩnh vẫn có 1 keyframe');
  assert.equal(r.main[1].keyframes.length, 2);
  assert.equal(r.main[1].volume, 0, 'ảnh không có tiếng');
  assert.equal(r.main[0].filter?.adjust.saturation, -1);
  assert.deepEqual(
    r.overlays.map((o) => o.id),
    ['t1', 't2'],
    'bỏ lớp sau cuối video, xếp theo z',
  );
  assert.equal(r.overlays[1].endMs, 5000);
  assert.equal(r.audio[0].durationMs, 4000, 'nhạc lặp tới hết video');
  assert.equal(r.background.type, 'color');
  assert.ok(JSON.parse(JSON.stringify(r)), 'gửi được qua JSON');
});
