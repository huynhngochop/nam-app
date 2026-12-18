import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import type {
  Project,
  StickerOverlay,
  TextOverlay,
  VideoClip,
  VideoOverlay,
} from '../apps/edit-video/src/engine/types';
import {
  emptyProject,
  normalizeProject,
  resolveFilter,
  resolveForEngine,
  validateProject,
} from '../apps/edit-video/src/engine/timeline';
import {
  activeWordIndex,
  assignVideoTracks,
  blendCode,
  captionWordRanges,
  evalOverlayLoop,
  evmaskFrameAt,
  normalizeBeauty,
  normalizeChromaKey,
  normalizeCutout,
  normalizeLayerMask,
  normalizeOverlayLoop,
  parseEvmaskHeader,
  readEvmaskIndex,
  videoOverlaySourceMs,
} from '../apps/edit-video/src/engine/layers';
import {
  BLEND_MODES,
  DEFAULT_ACTIVE_COLOR,
  DEFAULT_ACTIVE_SCALE,
  MASK_SHAPES,
  MAX_VIDEO_TRACKS,
  OVERLAY_LOOPS,
} from '../apps/edit-video/src/engine/catalog';

const video = (id: string, trimOutMs: number, extra: Partial<VideoClip> = {}): VideoClip => ({
  id,
  type: 'video',
  uri: `file:///v/${id}.mp4`,
  trimOutMs,
  ...extra,
});
const project = (extra: Partial<Project> = {}): Project => ({
  ...emptyProject('p3'),
  main: [video('a', 10000)],
  ...extra,
});
const layer = (id: string, startMs: number, endMs: number, extra: Partial<VideoOverlay> = {}): VideoOverlay => ({
  id,
  type: 'video',
  uri: `file:///v/${id}.mp4`,
  startMs,
  endMs,
  ...extra,
});
const sticker = (extra: Partial<StickerOverlay> = {}): StickerOverlay => ({
  id: 's1',
  type: 'sticker',
  uri: 'file:///s.png',
  startMs: 0,
  endMs: 2000,
  ...extra,
});
const caption = (extra: Partial<TextOverlay> = {}): TextOverlay => ({
  id: 'c1',
  type: 'text',
  text: 'xin chào các bạn',
  startMs: 0,
  endMs: 3000,
  words: [
    { text: 'xin', startMs: 0, endMs: 500 },
    { text: 'chào', startMs: 500, endMs: 1000 },
    { text: 'các', startMs: 1000, endMs: 1400 },
    { text: 'bạn', startMs: 1400, endMs: 2000 },
  ],
  ...extra,
});

const engineDir = join(__dirname, '..', 'apps', 'edit-video', 'modules', 'video-engine', 'android', 'src', 'main');
const kotlin = (name: string) =>
  readFileSync(join(engineDir, 'java', 'vn', 'namapp', 'editvideo', 'engine', name), 'utf8');

/** Dựng file .evmask theo đúng định dạng ở types.ts (little-endian). */
function evmask(w: number, h: number, frames: { t: number; fill: number }[], fps = 10): Uint8Array {
  const parts: Buffer[] = [];
  const head = Buffer.alloc(16);
  head.write('EVMK', 0, 'ascii');
  head.writeUInt16LE(1, 4);
  head.writeUInt16LE(w, 6);
  head.writeUInt16LE(h, 8);
  head.writeUInt16LE(frames.length, 10);
  head.writeFloatLE(fps, 12);
  parts.push(head);
  for (const f of frames) {
    const data = deflateSync(Buffer.alloc(w * h, f.fill));
    const fh = Buffer.alloc(8);
    fh.writeUInt32LE(f.t, 0);
    fh.writeUInt32LE(data.length, 4);
    parts.push(fh, data);
  }
  return new Uint8Array(Buffer.concat(parts));
}

