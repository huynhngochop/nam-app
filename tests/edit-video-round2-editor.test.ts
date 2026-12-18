import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addClips,
  addSticker,
  addText,
  addTextFromPreset,
  addTimedEffect,
  allMuted,
  applyTextPreset,
  clipMs,
  duplicateOverlay,
  flipClip,
  freezeFrame,
  makeClip,
  muteAll,
  newProject,
  overlaysAt,
  packLanes,
  projectMs,
  removeTimedEffect,
  replaceClipMedia,
  resetAdjust,
  rotateClip,
  setAdjust,
  setClipAnimation,
  setClipEffectIntensity,
  setClipZoom,
  setFilter,
  setItemRange,
  setMusic,
  setOverlayAnimation,
  toggleClipEffect,
  trackItems,
  transformOverlay,
  updateTimedEffect,
} from '../apps/edit-video/src/editor/ops';
import { metaOf, type Project } from '../apps/edit-video/src/editor/model';
import { ALL_STICKERS, STICKER_GROUPS, isEmojiText, overlayKind } from '../apps/edit-video/src/editor/stickers';
import { TEXT_PRESETS } from '../apps/edit-video/src/editor/textPresets';
import { FONTS } from '../apps/edit-video/src/templates/library';
import { isPremiumFont } from '../apps/edit-video/src/monetize';
import { MAX_EFFECTS_PER_CLIP, TEXT_ANIMATIONS, VIDEO_EFFECTS } from '../apps/edit-video/src/engine/catalog';
import { resolveForEngine, validateProject } from '../apps/edit-video/src/engine/timeline';
import type { TextOverlay } from '../apps/edit-video/src/engine/types';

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

/* ------------------------------------------------------------------ Nhãn dán */

test('nhãn dán: 8 nhóm, 240 emoji khác nhau, đều nhận ra là emoji', () => {
  assert.equal(STICKER_GROUPS.length, 8);
  for (const g of STICKER_GROUPS) assert.equal(g.items.length, 30, g.id);
  assert.equal(ALL_STICKERS.length, 240);
  assert.equal(new Set(ALL_STICKERS).size, 240);
  for (const e of ALL_STICKERS) assert.ok(isEmojiText(e), `không nhận ra ${e}`);
});

test('nhãn dán: chữ thường, chữ có emoji, hộp nền thì không phải nhãn dán', () => {
  for (const s of ['Xin chào', 'Đà Lạt 2026', 'abc 😀', '123', '', '   ', '#tag'])
    assert.equal(isEmojiText(s), false, s);
  assert.ok(isEmojiText('😀 😂'));
  assert.ok(isEmojiText('👍🏽'));
  assert.ok(isEmojiText('👨‍👩‍👧'));
  const p = addSticker(sample(), 's1', '🎉', 2_000, NOW);
  const st = p.overlays!.find((o) => o.id === 's1')!;
  assert.equal(overlayKind(st), 'sticker');
  assert.equal(overlayKind({ ...(st as TextOverlay), style: { box: { color: '#000000' } } }), 'text');
  assert.equal(overlayKind(addText(sample(), 't1', 'Chào', 0, NOW).overlays![0]), 'text');
  assert.equal(overlayKind({ id: 'x', type: 'sticker', uri: 'file:///a.png', startMs: 0, endMs: 1000 }), 'sticker');
  assert.equal(st.startMs, 2_000);
  assert.deepEqual(validateProject(p), []);
});

test('nhãn dán: không thêm khi dự án chưa có đoạn', () => {
  const p = newProject('p', 'x', NOW);
  assert.equal(addSticker(p, 's', '😀', 0, NOW), p);
});

/* ------------------------------------------------------------------ Mẫu chữ */

