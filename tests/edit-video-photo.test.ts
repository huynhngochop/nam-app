import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPhotoVideo,
  MAX_PHOTOS,
  PhotoVideoError,
  type PhotoInput,
} from '../apps/edit-video/src/features/photo-to-video/buildPhotoVideo';
import { aspectValue, decodeMaxPx, smartCrop } from '../apps/edit-video/src/features/photo-to-video/geometry';
import { buildMotion, MOTION_KINDS } from '../apps/edit-video/src/features/photo-to-video/motion';
import { extendBeats, planTiming } from '../apps/edit-video/src/features/photo-to-video/timing';
import { projectDurationMs, validateProject, type NormRect } from '../apps/edit-video/src/engine/timeline';
import {
  movePhoto,
  parseExifDate,
  sortByTaken,
  toPickedPhotos,
} from '../apps/edit-video/src/features/photo-to-video/photoList';

const SIZES: [number, number][] = [
  [4000, 3000],
  [3000, 4000],
  [1080, 1920],
  [8000, 2000],
  [1200, 1200],
  [640, 480],
];
const photos = (n: number): PhotoInput[] =>
  Array.from({ length: n }, (_, i) => {
    const [width, height] = SIZES[i % SIZES.length];
    return { uri: `file:///p${i}.jpg`, width, height, takenAt: 1000 * ((i * 7) % n), caption: `Ảnh ${i}` };
  });

const EPS = 1e-6;
const inside = (r: NormRect, b: NormRect) =>
  r.x >= b.x - EPS && r.y >= b.y - EPS && r.x + r.w <= b.x + b.w + EPS && r.y + r.h <= b.y + b.h + EPS;

test('edit-video ảnh: cắt khung đúng tỉ lệ và nằm trong ảnh', () => {
  for (const [w, h] of SIZES)
    for (const a of ['9:16', '1:1', '16:9', '4:5'] as const) {
      const c = smartCrop(w, h, a, 'fill');
      assert.ok(Math.abs((c.rect.w * w) / (c.rect.h * h) - aspectValue(a)) < 1e-3, `${w}x${h} ${a}`);
      assert.ok(inside(c.rect, { x: 0, y: 0, w: 1, h: 1 }));
      assert.equal(c.letterboxed, false);
    }
  // Ảnh toàn cảnh vào khung dọc: giữ quá ít, chuyển sang nền mờ.
  const pano = smartCrop(8000, 2000, '9:16', 'smart');
  assert.equal(pano.letterboxed, true);
  assert.ok(Math.abs((pano.rect.w * 8000) / (pano.rect.h * 2000) - 9 / 16) < 1e-3);
});

test('edit-video ảnh: chuyển động giữ tỉ lệ khung và không lộ mép ảnh', () => {
  for (const [w, h] of SIZES) {
    const c = smartCrop(w, h, '9:16', 'fill').rect;
    for (const k of MOTION_KINDS)
      for (const d of [600, 2500, 8000]) {
        const kf = buildMotion(c, k, d, false);
        assert.equal(kf.length, 2);
        for (const { rect } of kf) {
          assert.ok(inside(rect, { x: 0, y: 0, w: 1, h: 1 }), `${w}x${h} ${k} ${JSON.stringify(rect)}`);
          assert.ok(Math.abs((rect.w * w) / (rect.h * h) - 9 / 16) < 1e-3, `${k} tỉ lệ`);
        }
      }
  }
});

test('edit-video ảnh: chia thời lượng', () => {
  assert.deepEqual(planTiming(3, { mode: 'perPhoto', perPhotoMs: 2000 }).durations, [2000, 2000, 2000]);
  const tot = planTiming(7, { mode: 'total', totalMs: 15000 });
  assert.equal(
    tot.durations.reduce((a, b) => a + b, 0),
    15000,
  );
  // 120 bpm = nhịp 500 ms; muốn ~2 s mỗi ảnh = 4 nhịp; nhạc có đoạn dạo 800 ms.
  const beats = Array.from({ length: 10 }, (_, i) => 800 + i * 500);
  const b = planTiming(6, { mode: 'beats', beatsMs: beats, targetMs: 2000 });
  assert.equal(b.musicStartMs, 800);
  assert.deepEqual(b.durations, [2000, 2000, 2000, 2000, 2000, 2000]);
  assert.ok(extendBeats([], 100, 5000).length > 8);
});