test('phông xanh, tách nền, làm đẹp: điền mặc định, kẹp khoảng, bỏ khối vô nghĩa', () => {
  assert.deepEqual(normalizeChromaKey({}), { color: '#00FF00', similarity: 0.4, smoothness: 0.1, spill: 0.3 });
  assert.deepEqual(normalizeChromaKey({ color: 'xanh', similarity: 3, smoothness: -1, spill: Number.NaN }), {
    color: '#00FF00',
    similarity: 1,
    smoothness: 0,
    spill: 0.3,
  });
  assert.equal(normalizeCutout({ mask: { uri: '' } }), undefined);
  assert.deepEqual(normalizeCutout({ mask: { uri: 'file:///m.evmask' } }), {
    mask: { uri: 'file:///m.evmask' },
    background: 'transparent',
    feather: 0.3,
    invert: false,
  });
  // Nền ảnh thiếu ảnh thì lùi về trong suốt; nền màu sai màu thì đen.
  assert.equal(normalizeCutout({ mask: { uri: 'm' }, background: 'image' })!.background, 'transparent');
  assert.equal(normalizeCutout({ mask: { uri: 'm' }, background: 'color', color: 'đỏ' })!.color, '#000000');
  assert.equal(normalizeBeauty({ smooth: 0, whiten: 0 }), undefined);
  assert.deepEqual(normalizeBeauty({ smooth: 2, eyes: 0.5, track: { uri: '' } }), {
    smooth: 1,
    whiten: 0,
    slim: 0,
    eyes: 0.5,
  });
  assert.equal(normalizeBeauty({ slim: 0.4, track: { uri: 'file:///f.evface' } })!.track!.uri, 'file:///f.evface');
});

test('mặt nạ hình học và chuyển động lặp: mã lạ thì bỏ, còn lại điền mặc định', () => {
  // @ts-expect-error mã lạ từ dữ liệu cũ hoặc bản JS mới hơn
  assert.equal(normalizeLayerMask({ shape: 'hexagon' }), undefined);
  assert.deepEqual(normalizeLayerMask({ shape: 'heart' }), {
    shape: 'heart',
    center: { x: 0.5, y: 0.5 },
    size: { w: 0.6, h: 0.6 },
    rotation: 0,
    feather: 0.1,
    invert: false,
  });
  // @ts-expect-error mã lạ
  assert.equal(normalizeOverlayLoop({ type: 'dance' }), undefined);
  assert.deepEqual(normalizeOverlayLoop({ type: 'pulse' }), { type: 'pulse', speed: 1, amount: 0.5 });
  assert.deepEqual(normalizeOverlayLoop({ type: 'spin', speed: 100, amount: 7 }), {
    type: 'spin',
    speed: 10,
    amount: 1,
  });
});

test('normalizeProject đợt 3: clip, nhãn dán, phụ đề, lớp video', () => {
  const p = normalizeProject(
    project({
      main: [
        video('a', 10000, {
          chromaKey: {},
          cutout: { mask: { uri: '' } },
          beauty: { smooth: 0 },
          filter: { adjust: { sharpen: 0.5 } },
        }),
      ],
      overlays: [
        // @ts-expect-error hoà trộn lạ thì về 'normal'
        sticker({ blend: 'burn', mask: { shape: 'hexagon' }, loop: { type: 'dance' } }),
        caption({
          words: [
            { text: 'bạn', startMs: 1400, endMs: 2000 },
            { text: '', startMs: 0, endMs: 100 },
            { text: 'xin', startMs: 0.4, endMs: 500.6 },
            { text: 'hỏng', startMs: 900, endMs: 900 },
          ],
          style: { activeScale: 9, activeColor: 'vàng' },
        }),
        layer('v1', 1000, 4000, { speed: 99, volume: 5, width: -1, blend: 'screen' }),
      ],
    }),
  );
  const c = p.main[0];
  assert.deepEqual(c.chromaKey, { color: '#00FF00', similarity: 0.4, smoothness: 0.1, spill: 0.3 });
  assert.equal('cutout' in c, false);
  assert.equal('beauty' in c, false);
  const [s, t, v] = p.overlays! as [StickerOverlay, TextOverlay, VideoOverlay];
  assert.equal(s.blend, 'normal');
  assert.equal('mask' in s, false);
  assert.equal('loop' in s, false);
  assert.deepEqual(
    t.words!.map((w) => [w.text, w.startMs, w.endMs]),
    [
      ['xin', 0, 501],
      ['bạn', 1400, 2000],
    ],
  );
  assert.equal(t.style!.activeScale, 1.5);
  assert.equal('activeColor' in t.style!, false);
  assert.equal(v.kind, 'video');
  assert.equal(v.speed, 4);
  assert.equal(v.volume, 2);
  assert.equal(v.width, 0.01);
  assert.equal(v.blend, 'screen');
  assert.equal(v.trimInMs, 0);
  assert.deepEqual(v.effects, []);
  // Gọi lại cho cùng kết quả.
  assert.deepEqual(normalizeProject(p), p);
});

