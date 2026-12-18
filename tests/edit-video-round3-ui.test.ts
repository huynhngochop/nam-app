import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addClips, makeClip, newProject, projectMs } from '../apps/edit-video/src/editor/ops';
import { metaOf, type Project } from '../apps/edit-video/src/editor/model';
import type { TextOverlay, VideoOverlay } from '../apps/edit-video/src/engine/types';
import {
  addImageSticker,
  addVideoLayer,
  addVoiceAudio,
  beautyNeedsTrack,
  captionOverlays,
  clearBeauty,
  clearCaptions,
  clearCutout,
  insertCaptions,
  layerAspect,
  layerOf,
  normalizeHex,
  normalizeMask,
  setBeauty,
  setBeautyTrack,
  setChromaKey,
  setCutoutMask,
  setLayerBlend,
  setLayerMask,
  setLook,
  setOverlayLoop,
  trimVideoLayer,
  updateCaptionText,
  updateCutout,
  updateVideoLayer,
  type LayerRef,
} from '../apps/edit-video/src/editor/ops-round3';
import { toFraction } from '../apps/edit-video/src/editor/round3-bridge';
import { FONT_CATALOG, FONT_CATEGORIES, NEW_FONT_IDS, NEW_FONT_LICENSES } from '../apps/edit-video/src/resources/fonts';
import { LOOKS, LOOK_GROUPS, lookIdFromUri } from '../apps/edit-video/src/resources/looks';
import {
  LOOP_PRESETS,
  VECTOR_STICKERS,
  VECTOR_STICKER_GROUPS,
  defaultLoop,
} from '../apps/edit-video/src/resources/stickers';

const NOW = 1_700_000_000_000;
const LATER = NOW + 1000;

function sample(): Project {
  const p = newProject('p1', 'Thử', NOW);
  return addClips(
    p,
    [
      makeClip('v1', { uri: 'file:///v1.mp4', kind: 'video', durationMs: 10_000 }),
      makeClip('i1', { uri: 'file:///i1.jpg', kind: 'image', durationMs: null }),
    ],
    NOW,
  );
}

const unique = (xs: readonly string[]) => new Set(xs).size === xs.length;

/* ------------------------------------------------------------------ Danh mục tài nguyên */

test('40 phông tiếng Việt, mã không trùng, phông mới có giấy phép OFL', () => {
  assert.equal(FONT_CATALOG.length, 40);
  assert.ok(unique(FONT_CATALOG.map((f) => f.id)));
  const cats = new Set(FONT_CATEGORIES.map((c) => c.id));
  for (const f of FONT_CATALOG) assert.ok(cats.has(f.category), f.id);
  assert.equal(NEW_FONT_IDS.length, 28);
  assert.equal(NEW_FONT_LICENSES.length, 28);
  for (const l of NEW_FONT_LICENSES) {
    assert.equal(l.license, 'OFL-1.1');
    assert.match(l.copyright, /^Copyright /, l.id);
    assert.equal(l.file, `assets/fonts/${l.id}.ttf`);
  }
  // Mỗi nhóm có ít nhất 3 phông để bộ chọn không trống.
  for (const c of FONT_CATEGORIES) assert.ok(FONT_CATALOG.filter((f) => f.category === c.id).length >= 3, c.id);
});

