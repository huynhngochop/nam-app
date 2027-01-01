import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ImageClip, Project, StickerOverlay, TextOverlay, VideoClip } from '../apps/edit-video/src/engine/types';
import {
  activeEffectsAt,
  clipAnimationWindow,
  emptyProject,
  evalOverlayMotion,
  MAX_ACTIVE_TIMED_EFFECTS,
  normalizeEffect,
  normalizeProject,
  resolveForEngine,
  validateProject,
} from '../apps/edit-video/src/engine/timeline';
import {
  CLIP_ANIMATIONS,
  DEFAULT_CLIP_ANIMATION_MS,
  DEFAULT_EFFECT_INTENSITY,
  VIDEO_EFFECTS,
} from '../apps/edit-video/src/engine/catalog';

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
const project = (...main: Project['main']): Project => ({ ...emptyProject('p2'), main });
const text = (extra: Partial<TextOverlay> = {}): TextOverlay => ({
  id: 't1',
  type: 'text',
  text: 'Xin chào',
  startMs: 1000,
  endMs: 3000,
  ...extra,
});

const engineDir = join(__dirname, '..', 'apps', 'edit-video', 'modules', 'video-engine', 'android', 'src', 'main');
const kotlin = (name: string) =>
  readFileSync(join(engineDir, 'java', 'vn', 'namapp', 'editvideo', 'engine', name), 'utf8');

test('normalizeEffect điền độ mạnh 0.6, tốc độ 1 và kẹp giá trị', () => {
  assert.deepEqual(normalizeEffect({ type: 'glitch' }), {
    type: 'glitch',
    intensity: DEFAULT_EFFECT_INTENSITY,
    speed: 1,
  });
  assert.deepEqual(normalizeEffect({ type: 'blur', intensity: 3, speed: 10 }), {
    type: 'blur',
    intensity: 1,
    speed: 4,
  });
  assert.deepEqual(normalizeEffect({ type: 'blur', intensity: -1, speed: 0 }), {
    type: 'blur',
    intensity: 0,
    speed: 0.25,
  });
  assert.equal(normalizeEffect({ type: 'blur', intensity: Number.NaN }).intensity, DEFAULT_EFFECT_INTENSITY);
});

test('clipAnimationWindow: mặc định 500 ms, không quá nửa clip, none/mã lạ là 0', () => {
  assert.deepEqual(clipAnimationWindow(image('a', 4000, { animationIn: { type: 'fade' } })), {
    inMs: DEFAULT_CLIP_ANIMATION_MS,
    outMs: 0,
  });
  assert.deepEqual(
    clipAnimationWindow(
      image('a', 600, { animationIn: { type: 'zoom-in', durationMs: 2000 }, animationOut: { type: 'spin' } }),
    ),
    { inMs: 300, outMs: 300 },
  );
  assert.deepEqual(clipAnimationWindow(video('v', 4000, { speed: 2, animationOut: { type: 'slide-left' } })), {
    inMs: 0,
    outMs: 500,
  });
  assert.deepEqual(clipAnimationWindow(image('a', 4000, { animationIn: { type: 'none' } }), 4000), {
    inMs: 0,
    outMs: 0,
  });
  const bad = image('a', 4000, { animationIn: { type: 'lộn' as never } });
  assert.equal(clipAnimationWindow(bad).inMs, 0);
  assert.equal(clipAnimationWindow(image('a', 4000, { animationIn: { type: 'fade' } }), 400).inMs, 200);
});