test('mẫu chữ: 30 mẫu, mã không trùng, phông có trong app, có cả mẫu miễn phí và cao cấp', () => {
  assert.equal(TEXT_PRESETS.length, 30);
  assert.equal(new Set(TEXT_PRESETS.map((x) => x.id)).size, 30);
  const fontIds = new Set(FONTS.map((f) => f.id));
  const animIds = new Set(TEXT_ANIMATIONS.map((a) => a.id));
  for (const x of TEXT_PRESETS) {
    if (x.fontId) assert.ok(fontIds.has(x.fontId), `${x.id}: phông ${x.fontId}`);
    if (x.animationIn) assert.ok(animIds.has(x.animationIn.type), x.id);
    if (x.animationOut) assert.ok(animIds.has(x.animationOut.type), x.id);
    assert.equal(x.style.fontUri, undefined);
    assert.ok((x.style.size ?? 0.06) > 0.02 && (x.style.size ?? 0.06) < 0.15, x.id);
  }
  const premium = TEXT_PRESETS.filter((x) => x.fontId && isPremiumFont(x.fontId));
  assert.ok(premium.length > 0 && premium.length < 30);
});

test('mẫu chữ: thêm chữ mới và đổi kiểu chữ có sẵn, giữ nội dung và vị trí', () => {
  const preset = TEXT_PRESETS.find((x) => x.id === 'outline')!;
  const p = addTextFromPreset(sample(), 't1', 'Chào', 1_000, preset, 'file:///font.ttf', NOW);
  const t1 = p.overlays![0] as TextOverlay;
  assert.equal(t1.text, 'Chào');
  assert.equal(t1.style?.fontUri, 'file:///font.ttf');
  assert.deepEqual(t1.style?.stroke, preset.style.stroke);
  assert.equal(t1.animationIn?.type, preset.animationIn?.type);
  const moved = transformOverlay(p, 't1', { x: 0.2, y: 0.3 }, NOW);
  const other = TEXT_PRESETS.find((x) => x.id === 'system')!;
  const q = applyTextPreset(moved, 't1', other, undefined, NOW);
  const t2 = q.overlays![0] as TextOverlay;
  assert.equal(t2.text, 'Chào');
  assert.deepEqual(t2.position, { x: 0.2, y: 0.3 });
  assert.equal(t2.style?.fontUri, undefined);
  assert.equal(t2.style?.stroke, undefined);
  assert.equal(t2.animationOut, undefined);
  assert.equal(applyTextPreset(q, 't1', other, undefined, NOW), q);
});

/* ------------------------------------------------------------------ Hiệu ứng, hoạt ảnh */

test('hiệu ứng của đoạn: bật/tắt, tối đa 3, chỉnh độ mạnh', () => {
  let p = sample();
  const types = VIDEO_EFFECTS.slice(0, 4).map((e) => e.id);
  for (const ty of types) p = toggleClipEffect(p, 'v1', ty, NOW);
  assert.equal(p.main[0].effects?.length, MAX_EFFECTS_PER_CLIP);
  assert.deepEqual(
    p.main[0].effects!.map((e) => e.type),
    types.slice(0, 3),
  );
  p = setClipEffectIntensity(p, 'v1', types[1], 1.7, NOW);
  assert.equal(p.main[0].effects![1].intensity, 1);
  assert.equal(setClipEffectIntensity(p, 'v1', types[3], 0.2, NOW), p);
  p = toggleClipEffect(p, 'v1', types[0], NOW);
  p = toggleClipEffect(p, 'v1', types[1], NOW);
  p = toggleClipEffect(p, 'v1', types[2], NOW);
  assert.equal(p.main[0].effects, undefined);
});

test('rãnh hiệu ứng: thêm ở đầu phát, giới hạn trong video, sửa, xoá', () => {
  const p = addTimedEffect(sample(), 'e1', 'glitch', 15_500, NOW);
  const e = p.effects![0];
  assert.equal(e.type, 'glitch');
  assert.ok(e.endMs <= projectMs(p));
  assert.ok(e.endMs - e.startMs >= 100);
  const q = updateTimedEffect(p, 'e1', { intensity: 3, speed: 10, type: 'vhs' }, NOW);
  assert.equal(q.effects![0].intensity, 1);
  assert.equal(q.effects![0].speed, 4);
  assert.equal(q.effects![0].type, 'vhs');
  assert.equal(updateTimedEffect(q, 'e1', { type: 'vhs' }, NOW), q);
  assert.equal(removeTimedEffect(q, 'e1', NOW).effects?.length, 0);
  assert.equal(removeTimedEffect(q, 'khong-co', NOW), q);
});