test('edit-video ảnh: dựng dự án đầy đủ, ổn định theo seed', () => {
  const ps = photos(12);
  const opt = {
    title: 'Hè 2026',
    ending: 'Hết',
    showCaptions: true,
    order: 'takenAt' as const,
    music: { uri: 'file:///music/vui-tuoi.m4a', durationMs: 30000, bpm: 124 },
  };
  const a = buildPhotoVideo(ps, opt);
  const b = buildPhotoVideo(ps, opt);
  assert.deepEqual(a, b);
  assert.deepEqual(validateProject(a), []);
  assert.equal(a.canvas.aspect, '9:16');
  assert.equal(a.main.length, 12);
  let t = 0;
  for (const [i, c] of a.main.entries()) {
    assert.equal(c.type, 'image');
    if (c.type !== 'image') continue;
    t += c.durationMs;
    if (c.transitionOut) {
      const next = a.main[i + 1];
      assert.ok(next, 'clip cuối không có chuyển cảnh');
      assert.ok((c.transitionOut.durationMs ?? 0) <= Math.min(c.durationMs, next.durationMs ?? 0) * 0.35 + 1);
    }
    const src = ps.find((p) => p.uri === c.uri)!;
    assert.ok((c.decodeMaxPx ?? 0) <= 2560 && (c.decodeMaxPx ?? 0) <= Math.max(src.width, src.height));
    const kf = c.motion?.keyframes ?? [];
    assert.equal(kf.length, 2);
    assert.equal(kf[0].atMs, 0);
    assert.equal(kf[1].atMs, c.durationMs);
  }
  assert.equal(projectDurationMs(a), t);
  const audio = a.audio ?? [];
  assert.equal(audio[0].durationMs, t);
  assert.equal(audio[0].trimOutMs, 30000);
  assert.equal(audio[0].loop, false);
  const short = buildPhotoVideo(ps, { ...opt, music: { ...opt.music, durationMs: 5000 } });
  assert.equal(short.audio?.[0].loop, true);
  const texts = a.overlays ?? [];
  assert.ok(texts.some((x) => x.id === 'title') && texts.some((x) => x.id === 'ending'));
  assert.ok(!texts.some((x) => x.id === 'c0'), 'ảnh đầu có tiêu đề thì không chú thích');
  // Có nhạc nhanh: ảnh ngắn, khớp nhịp 124 bpm.
  assert.ok(a.main[0].durationMs! < 2000);
  // Ảnh toàn cảnh vào khung dọc: nền mờ phía sau.
  const pano = buildPhotoVideo([{ uri: 'pano', width: 8000, height: 2000 }]);
  assert.deepEqual(pano.main[0].type === 'image' && pano.main[0].background, { type: 'blur' });
  assert.deepEqual(validateProject(pano), []);
  // JSON được để lưu file dự án.
  assert.deepEqual(JSON.parse(JSON.stringify(a)), a);
});

test('edit-video ảnh: lỗi rõ ràng và chịu được 200 ảnh nhanh', () => {
  assert.throws(() => buildPhotoVideo([]), PhotoVideoError);
  assert.throws(() => buildPhotoVideo(photos(MAX_PHOTOS + 1)), PhotoVideoError);
  assert.throws(() => buildPhotoVideo([{ uri: 'x', width: 0, height: 0 }]), PhotoVideoError);
  const t0 = performance.now();
  const p = buildPhotoVideo(photos(MAX_PHOTOS), { aspect: '16:9', transitions: 'none', motion: 'none' });
  assert.ok(performance.now() - t0 < 200);
  assert.deepEqual(validateProject(p), []);
  assert.ok(p.main.every((c) => c.type === 'image' && !c.transitionOut && !c.motion && c.transform));
});

test('edit-video ảnh: ảnh lớn được giải mã nhỏ lại', () => {
  const c = smartCrop(4000, 3000, '9:16', 'fill').rect;
  const px = decodeMaxPx(4000, 3000, c, 1080, 1920, 1.18);
  assert.ok(px < 4000 && px >= 1920, String(px));
  const small = smartCrop(640, 480, '9:16', 'fill').rect;
  assert.equal(decodeMaxPx(640, 480, small, 1080, 1920, 1.18), 640);
});

test('edit-video ảnh: đọc kết quả trình chọn ảnh, sắp và đổi chỗ', () => {
  const picked = toPickedPhotos([
    { uri: 'a', width: 4000, height: 3000, exif: { Orientation: 6, DateTimeOriginal: '2026:07:14 18:30:05' } },
    { uri: 'b', width: 0, height: 10 },
    { uri: 'c', width: 100, height: 100, type: 'video' },
    { uri: 'd', width: 300, height: 200, exif: { DateTimeOriginal: '2025:01:02 03:04:05' } },
  ]);
  assert.equal(picked.length, 2);
  assert.deepEqual([picked[0].width, picked[0].height], [3000, 4000]);
  assert.equal(picked[0].takenAt, new Date(2026, 6, 14, 18, 30, 5).getTime());
  assert.notEqual(picked[0].key, picked[1].key);
  assert.deepEqual(
    sortByTaken(picked).map((p) => p.uri),
    ['d', 'a'],
  );
  assert.deepEqual(movePhoto([1, 2, 3, 4], 0, 2), [2, 3, 1, 4]);
  assert.deepEqual(movePhoto([1, 2, 3], 2, 0), [3, 1, 2]);
  assert.equal(parseExifDate('sai'), undefined);
});