test('evalOverlayMotion cộng vị trí, nhân phóng, cộng xoay theo thời gian lớp', () => {
  const o = text({
    position: { x: 0.3, y: 0.6 },
    scale: 2,
    rotation: 10,
    motion: {
      keyframes: [
        { atMs: 1000, x: 0.2, scale: 2, rotation: 90, easing: 'linear' },
        { atMs: 0, x: 0, y: 0, scale: 1, rotation: 0, easing: 'linear' },
      ],
    },
  });
  const start = evalOverlayMotion(o, 1000);
  assert.deepEqual(start, { x: 0.3, y: 0.6, scale: 2, rotation: 10 });
  const mid = evalOverlayMotion(o, 1500);
  assert.ok(Math.abs(mid.x - 0.4) < 1e-9);
  assert.equal(mid.y, 0.6);
  assert.ok(Math.abs(mid.scale - 3) < 1e-9);
  assert.ok(Math.abs(mid.rotation - 55) < 1e-9);
  const after = evalOverlayMotion(o, 9000);
  assert.ok(Math.abs(after.x - 0.5) < 1e-9);
  assert.equal(after.scale, 4);
  const still: StickerOverlay = { id: 's', type: 'sticker', uri: 'file:///s.png', startMs: 0, endMs: 1000 };
  assert.deepEqual(evalOverlayMotion(still, 500), { x: 0.5, y: 0.5, scale: 1, rotation: 0 });
});

test('activeEffectsAt: theo startMs, nửa mở, tối đa 3', () => {
  const p: Project = {
    ...project(image('a', 10_000)),
    effects: [
      { id: 'e4', type: 'grain', startMs: 3000, endMs: 9000 },
      { id: 'e1', type: 'shake', startMs: 0, endMs: 5000 },
      { id: 'e2', type: 'vhs', startMs: 1000, endMs: 5000 },
      { id: 'e3', type: 'invert', startMs: 2000, endMs: 4000 },
    ],
  };
  assert.deepEqual(
    activeEffectsAt(p, 3500).map((e) => e.id),
    ['e1', 'e2', 'e3'],
  );
  assert.equal(activeEffectsAt(p, 3500).length, MAX_ACTIVE_TIMED_EFFECTS);
  assert.deepEqual(
    activeEffectsAt(p, 4000).map((e) => e.id),
    ['e1', 'e2', 'e4'],
    'endMs không gồm',
  );
  assert.deepEqual(activeEffectsAt(p, 9000), []);
  assert.deepEqual(activeEffectsAt(project(image('a', 1000)), 0), []);
});

test('normalizeProject điền mặc định đợt 2, bỏ mã lạ, không sửa dự án gốc', () => {
  const p: Project = {
    ...project(
      image('a', 800, {
        effects: [
          { type: 'blur' },
          { type: 'không-có' as never },
          { type: 'neon', intensity: 0.2 },
          { type: 'grain' },
          { type: 'vhs' },
        ],
        animationIn: { type: 'zoom-in', durationMs: 5000 },
        animationOut: { type: 'none' },
      }),
      video('b', 2000, { flipH: true }),
    ),
    overlays: [
      text({ motion: { keyframes: [] } }),
      text({ id: 't2', motion: { keyframes: [{ atMs: 500 }, { atMs: 0 }] } }),
    ],
    effects: [
      { id: 'x', type: 'strobe', startMs: 500.4, endMs: 900 },
      { id: 'y', type: 'rainbow', startMs: 900, endMs: 900 },
      { id: 'z', type: 'lạ' as never, startMs: 0, endMs: 100 },
      { id: 'w', type: 'light-leak', startMs: 0, endMs: 100, speed: 9 },
    ],
  };
  const before = JSON.stringify(p);
  const n = normalizeProject(p);
  assert.equal(JSON.stringify(p), before, 'không sửa tại chỗ');
  const a = n.main[0];
  assert.deepEqual(a.effects, [
    { type: 'blur', intensity: 0.6, speed: 1 },
    { type: 'neon', intensity: 0.2, speed: 1 },
    { type: 'grain', intensity: 0.6, speed: 1 },
  ]);
  assert.deepEqual(a.animationIn, { type: 'zoom-in', durationMs: 400 });
  assert.equal('animationOut' in a, false);
  assert.equal(a.flipH, false);
  assert.equal(n.main[1].flipH, true);
  assert.deepEqual(n.main[1].effects, []);
  assert.equal('motion' in n.overlays![0], false, 'motion rỗng thì bỏ');
  assert.deepEqual(
    n.overlays![1].motion!.keyframes.map((k) => k.atMs),
    [0, 500],
  );
  assert.deepEqual(
    n.effects!.map((e) => [e.id, e.startMs, e.endMs, e.speed]),
    [
      ['w', 0, 100, 4],
      ['x', 500, 900, 1],
    ],
  );
  assert.deepEqual(normalizeProject(n), n, 'gọi lại cho cùng kết quả');
});