test('hoạt ảnh: đoạn và lớp chữ, "Không" là bỏ', () => {
  let p = setClipAnimation(sample(), 'v1', 'in', 'zoom-in', 700, NOW);
  assert.deepEqual(p.main[0].animationIn, { type: 'zoom-in', durationMs: 700 });
  p = setClipAnimation(p, 'v1', 'out', 'fade', 99_999, NOW);
  assert.equal(p.main[0].animationOut?.durationMs, 5000);
  p = setClipAnimation(p, 'v1', 'in', 'none', 500, NOW);
  assert.equal(p.main[0].animationIn, undefined);
  let q = addText(sample(), 't1', 'A', 0, NOW);
  q = setOverlayAnimation(q, 't1', 'out', 'pop', 300, NOW);
  assert.deepEqual(q.overlays![0].animationOut, { type: 'pop', durationMs: 300 });
  q = setOverlayAnimation(q, 't1', 'in', null, 300, NOW);
  assert.equal(q.overlays![0].animationIn, undefined);
});

/* ------------------------------------------------------------------ Điều chỉnh, bộ lọc */

test('điều chỉnh: 7 thanh, giới hạn khoảng, giữ khi đổi bộ lọc, đặt lại', () => {
  let p = setAdjust(sample(), 'v1', 'brightness', 0.3, NOW);
  p = setAdjust(p, 'v1', 'hue', 400, NOW);
  p = setAdjust(p, 'v1', 'vignette', -1, NOW);
  assert.deepEqual(p.main[0].filter, { adjust: { brightness: 0.3, hue: 180 } });
  p = setFilter(p, 'v1', 'warm', 0.5, NOW);
  assert.deepEqual(p.main[0].filter, { preset: 'warm', intensity: 0.5, adjust: { brightness: 0.3, hue: 180 } });
  p = setFilter(p, 'v1', 'original', 1, NOW);
  assert.deepEqual(p.main[0].filter, { adjust: { brightness: 0.3, hue: 180 } });
  p = resetAdjust(p, 'v1', NOW);
  assert.equal(p.main[0].filter, undefined);
  const all = setAdjust(sample(), null, 'contrast', -0.5, NOW);
  assert.deepEqual(all.filter, { adjust: { contrast: -0.5 } });
  assert.equal(setAdjust(all, null, 'contrast', -0.5, NOW), all);
  // Bộ máy gộp adjust của preset và adjust riêng.
  const r = resolveForEngine(setFilter(all, null, 'mono', 1, NOW));
  assert.ok(r.filter);
});

/* ------------------------------------------------------------------ Xoay, lật, phóng */

test('xoay 90° vòng lại 0, lật bật/tắt, phóng giới hạn, đoạn có chuyển động thì xoay keyframe', () => {
  let p = sample();
  for (let i = 0; i < 4; i++) p = rotateClip(p, 'v1', NOW);
  assert.equal(p.main[0].transform?.rotation, 0);
  p = rotateClip(p, 'v1', NOW);
  assert.equal(p.main[0].transform?.rotation, 90);
  p = flipClip(p, 'v1', 'h', NOW);
  assert.equal(p.main[0].flipH, true);
  p = flipClip(p, 'v1', 'h', NOW);
  assert.equal(p.main[0].flipH, undefined);
  p = setClipZoom(p, 'v1', 9, NOW);
  assert.equal(p.main[0].transform?.scale, 4);
  assert.equal(p.main[0].transform?.rotation, 90);
  const moving: Project = {
    ...p,
    main: p.main.map((c) =>
      c.id === 'i1'
        ? {
            ...c,
            motion: {
              keyframes: [
                { atMs: 0, scale: 1 },
                { atMs: 3000, scale: 1.2, rotation: 300 },
              ],
            },
          }
        : c,
    ),
  };
  const r = rotateClip(moving, 'i1', NOW);
  assert.deepEqual(
    r.main[1].motion!.keyframes.map((k) => k.rotation),
    [90, 30],
  );
  assert.equal(setClipZoom(moving, 'i1', 2, NOW), moving);
});

/* ------------------------------------------------------------------ Dừng hình */