test('validateProject đợt 3: dự án đúng không có lỗi, dữ liệu sai bị chỉ đúng chỗ', () => {
  const ok = project({
    main: [
      video('a', 10000, {
        chromaKey: { color: '#00FF00', similarity: 0.5 },
        cutout: { mask: { uri: 'file:///m.evmask' }, background: 'blur', feather: 0.2 },
        beauty: { smooth: 0.5, whiten: 0.3, slim: 0.2, eyes: 0.2, track: { uri: 'file:///f.evface' } },
        filter: { adjust: { sharpen: 0.4, denoise: 0.2 } },
      }),
    ],
    overlays: [
      sticker({ blend: 'multiply', mask: { shape: 'star', feather: 0.2 }, loop: { type: 'swing', speed: 2 } }),
      caption({ style: { activeColor: '#FFE14D', activeScale: 1.2 } }),
      layer('v1', 0, 3000, {
        blend: 'overlay',
        mask: { shape: 'circle' },
        chromaKey: {},
        border: { color: '#FFFFFF', width: 0.02 },
        radius: 0.1,
        effects: [{ type: 'glitch' }],
        loop: { type: 'float' },
      }),
    ],
  });
  assert.deepEqual(validateProject(ok), []);

  const bad = project({
    main: [
      video('a', 10000, {
        chromaKey: { color: 'green', spill: 2 },
        cutout: { mask: { uri: '' }, background: 'image' },
        beauty: { eyes: -1, track: { uri: '' } },
        filter: { adjust: { sharpen: 1.5, denoise: -0.1 } },
      }),
    ],
    overlays: [
      // @ts-expect-error dữ liệu sai
      sticker({ blend: 'burn', mask: { shape: 'hexagon', size: { w: 0, h: 1 } }, loop: { type: 'dance', speed: 0 } }),
      caption({ words: [{ text: '', startMs: -5, endMs: -5 }], style: { activeScale: 2 } }),
      layer('v1', 0, 3000, { uri: '', speed: 9, volume: 3, trimInMs: 500, trimOutMs: 100, radius: -1 }),
    ],
  });
  const paths = validateProject(bad).map((i) => i.path);
  for (const want of [
    'main[0].chromaKey.color',
    'main[0].chromaKey.spill',
    'main[0].cutout.mask.uri',
    'main[0].cutout.imageUri',
    'main[0].beauty.eyes',
    'main[0].beauty.track.uri',
    'main[0].filter.adjust.sharpen',
    'main[0].filter.adjust.denoise',
    'overlays[0].blend',
    'overlays[0].mask.shape',
    'overlays[0].mask.size',
    'overlays[0].loop.type',
    'overlays[0].loop.speed',
    'overlays[1].words[0].text',
    'overlays[1].words[0].startMs',
    'overlays[1].words[0].endMs',
    'overlays[1].style.activeScale',
    'overlays[2].uri',
    'overlays[2].speed',
    'overlays[2].volume',
    'overlays[2].trimOutMs',
    'overlays[2].radius',
  ]) {
    assert.ok(paths.includes(want), `thiếu lỗi ${want}; có: ${paths.join(', ')}`);
  }
});