test('validateProject bắt lỗi hiệu ứng, hoạt ảnh, rãnh hiệu ứng, chuyển động lớp', () => {
  const ok: Project = {
    ...project(
      image('a', 2000, {
        effects: [{ type: 'blur' }, { type: 'mirror', intensity: 1, speed: 0.25 }],
        animationIn: { type: 'bounce' },
        flipV: true,
      }),
    ),
    overlays: [text({ motion: { keyframes: [{ atMs: 0 }, { atMs: 1500, x: 0.1 }] } })],
    effects: [{ id: 'e', type: 'old-film', startMs: 0, endMs: 1000 }],
  };
  assert.deepEqual(validateProject(ok), []);

  const bad: Project = {
    ...project(
      image('a', 2000, {
        effects: [
          { type: 'blur' },
          { type: 'toon' },
          { type: 'sketch', intensity: 1.5 },
          { type: 'nope' as never, speed: 8 },
        ],
        animationOut: { type: 'teleport' as never, durationMs: -5 },
      }),
    ),
    overlays: [text({ motion: { keyframes: [{ atMs: -10 }] } })],
    effects: [
      { id: 'e', type: 'grain', startMs: 500, endMs: 500 },
      { id: 'e', type: 'grain', startMs: -1, endMs: 100 },
      { id: '', type: 'grain', startMs: 0, endMs: 100, intensity: -0.1 },
    ],
  };
  const paths = validateProject(bad).map((i) => i.path);
  for (const want of [
    'main[0].effects',
    'main[0].effects[2].intensity',
    'main[0].effects[3].type',
    'main[0].effects[3].speed',
    'main[0].animationOut.type',
    'main[0].animationOut.durationMs',
    'overlays[0].motion.keyframes[0].atMs',
    'effects[0].endMs',
    'effects[1].id',
    'effects[1].startMs',
    'effects[2].id',
    'effects[2].intensity',
  ]) {
    assert.ok(paths.includes(want), `thiếu lỗi ${want}: ${paths.join(', ')}`);
  }
});

test('resolveForEngine gửi xuống native đủ trường đợt 2', () => {
  const p: Project = {
    ...project(
      image('a', 3000, {
        flipH: true,
        effects: [{ type: 'rgb-split', intensity: 0.9 }],
        animationIn: { type: 'slide-up' },
        animationOut: { type: 'fade', durationMs: 4000 },
      }),
      video('b', 2000),
    ),
    overlays: [
      text({
        startMs: 500,
        motion: { keyframes: [{ atMs: 400, scale: 2 }, { atMs: 0 }] },
      }),
      { id: 's', type: 'sticker', uri: 'file:///s.png', startMs: 0, endMs: 1000 },
    ],
    effects: [
      { id: 'late', type: 'vhs', startMs: 4000, endMs: 9000 },
      { id: 'gone', type: 'grain', startMs: 6000, endMs: 7000 },
      { id: 'early', type: 'shake', startMs: 0, endMs: 100, speed: 2 },
    ],
  };
  const r = resolveForEngine(p);
  const [a, b] = r.main;
  assert.equal(a.flipH, true);
  assert.equal(a.flipV, false);
  assert.deepEqual(a.effects, [{ type: 'rgb-split', intensity: 0.9, speed: 1 }]);
  assert.deepEqual(a.animationIn, { type: 'slide-up', durationMs: 500 });
  assert.deepEqual(a.animationOut, { type: 'fade', durationMs: 1500 }, 'giới hạn ở nửa clip');
  assert.deepEqual(b.effects, []);
  assert.equal(b.animationIn, null);
  assert.equal(b.animationOut, null);

  const [t, s] = r.overlays;
  assert.equal('motion' in t, false, 'motion đổi thành keyframes');
  assert.deepEqual(t.keyframes, [
    { scale: 1, x: 0, y: 0, rotation: 0, atMs: 0, easing: 'ease-in-out' },
    { scale: 2, x: 0, y: 0, rotation: 0, atMs: 400, easing: 'ease-in-out' },
  ]);
  assert.deepEqual(s.keyframes, []);

  assert.equal(r.durationMs, 5000);
  assert.deepEqual(r.effects, [
    { id: 'early', type: 'shake', intensity: 0.6, speed: 2, startMs: 0, endMs: 100 },
    { id: 'late', type: 'vhs', intensity: 0.6, speed: 1, startMs: 4000, endMs: 5000 },
  ]);
});