test('dừng hình giữa đoạn: tách đoạn và chèn ảnh 2 giây, tổng dài thêm 2 giây', () => {
  const p = sample();
  const f = freezeFrame(p, 4_000, 'file:///frame.jpg', { split: 'v1b', freeze: 'fz' }, NOW);
  assert.deepEqual(
    f.main.map((c) => c.id),
    ['v1', 'fz', 'v1b', 'i1', 'v2'],
  );
  assert.equal(clipMs(f.main[0]), 4_000);
  assert.equal(f.main[1].type, 'image');
  assert.equal(clipMs(f.main[1]), 2_000);
  assert.equal(projectMs(f), projectMs(p) + 2_000);
  assert.deepEqual(validateProject(f), []);
});

test('dừng hình sát mép đầu chèn trước, sát mép cuối chèn sau; giữ lật và bộ lọc', () => {
  const p = flipClip(setFilter(sample(), 'v2', 'mono', 1, NOW), 'v2', 'v', NOW);
  const head = freezeFrame(p, 13_000, 'file:///a.jpg', { split: 's', freeze: 'fz' }, NOW);
  assert.deepEqual(
    head.main.map((c) => c.id),
    ['v1', 'i1', 'fz', 'v2'],
  );
  assert.equal(head.main[2].flipV, true);
  assert.deepEqual(head.main[2].filter, { preset: 'mono', intensity: 1 });
  const tail = freezeFrame(p, 16_950, 'file:///a.jpg', { split: 's', freeze: 'fz' }, NOW);
  assert.deepEqual(
    tail.main.map((c) => c.id),
    ['v1', 'i1', 'v2', 'fz'],
  );
  assert.equal(freezeFrame(p, 1000, '', { split: 's', freeze: 'f' }, NOW), p);
});

/* ------------------------------------------------------------------ Thay thế */

test('thay file: giữ độ dài, hiệu ứng, bộ lọc, chuyển cảnh; video mới ngắn thì đoạn ngắn lại', () => {
  let p = toggleClipEffect(sample(), 'v1', 'vhs', NOW);
  p = setFilter(p, 'v1', 'warm', 1, NOW);
  p = setClipAnimation(p, 'v1', 'in', 'fade', 500, NOW);
  const img = replaceClipMedia(p, 'v1', { uri: 'file:///new.jpg', kind: 'image' }, NOW);
  assert.equal(img.main[0].type, 'image');
  assert.equal(clipMs(img.main[0]), 10_000);
  assert.deepEqual(img.main[0].effects, [{ type: 'vhs', intensity: 0.6 }]);
  assert.equal(img.main[0].filter?.preset, 'warm');
  assert.equal(img.main[0].animationIn?.type, 'fade');
  assert.ok(!('trimOutMs' in img.main[0]));
  const vid = replaceClipMedia(img, 'v1', { uri: 'file:///short.mp4', kind: 'video', durationMs: 6_000 }, NOW);
  assert.equal(vid.main[0].type, 'video');
  assert.equal(clipMs(vid.main[0]), 6_000);
  assert.equal(metaOf(vid).sources?.['file:///short.mp4'], 6_000);
  const long = replaceClipMedia(p, 'i1', { uri: 'file:///long.mp4', kind: 'video', durationMs: 60_000 }, NOW);
  assert.equal(clipMs(long.main[1]), 3_000);
  assert.deepEqual(validateProject(long), []);
});

test('tắt/bật tiếng gốc mọi đoạn video', () => {
  const p = sample();
  assert.equal(allMuted(p), false);
  const m = muteAll(p, true, NOW);
  assert.equal(allMuted(m), true);
  assert.equal(muteAll(m, true, NOW), m);
  assert.equal(allMuted(muteAll(m, false, NOW)), false);
});

/* ------------------------------------------------------------------ Lớp trên khung xem trước */

test('kéo, phóng, xoay lớp: giới hạn trong khung và cỡ hợp lý', () => {
  const p = addSticker(sample(), 's1', '😀', 0, NOW);
  const q = transformOverlay(p, 's1', { x: 1.4, y: -0.2, scale: 20, rotation: 270 }, NOW);
  const o = q.overlays![0];
  assert.deepEqual(o.position, { x: 1, y: 0 });
  assert.equal(o.scale, 6);
  assert.equal(o.rotation, -90);
  assert.equal(transformOverlay(q, 's1', { x: 1, y: 0 }, NOW), q);
  const d = duplicateOverlay(q, 's1', 's2', NOW);
  assert.equal(d.overlays!.length, 2);
  assert.equal(d.overlays![1].id, 's2');
  assert.equal(overlaysAt(d, 1000).length, 2);
  assert.equal(overlaysAt(d, 3500).length, 0);
});