test('resolveFilter gộp làm nét, giảm nhiễu (0..1, preset không có)', () => {
  const r = resolveFilter({ preset: 'none', adjust: { sharpen: 3, denoise: -1 } });
  assert.equal(r.adjust.sharpen, 1);
  assert.equal(r.adjust.denoise, 0);
  assert.equal(resolveFilter(undefined).adjust.sharpen, 0);
});

test('chia rãnh lớp video: lớp không chồng dùng chung rãnh, quá 3 rãnh thì bỏ', () => {
  assert.deepEqual(
    assignVideoTracks([
      { startMs: 0, endMs: 1000 },
      { startMs: 500, endMs: 1500 },
      { startMs: 1000, endMs: 2000 },
      { startMs: 600, endMs: 900 },
      { startMs: 700, endMs: 800 },
      { startMs: 3000, endMs: 3000 },
    ]),
    [0, 1, 0, 2, -1, -1],
  );
  assert.equal(MAX_VIDEO_TRACKS, 3);
});

test('resolveForEngine đợt 3: lớp video có rãnh, phụ đề có vị trí chữ, nhãn dán có hoà trộn', () => {
  const r = resolveForEngine(
    project({
      overlays: [
        layer('v1', 0, 5000, { trimInMs: 200, filter: { adjust: { sharpen: 0.3 } } }),
        layer('v2', 1000, 2000, { kind: 'image', z: 10 }),
        layer('v3', 1000, 2000),
        layer('v4', 1000, 2000),
        sticker({ blend: 'screen', mask: { shape: 'circle' } }),
        caption(),
      ],
    }),
  );
  const byId = new Map(r.overlays.map((o) => [o.id, o]));
  assert.equal(byId.has('v4'), false, 'lớp thứ 4 chồng nhau phải bị bỏ (chỉ 3 rãnh)');
  assert.equal(byId.get('v1')!.track, 0);
  assert.equal(byId.get('v2')!.track, 1);
  assert.equal(byId.get('v3')!.track, 2);
  const v1 = byId.get('v1')!;
  assert.equal(v1.trimInMs, 200);
  assert.equal(v1.trimOutMs, -1);
  assert.equal(v1.width, 0.5);
  assert.equal(v1.blend, 'normal');
  assert.equal(v1.filter!.adjust.sharpen, 0.3);
  assert.equal(byId.get('v2')!.kind, 'image');
  // z cao vẽ sau cùng.
  assert.equal(r.overlays[r.overlays.length - 1].id, 'v2');
  const s = byId.get('s1')!;
  assert.equal(s.blend, 'screen');
  assert.equal(s.mask!.shape, 'circle');
  const c = byId.get('c1')!;
  assert.deepEqual(c.wordRanges, [
    [0, 3],
    [4, 8],
    [9, 12],
    [13, 16],
  ]);
  assert.equal(c.style!.activeColor, DEFAULT_ACTIVE_COLOR);
  assert.equal(c.style!.activeScale, DEFAULT_ACTIVE_SCALE);
  assert.equal(c.loop, null);
});

test('phụ đề từng chữ: chữ đang đọc và vị trí chữ trong câu', () => {
  const words = caption().words!;
  assert.equal(activeWordIndex(words, -1), -1);
  assert.equal(activeWordIndex(words, 0), 0);
  assert.equal(activeWordIndex(words, 999), 1);
  assert.equal(activeWordIndex(words, 1400), 3);
  assert.equal(activeWordIndex(words, 2000), -1);
  assert.deepEqual(
    captionWordRanges('a b a', [
      { text: 'a', startMs: 0, endMs: 1 },
      { text: 'a', startMs: 1, endMs: 2 },
      { text: 'z', startMs: 2, endMs: 3 },
    ]),
    [
      [0, 1],
      [4, 5],
      [-1, -1],
    ],
  );
});