test('dự án cũ (không có trường đợt 2) vẫn hợp lệ và có mặc định', () => {
  const r = resolveForEngine(project(video('a', 1000), image('b', 1000)));
  assert.deepEqual(r.effects, []);
  for (const c of r.main) {
    assert.equal(c.flipH, false);
    assert.deepEqual(c.effects, []);
    assert.equal(c.animationIn, null);
  }
});

test('native khớp danh mục: đủ 57 hiệu ứng, 12 hoạt ảnh, shader vẽ mọi mã', () => {
  const clip = kotlin('ClipEffect.kt');
  const codes = clip.slice(clip.indexOf('EFFECT_CODES = linkedMapOf('));
  const nativeEffects = [...codes.slice(0, codes.indexOf(')\n')).matchAll(/"([a-z0-9-]+)" to (\d+)f/g)];
  assert.deepEqual(nativeEffects.map((m) => m[1]).sort(), VIDEO_EFFECTS.map((e) => e.id).sort());
  assert.equal(VIDEO_EFFECTS.length, 57);
  // Mỗi mã số phải có nhánh trong shader (isFx(f|h, N.0)).
  for (const m of nativeEffects) {
    assert.ok(new RegExp(`isFx\\([fh], ${m[2]}\\.0\\)`).test(clip), `shader thiếu hiệu ứng ${m[1]} (${m[2]})`);
  }
  // Mã từ 23 trở đi chỉ được biên dịch khi dùng: phải có khối #ifdef FXn, và các #ifdef/#if đóng đủ #endif.
  for (const m of nativeEffects) {
    if (Number(m[2]) >= 23) assert.ok(clip.includes(`FX${m[2]}`), `thiếu #ifdef FX${m[2]}`);
  }
  const opens = (clip.match(/^#if(def)? /gm) ?? []).length;
  assert.equal(opens, (clip.match(/^#endif$/gm) ?? []).length);
  const anims = clip.slice(clip.indexOf('SUPPORTED_CLIP_ANIMATIONS'));
  const nativeAnims = [...anims.slice(0, anims.indexOf(')\n')).matchAll(/"([a-z-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(nativeAnims.sort(), CLIP_ANIMATIONS.map((a) => a.id).sort());
  for (const a of CLIP_ANIMATIONS) {
    if (a.id !== 'none') assert.ok(clip.includes(`"${a.id}" ->`), `thiếu hoạt ảnh ${a.id} trong applyAnimation`);
  }
  // Chuỗi """ của Kotlin hiểu $ là chèn biến: shader không được có $.
  const frag = clip.slice(clip.indexOf('FRAGMENT = """'), clip.indexOf('"""\n  }\n}'));
  assert.equal(frag.includes('$'), false);
  assert.ok(clip.includes('program.bindAttributesAndUniforms()'), 'phải gắn uniform trước khi vẽ');

  const mod = kotlin('VideoEngineModule.kt');
  // Đợt 3 nâng lên 0.3.0: chỉ cần từ 0.2 trở lên (có hiệu ứng đợt 2).
  assert.match(mod, /ENGINE_VERSION = "0\.([2-9]|[1-9]\d)\.\d+"/);
  assert.match(mod, /"effects" to SUPPORTED_EFFECTS/);
  assert.match(mod, /"clipAnimations" to SUPPORTED_CLIP_ANIMATIONS/);
  assert.match(mod, /"overlayMotion" to true/);
});