test('40 bộ lọc phim, mã không trùng, đủ 6 nhóm, nhận lại mã từ URI', () => {
  assert.equal(LOOKS.length, 40);
  assert.ok(unique(LOOKS.map((l) => l.id)));
  assert.ok(unique(LOOKS.map((l) => l.name)));
  for (const g of LOOK_GROUPS)
    assert.ok(
      LOOKS.some((l) => l.group === g.id),
      g.id,
    );
  for (const l of LOOKS) for (const c of l.swatch) assert.match(c, /^#[0-9A-F]{6}$/);
  assert.equal(lookIdFromUri('file:///data/luts/film-portra.png'), 'film-portra');
  assert.equal(lookIdFromUri('file:///x/ExponentAsset-abc123.png', { 'warm-honey': 'abc123' }), 'warm-honey');
  assert.equal(lookIdFromUri('file:///x/other.png'), undefined);
});

test('120 nhãn dán vector (8 nhóm × 15), mã không trùng; 8 kiểu chuyển động lặp', () => {
  assert.equal(VECTOR_STICKERS.length, 120);
  assert.ok(unique(VECTOR_STICKERS.map((s) => s.id)));
  for (const g of VECTOR_STICKER_GROUPS) assert.equal(VECTOR_STICKERS.filter((s) => s.group === g.id).length, 15);
  for (const s of VECTOR_STICKERS) assert.ok(s.parts.length > 0, s.id);
  assert.equal(LOOP_PRESETS.length, 8);
  assert.ok(unique(LOOP_PRESETS.map((l) => l.type)));
});

/* ------------------------------------------------------------------ Lớp video chồng */

test('thêm lớp video tại đầu phát, ghi độ dài nguồn và tỉ lệ', () => {
  const p = sample();
  const q = addVideoLayer(
    p,
    'L1',
    { uri: 'file:///pip.mp4', kind: 'video', durationMs: 4000, width: 1080, height: 1920 },
    2000,
    LATER,
  );
  const l = q.overlays?.find((o) => o.id === 'L1') as VideoOverlay;
  assert.equal(l.type, 'video');
  assert.equal(l.startMs, 2000);
  assert.equal(l.endMs, 6000);
  assert.equal(l.trimOutMs, 4000);
  assert.equal(metaOf(q).sources?.['file:///pip.mp4'], 4000);
  assert.equal(layerAspect(q, l), 0.563);
  assert.equal(q.updatedAt, LATER);
  // Chưa có đoạn chính thì không thêm.
  const empty = newProject('e', 'E', NOW);
  assert.equal(addVideoLayer(empty, 'x', { uri: 'file:///a.mp4', kind: 'video', durationMs: 1000 }, 0, LATER), empty);
  // Ảnh: 3 giây, không có điểm cắt.
  const img = addVideoLayer(p, 'L2', { uri: 'file:///a.png', kind: 'image', durationMs: null }, 0, LATER);
  const li = img.overlays?.[0] as VideoOverlay;
  assert.equal(li.kind, 'image');
  assert.equal(li.trimOutMs, undefined);
  assert.equal(trimVideoLayer(img, 'L2', 0, 500, LATER), img);
});

test('sửa lớp video: kẹp giới hạn, bỏ giá trị mặc định, không đổi thì trả lại dự án cũ', () => {
  const p = addVideoLayer(sample(), 'L', { uri: 'file:///pip.mp4', kind: 'video', durationMs: 4000 }, 0, NOW);
  const q = updateVideoLayer(
    p,
    'L',
    { opacity: 1.5, volume: 9, speed: 10, radius: 3, border: { color: 'f00', width: 1 }, flipH: true },
    LATER,
  );
  const l = q.overlays?.[0] as VideoOverlay;
  assert.equal(l.opacity, undefined);
  assert.equal(l.volume, 2);
  assert.equal(l.speed, 4);
  assert.equal(l.radius, 0.5);
  assert.deepEqual(l.border, { color: '#FF0000', width: 0.1 });
  assert.equal(l.flipH, true);
  const back = updateVideoLayer(q, 'L', { border: { color: '#fff', width: 0 }, radius: 0, flipH: false }, LATER);
  const b = back.overlays?.[0] as VideoOverlay;
  assert.equal(b.border, undefined);
  assert.equal(b.radius, undefined);
  assert.equal(b.flipH, undefined);
  assert.equal(updateVideoLayer(back, 'L', { volume: 2 }, LATER + 1), back);
});

test('cắt lớp video theo thời gian nguồn, độ dài theo tốc độ', () => {
  let p = addVideoLayer(sample(), 'L', { uri: 'file:///pip.mp4', kind: 'video', durationMs: 8000 }, 0, NOW);
  p = updateVideoLayer(p, 'L', { speed: 2 }, NOW);
  const q = trimVideoLayer(p, 'L', 1000, 5000, LATER);
  const l = q.overlays?.[0] as VideoOverlay;
  assert.equal(l.trimInMs, 1000);
  assert.equal(l.trimOutMs, 5000);
  assert.equal(l.endMs - l.startMs, 2000);
  // Kẹp trong độ dài file gốc.
  const r = trimVideoLayer(p, 'L', -50, 99_999, LATER).overlays?.[0] as VideoOverlay;
  assert.equal(r.trimInMs, 0);
  assert.equal(r.trimOutMs, 8000);
});

test('hoà trộn và mặt nạ cho lớp video và nhãn dán ảnh; lớp chữ bỏ qua', () => {
  let p = addVideoLayer(sample(), 'L', { uri: 'file:///pip.mp4', kind: 'video', durationMs: 4000 }, 0, NOW);
  p = addImageSticker(p, 'S', 'file:///s.png', 0, 0.3, NOW);
  p = setLayerBlend(p, 'L', 'screen', LATER);
  p = setLayerBlend(p, 'S', 'multiply', LATER);
  assert.equal((p.overlays?.find((o) => o.id === 'L') as VideoOverlay).blend, 'screen');
  assert.equal(p.overlays?.find((o) => o.id === 'S')?.type, 'sticker');
  const normal = setLayerBlend(p, 'L', 'normal', LATER);
  assert.equal((normal.overlays?.find((o) => o.id === 'L') as VideoOverlay).blend, undefined);

  const m = setLayerMask(p, 'L', { shape: 'heart', rotation: 270, feather: 3 }, LATER);
  const mask = (m.overlays?.find((o) => o.id === 'L') as VideoOverlay).mask;
  assert.equal(mask?.shape, 'heart');
  assert.equal(mask?.rotation, -90);
  assert.equal(mask?.feather, 1);
  // Đổi hình giữ tâm và cỡ.
  const moved = setLayerMask(m, 'L', { center: { x: 0.2, y: 0.8 } }, LATER);
  const m2 = setLayerMask(moved, 'L', { shape: 'star' }, LATER);
  assert.deepEqual((m2.overlays?.find((o) => o.id === 'L') as VideoOverlay).mask?.center, { x: 0.2, y: 0.8 });
  const cleared = setLayerMask(m2, 'L', null, LATER);
  assert.equal((cleared.overlays?.find((o) => o.id === 'L') as VideoOverlay).mask, undefined);
  assert.deepEqual(normalizeMask({ shape: 'circle', center: { x: 2, y: -1 }, size: { w: 0, h: 9 } }).center, {
    x: 1,
    y: 0,
  });
});

/* ------------------------------------------------------------------ Phông xanh, tách nền, làm đẹp */

const CLIP: LayerRef = { kind: 'clip', id: 'v1' };

test('phông xanh: bật mặc định, gộp, chuẩn hoá màu, tắt; áp được cho lớp video', () => {
  const p = sample();
  const on = setChromaKey(p, CLIP, {}, LATER);
  assert.deepEqual(layerOf(on, CLIP)?.chromaKey, { color: '#00FF00', similarity: 0.4, smoothness: 0.1, spill: 0.3 });
  const blue = setChromaKey(on, CLIP, { color: '#00f', similarity: 2 }, LATER);
  assert.equal(layerOf(blue, CLIP)?.chromaKey?.color, '#0000FF');
  assert.equal(layerOf(blue, CLIP)?.chromaKey?.similarity, 1);
  const bad = setChromaKey(blue, CLIP, { color: 'xyz' }, LATER);
  assert.equal(bad, blue);
  assert.equal(layerOf(setChromaKey(blue, CLIP, null, LATER), CLIP)?.chromaKey, undefined);
  assert.equal(normalizeHex('abc'), '#AABBCC');
  assert.equal(normalizeHex('#12345'), undefined);

  const withLayer = addVideoLayer(p, 'L', { uri: 'file:///g.mp4', kind: 'video', durationMs: 3000 }, 0, NOW);
  const ref: LayerRef = { kind: 'layer', id: 'L' };
  assert.ok(layerOf(setChromaKey(withLayer, ref, {}, LATER), ref)?.chromaKey);
});

test('tách nền: gắn mặt nạ, đổi nền, bỏ', () => {
  const p = sample();
  assert.equal(updateCutout(p, CLIP, { background: 'blur' }, LATER), p, 'chưa có mặt nạ thì không sửa');
  const a = setCutoutMask(p, CLIP, 'file:///m.evmask', LATER);
  assert.deepEqual(layerOf(a, CLIP)?.cutout, {
    feather: 0.3,
    background: 'transparent',
    mask: { uri: 'file:///m.evmask' },
  });
  const c = updateCutout(a, CLIP, { background: 'color' }, LATER);
  assert.equal(layerOf(c, CLIP)?.cutout?.color, '#00FF00');
  const img = updateCutout(c, CLIP, { background: 'image', imageUri: 'file:///bg.jpg', invert: true }, LATER);
  const cut = layerOf(img, CLIP)?.cutout;
  assert.equal(cut?.color, undefined);
  assert.equal(cut?.imageUri, 'file:///bg.jpg');
  assert.equal(cut?.invert, true);
  // Phân tích lại giữ cách đặt nền.
  const re = setCutoutMask(img, CLIP, 'file:///m2.evmask', LATER);
  assert.equal(layerOf(re, CLIP)?.cutout?.background, 'image');
  assert.equal(layerOf(clearCutout(re, CLIP, LATER), CLIP)?.cutout, undefined);
});

test('làm đẹp: thanh không cần rãnh mặt, thon mặt cần rãnh, bỏ hết thì xoá mục', () => {
  const p = sample();
  const a = setBeauty(p, CLIP, 'smooth', 0.6, LATER);
  assert.deepEqual(layerOf(a, CLIP)?.beauty, { smooth: 0.6 });
  assert.equal(beautyNeedsTrack(layerOf(a, CLIP)?.beauty, 'slim'), true);
  assert.equal(beautyNeedsTrack(layerOf(a, CLIP)?.beauty, 'whiten'), false);
  const t = setBeautyTrack(a, CLIP, 'file:///f.evface', LATER);
  assert.equal(beautyNeedsTrack(layerOf(t, CLIP)?.beauty, 'slim'), false);
  const s = setBeauty(t, CLIP, 'slim', 0.4, LATER);
  assert.equal(layerOf(s, CLIP)?.beauty?.slim, 0.4);
  const off = setBeauty(setBeauty(a, CLIP, 'smooth', 0, LATER), CLIP, 'whiten', 0, LATER);
  assert.equal(layerOf(off, CLIP)?.beauty, undefined);
  assert.equal(layerOf(clearBeauty(s, CLIP, LATER), CLIP)?.beauty, undefined);
});

/* ------------------------------------------------------------------ Nhãn dán động */

test('chuyển động lặp: đặt, kẹp tốc độ và biên độ, tắt', () => {
  const p = addImageSticker(sample(), 'S', 'file:///s.png', 1000, 0.3, NOW);
  const q = setOverlayLoop(p, 'S', { ...defaultLoop('spin'), speed: 99, amount: -1 }, LATER);
  assert.deepEqual(q.overlays?.[0].loop, { type: 'spin', speed: 4, amount: 0 });
  assert.equal(setOverlayLoop(q, 'S', null, LATER).overlays?.[0].loop, undefined);
  assert.equal(setOverlayLoop(p, 'none', defaultLoop('pulse'), LATER), p);
});

/* ------------------------------------------------------------------ Phụ đề, giọng đọc, bộ lọc phim */

function cap(id: string, startMs: number, endMs: number, words: [string, number, number][]): TextOverlay {
  return {
    id,
    type: 'text',
    text: words.map((w) => w[0]).join(' '),
    startMs,
    endMs,
    position: { x: 0.5, y: 0.8 },
    style: { fontSize: 0.06, color: '#FFFFFF' },
    words: words.map(([text, s, e]) => ({ text, startMs: s, endMs: e })),
  };
}

test('chèn phụ đề: thay phụ đề cũ, kẹp thời gian trong video, sửa chữ giữ mốc từng chữ', () => {
  const p = sample();
  const total = projectMs(p);
  const lines = [
    cap('cap-1', 0, 1200, [
      ['Xin', 0, 400],
      ['chào', 400, 1200],
    ]),
    cap('cap-2', total - 500, total + 5000, [['cuối', total - 500, total + 4000]]),
  ];
  const q = insertCaptions(p, lines, LATER);
  const list = captionOverlays(q);
  assert.equal(list.length, 2);
  assert.ok(list[1].endMs <= total);
  assert.ok(list[1].words!.every((w) => w.endMs <= list[1].endMs));

  // Lần nhận giọng sau thay hẳn phụ đề cũ.
  const again = insertCaptions(q, [cap('cap-3', 0, 800, [['Mới', 0, 800]])], LATER);
  assert.deepEqual(
    captionOverlays(again).map((o) => o.id),
    ['cap-3'],
  );

  // Cùng số chữ: giữ mốc. Khác số chữ: chia lại theo độ dài, vẫn nối ra text.
  const same = updateCaptionText(q, 'cap-1', 'Chào bạn', LATER);
  const c1 = captionOverlays(same)[0];
  assert.equal(c1.text, 'Chào bạn');
  assert.deepEqual(
    c1.words!.map((w) => [w.startMs, w.endMs]),
    [
      [0, 400],
      [400, 1200],
    ],
  );
  const more = captionOverlays(updateCaptionText(q, 'cap-1', 'Xin chào mọi người', LATER))[0];
  assert.equal(more.words!.length, 4);
  assert.equal(more.words!.map((w) => w.text).join(' '), more.text);
  assert.equal(more.words![3].endMs, 1200);
  // Chuỗi rỗng là xoá dòng.
  assert.equal(captionOverlays(updateCaptionText(q, 'cap-1', '  ', LATER)).length, 1);
  assert.equal(captionOverlays(clearCaptions(q, LATER)).length, 0);
  assert.equal(insertCaptions(p, [], LATER), p);
});

test('giọng đọc vào rãnh âm thanh tại đầu phát, có tên trên timeline', () => {
  const p = sample();
  const q = addVoiceAudio(
    p,
    'A',
    { uri: 'file:///voice.m4a', durationMs: 2500, title: 'Giọng đọc: xin chào' },
    3000,
    LATER,
  );
  const a = q.audio?.find((x) => x.id === 'A');
  assert.equal(a?.kind, 'voice');
  assert.equal(a?.startMs, 3000);
  assert.equal(a?.trimOutMs, 2500);
  assert.equal(metaOf(q).audioTitles?.A, 'Giọng đọc: xin chào');
});

test('bộ lọc phim: LUT thay preset, giữ phần Điều chỉnh, bỏ được', () => {
  const p = { ...sample(), filter: { preset: 'warm', adjust: { brightness: 0.2 } } } as Project;
  const q = setLook(p, null, 'file:///luts/film-portra.png', 0.85, LATER);
  assert.deepEqual(q.filter, { lut: 'file:///luts/film-portra.png', intensity: 0.85, adjust: { brightness: 0.2 } });
  const off = setLook(q, null, null, 1, LATER);
  assert.deepEqual(off.filter, { adjust: { brightness: 0.2 } });
  const clip = setLook(p, 'v1', 'file:///luts/bw-film.png', 2, LATER);
  assert.equal(clip.main[0].filter?.intensity, 1);
});

test('tiến độ từ luồng khác đổi về 0..1', () => {
  assert.equal(toFraction(0.5), 0.5);
  assert.equal(toFraction(50), 0.5);
  assert.equal(toFraction({ percent: 25 }), 0.25);
  assert.equal(toFraction({ percent: -1 }), -1);
  assert.equal(toFraction(Number.NaN), 0);
});