test('chuyển động lặp: đúng biên độ, amount 0 là đứng yên, mã lạ không đổi gì', () => {
  const idle = { dx: 0, dy: 0, scale: 1, rotation: 0, alpha: 1 };
  assert.deepEqual(evalOverlayLoop(null, 500), idle);
  // @ts-expect-error mã lạ
  assert.deepEqual(evalOverlayLoop({ type: 'dance' }, 500), idle);
  for (const l of OVERLAY_LOOPS) {
    const r = evalOverlayLoop({ type: l.id, amount: 0 }, 1234);
    assert.ok(Math.abs(r.dx) < 1e-9 && Math.abs(r.dy) < 1e-9 && Math.abs(r.rotation) < 1e-9, l.id);
    assert.ok(Math.abs(r.scale - 1) < 1e-9 && Math.abs(r.alpha - 1) < 1e-9, l.id);
  }
  // Nảy cao nhất ở nửa chu kỳ: 8% khung khi amount = 1.
  assert.ok(Math.abs(evalOverlayLoop({ type: 'bounce', amount: 1 }, 500).dy + 0.08) < 1e-9);
  // Phập phồng lớn nhất ở nửa chu kỳ: +15%.
  assert.ok(Math.abs(evalOverlayLoop({ type: 'pulse', amount: 1 }, 500).scale - 1.15) < 1e-9);
  // Xoay: 720° mỗi chu kỳ ở amount 1, tốc độ 2 chu kỳ/giây.
  assert.ok(Math.abs(evalOverlayLoop({ type: 'spin', amount: 1, speed: 2 }, 125).rotation - 180) < 1e-6);
  // Nhấp nháy tắt hẳn ở nửa chu kỳ, hiện đủ ở đầu chu kỳ.
  assert.ok(evalOverlayLoop({ type: 'blink', amount: 1 }, 500).alpha < 1e-9);
  assert.equal(evalOverlayLoop({ type: 'blink', amount: 1 }, 0).alpha, 1);
});

test('lớp video: thời điểm nguồn theo cắt và tốc độ, hết đoạn thì đứng ở cuối', () => {
  const v = layer('v', 1000, 9000, { trimInMs: 2000, trimOutMs: 5000, speed: 2 });
  assert.equal(videoOverlaySourceMs(v, 0), 2000);
  assert.equal(videoOverlaySourceMs(v, 1500), 3000);
  assert.equal(videoOverlaySourceMs(v, 8000), 5000);
  assert.equal(videoOverlaySourceMs({ ...v, kind: 'image' }, 4000), 0);
});

test('.evmask: đọc đầu file, bảng khung, chọn khung theo thời gian nguồn', () => {
  const bytes = evmask(4, 3, [
    { t: 0, fill: 255 },
    { t: 100, fill: 0 },
    { t: 250, fill: 128 },
  ]);
  const h = parseEvmaskHeader(bytes)!;
  assert.deepEqual(
    { version: h.version, width: h.width, height: h.height, frames: h.frames, dataOffset: h.dataOffset },
    { version: 1, width: 4, height: 3, frames: 3, dataOffset: 16 },
  );
  assert.ok(Math.abs(h.fps - 10) < 1e-6);
  const index = readEvmaskIndex(bytes)!;
  assert.deepEqual(
    index.map((f) => f.timeMs),
    [0, 100, 250],
  );
  assert.equal(index[0].offset, 24);
  const times = index.map((f) => f.timeMs);
  assert.equal(evmaskFrameAt(times, -10), 0);
  assert.equal(evmaskFrameAt(times, 99), 0);
  assert.equal(evmaskFrameAt(times, 100), 1);
  assert.equal(evmaskFrameAt(times, 249), 1);
  assert.equal(evmaskFrameAt(times, 9999), 2);
  assert.equal(evmaskFrameAt([], 0), -1);
  // Sai chữ ký, sai phiên bản, file cụt.
  const wrong = bytes.slice();
  wrong[0] = 0x58;
  assert.equal(parseEvmaskHeader(wrong), null);
  const v2 = bytes.slice();
  v2[4] = 2;
  assert.equal(parseEvmaskHeader(v2), null);
  assert.equal(parseEvmaskHeader(bytes.slice(0, 10)), null);
  assert.equal(readEvmaskIndex(bytes.slice(0, index[1].offset))!.length, 1);
});