/* ------------------------------------------------------------------ Timeline nhiều rãnh */

test('rãnh phụ: chia theo loại, mục chồng thời gian xếp nhiều hàng', () => {
  let p = addText(sample(), 't1', 'A', 0, NOW);
  p = addText(p, 't2', 'B', 1_000, NOW);
  p = addText(p, 't3', 'C', 5_000, NOW);
  p = addSticker(p, 's1', '🔥', 0, NOW);
  p = addTimedEffect(p, 'e1', 'shake', 0, NOW);
  p = setMusic(p, { id: 'm1', uri: 'file:///m.mp3', title: 'Bài hát', durationMs: 60_000 }, NOW);
  const items = trackItems(p);
  assert.deepEqual(
    items.text.map((x) => x.id),
    ['t1', 't2', 't3'],
  );
  assert.deepEqual(
    items.sticker.map((x) => x.id),
    ['s1'],
  );
  assert.equal(items.effect[0].label, 'Rung');
  assert.equal(items.audio[0].label, 'Bài hát');
  assert.equal(items.audio[0].endMs, projectMs(p));
  const lanes = packLanes(items.text);
  assert.deepEqual(
    lanes.map((l) => l.map((x) => x.id)),
    [['t1', 't3'], ['t2']],
  );
  const many = Array.from({ length: 6 }, (_, i) => ({ startMs: 0, endMs: 1000 + i }));
  assert.equal(packLanes(many, 3).length, 3);
  assert.equal(packLanes(many, 3).flat().length, 6);
});

test('kéo mục trên rãnh phụ: dời giữ độ dài, kéo mép, không ra ngoài video', () => {
  let p = addText(sample(), 't1', 'A', 1_000, NOW);
  p = setItemRange(p, 'text', 't1', 15_000, 18_000, 'move', NOW);
  const t1 = p.overlays![0];
  assert.equal(t1.endMs - t1.startMs, 3_000);
  assert.equal(t1.endMs, projectMs(p));
  p = setItemRange(p, 'text', 't1', 16_990, 0, 'start', NOW);
  assert.equal(p.overlays![0].endMs - p.overlays![0].startMs, 100);
  p = setItemRange(p, 'text', 't1', 0, 99_000, 'end', NOW);
  assert.equal(p.overlays![0].endMs, projectMs(p));
  let e = addTimedEffect(sample(), 'e1', 'grain', 0, NOW);
  e = setItemRange(e, 'effect', 'e1', -500, 0, 'start', NOW);
  assert.equal(e.effects![0].startMs, 0);
  e = setItemRange(e, 'effect', 'e1', 0, 8_000, 'end', NOW);
  assert.equal(e.effects![0].endMs, 8_000);
  assert.equal(setItemRange(e, 'effect', 'nope', 0, 1, 'move', NOW), e);
});

test('kéo nhạc: dời, cắt đuôi, cắt đầu bỏ bớt phần đầu bài', () => {
  let p = setMusic(sample(), { id: 'm1', uri: 'file:///m.mp3', title: 'M', durationMs: 8_000 }, NOW);
  p = { ...p, audio: p.audio!.map((a) => ({ ...a, loop: false })) };
  p = setItemRange(p, 'audio', 'm1', 2_000, 0, 'move', NOW);
  assert.equal(p.audio![0].startMs, 2_000);
  p = setItemRange(p, 'audio', 'm1', 2_000, 20_000, 'end', NOW);
  assert.equal(p.audio![0].durationMs, 8_000); // không quá độ dài bài khi không lặp
  p = setItemRange(p, 'audio', 'm1', 3_000, 0, 'start', NOW);
  const a = p.audio![0];
  assert.equal(a.startMs, 3_000);
  assert.equal(a.trimInMs, 1_000);
  assert.equal(a.durationMs, 7_000);
  assert.deepEqual(validateProject(p), []);
});