test('mã hoà trộn: vị trí trong BLEND_MODES, normal và mã lạ là 0', () => {
  assert.equal(blendCode('normal'), 0);
  assert.equal(blendCode('multiply'), 1);
  assert.equal(blendCode('color-dodge'), 9);
  assert.equal(blendCode(undefined), 0);
});

test('native khớp danh mục đợt 3: hoà trộn, mặt nạ, lặp, capabilities, engine 0.3.0', () => {
  const layers = kotlin('Layers.kt');
  const list = (name: string) => {
    const from = layers.indexOf(`val ${name}: List<String> = listOf(`);
    assert.ok(from >= 0, `thiếu ${name}`);
    const body = layers.slice(from, layers.indexOf(')\n', from));
    return [...body.matchAll(/"([a-z-]+)"/g)].map((m) => m[1]);
  };
  // Thứ tự là mã số trong shader: phải giống hệt catalog.
  assert.deepEqual(
    list('SUPPORTED_BLENDS'),
    BLEND_MODES.map((b) => b.id),
  );
  assert.deepEqual(
    list('SUPPORTED_MASKS'),
    MASK_SHAPES.map((m) => m.id),
  );
  assert.deepEqual(list('SUPPORTED_LOOPS').sort(), OVERLAY_LOOPS.map((l) => l.id).sort());
  for (const l of OVERLAY_LOOPS) assert.ok(layers.includes(`"${l.id}" ->`), `thiếu chuyển động lặp ${l.id}`);

  const mod = kotlin('VideoEngineModule.kt');
  assert.match(mod, /ENGINE_VERSION = "0\.3\.0"/);
  for (const flag of ['videoOverlays', 'chromaKey', 'cutout', 'beauty', 'captionWords']) {
    assert.match(mod, new RegExp(`"${flag}" to true`), `capabilities thiếu ${flag}`);
  }
  assert.match(mod, /"blendModes" to SUPPORTED_BLENDS/);
  assert.match(mod, /"maskShapes" to SUPPORTED_MASKS/);
  assert.match(mod, /"overlayLoops" to SUPPORTED_LOOPS/);

  // Shader: chuỗi """ của Kotlin hiểu $ là chèn biến; 'half' là từ khoá dành riêng của GLSL ES.
  for (const file of ['ClipEffect.kt', 'Layers.kt']) {
    const src = kotlin(file);
    const frag = src.slice(src.indexOf('FRAGMENT = """'), src.indexOf('"""', src.indexOf('FRAGMENT = """') + 14));
    assert.equal(frag.includes('$'), false, `${file}: shader có $`);
    assert.equal(/\bhalf\b/.test(frag), false, `${file}: shader dùng từ khoá half`);
  }
  const clip = kotlin('ClipEffect.kt');
  for (const u of ['uDetail', 'uKey', 'uCut', 'uMask', 'uWarp', 'uLayer']) {
    assert.ok(clip.includes(`uniform`) && clip.includes(`"${u}"`), `ClipEffect chưa gắn ${u}`);
  }
  // Mô hình đọc đủ trường đợt 3 mà resolveForEngine gửi xuống.
  const model = kotlin('Model.kt');
  for (const key of ['"chromaKey"', '"cutout"', '"beauty"', '"wordRanges"', '"track"', '"blend"', '"mask"', '"loop"']) {
    assert.ok(model.includes(key), `Model.kt chưa đọc ${key}`);
  }
});
