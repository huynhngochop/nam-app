import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  adaptiveThreshold,
  detectBeats,
  medianGap,
  onsetEnvelope,
  pickPeaks,
  snapDurationsToBeats,
} from '../apps/edit-video/src/beat';
import { planTiming } from '../apps/edit-video/src/features/photo-to-video/timing';
import { buildPhotoVideo } from '../apps/edit-video/src/features/photo-to-video/buildPhotoVideo';
import { validateProject } from '../apps/edit-video/src/engine/timeline';
import {
  clearSlot,
  emptySlots,
  fillSlots,
  filledCount,
  firstEmpty,
  isComplete,
  moveSlot,
  pushRecent,
  replaceSlot,
  slotMedia,
  swapSlots,
  toggleId,
  MAX_RECENT,
} from '../apps/edit-video/src/features/template-use';
import {
  applyTemplate,
  getTemplate,
  handTemplates,
  previewEnterOf,
  previewSpec,
  PREVIEW_MAX_SCENES,
  trendingIds,
  trendingThemes,
  weekIndex,
} from '../apps/edit-video/src/templates';
import { ENGINE_TRANSITIONS } from '../apps/edit-video/src/templates/render';
import { useProjects, useTemplatePrefs } from '../apps/edit-video/src/store/projects';
import type { MediaInput } from '../apps/edit-video/src/editor/ops';

/* ------------------------------------------------------------------ Dò nhịp */

/** Dạng sóng giả: nền ồn nhẹ + tiếng trống tắt dần mỗi nhịp (có thể thêm nốt móc yếu hơn giữa hai nhịp). */
function synth(bpm: number, durMs: number, buckets: number, phaseMs: number, seed = 7, offbeat = false): number[] {
  let s = seed;
  const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const b = durMs / buckets;
  const period = 60000 / bpm;
  const w: number[] = [];
  for (let i = 0; i < buckets; i++) {
    const t = i * b;
    let a = 0.15 + rnd() * 0.08;
    if (t >= phaseMs) {
      const since = (t - phaseMs) % period;
      a += 0.75 * Math.exp(-since / 90);
      if (offbeat) a += 0.3 * Math.exp(-((t - phaseMs - period / 2 + period) % period) / 60);
    }
    w.push(Math.min(1, a));
  }
  return w;
}

/** Sai lệch lớn nhất (ms) của mốc dò được so với lưới nhịp thật. */
function gridError(beats: number[], bpm: number, phaseMs: number): number {
  const p = 60000 / bpm;
  return Math.max(
    ...beats.map((x) => {
      const d = (((x - phaseMs) % p) + p) % p;
      return Math.min(d, p - d);
    }),
  );
}

test('edit-video nhịp: đường khởi phát không âm, ngưỡng thích nghi và đỉnh cách nhau đủ xa', () => {
  const w = synth(120, 10000, 400, 0);
  const env = onsetEnvelope(w);
  assert.equal(env.length, w.length);
  assert.equal(env[0], 0);
  assert.ok(env.every((v) => v >= 0 && Number.isFinite(v)));
  const thr = adaptiveThreshold(env, 16);
  assert.equal(thr.length, env.length);
  const peaks = pickPeaks(env, thr, 4);
  assert.ok(peaks.length >= 15 && peaks.length <= 25, `số đỉnh ${peaks.length}`);
  for (let i = 1; i < peaks.length; i++) assert.ok(peaks[i] - peaks[i - 1] >= 4);
  // Giá trị lỗi (NaN, âm, >1) không làm hỏng đường khởi phát.
  assert.ok(onsetEnvelope([NaN, -1, 2, 0.5]).every((v) => Number.isFinite(v) && v >= 0));
});

test('edit-video nhịp: dò đúng BPM và mốc nhịp ở nhiều nhịp độ', () => {
  const cases: [number, number, boolean][] = [
    [120, 137, false],
    [90, 50, false],
    [128, 300, true],
    [75, 0, false],
    [170, 20, false],
  ];
  for (const [bpm, phase, off] of cases) {
    const r = detectBeats(synth(bpm, 60000, 2400, phase, 7, off), { durationMs: 60000 });
    assert.ok(r.bpm !== null && Math.abs(r.bpm - bpm) <= 1.5, `${bpm}: được ${r.bpm}`);
    assert.ok(Math.abs(r.beatsMs.length - bpm) <= 2, `${bpm}: ${r.beatsMs.length} mốc`);
    assert.ok(gridError(r.beatsMs, bpm, phase) <= 45, `${bpm}: lệch ${gridError(r.beatsMs, bpm, phase)} ms`);
    for (let i = 1; i < r.beatsMs.length; i++) assert.ok(r.beatsMs[i] > r.beatsMs[i - 1]);
    assert.ok(r.confidence > 0 && r.confidence <= 1);
  }
});

test('edit-video nhịp: tiếng phẳng hoặc quá ngắn thì không có nhịp; startMs dời mốc theo đoạn sóng', () => {
  assert.deepEqual(detectBeats(Array(2000).fill(0.3), { durationMs: 50000 }).beatsMs, []);
  assert.equal(detectBeats(Array(2000).fill(0), { durationMs: 50000 }).bpm, null);
  assert.equal(detectBeats([0.1, 0.9, 0.1], { durationMs: 1000 }).bpm, null);
  assert.equal(detectBeats(synth(120, 10000, 400, 0), { durationMs: 0 }).bpm, null);
  const w = synth(120, 30000, 1200, 100);
  const a = detectBeats(w, { durationMs: 30000 });
  const b = detectBeats(w, { durationMs: 30000, startMs: 5000 });
  assert.equal(a.beatsMs.length, b.beatsMs.length);
  a.beatsMs.forEach((x, i) => assert.equal(b.beatsMs[i], x + 5000));
});

test('edit-video nhịp: hút thời lượng vào mốc nhịp, đủ dài tối thiểu, nối thêm khi hết mốc', () => {
  const beats = Array.from({ length: 12 }, (_, i) => 200 + i * 500);
  const r = snapDurationsToBeats([1800, 2300, 900], beats);
  assert.equal(r.startMs, 200);
  let cut = 0;
  for (const d of r.durations) {
    cut += d;
    assert.equal(cut % 500, 0, 'điểm cắt nằm trên mốc nhịp');
    assert.ok(d >= 500);
  }
  // Điểm cắt lý tưởng 1800, 4100, 5000 → mốc gần nhất 2000, 4000, 5000.
  assert.deepEqual(r.durations, [2000, 2000, 1000]);
  // Thời lượng ngắn hơn khoảng nhịp: vẫn ít nhất 1 nhịp.
  assert.deepEqual(snapDurationsToBeats([100, 100], beats).durations, [500, 500]);
  // Nhiều hơn số mốc có: nối theo khoảng nhịp trung vị.
  const long = snapDurationsToBeats(Array(20).fill(1000), [0, 400, 800]);
  assert.equal(long.durations.length, 20);
  assert.ok(long.durations.every((d) => d % 400 === 0 && d >= 800));
  // Không có mốc: giữ nguyên.
  assert.deepEqual(snapDurationsToBeats([1234, 999], []).durations, [1234, 999]);
  assert.deepEqual(snapDurationsToBeats([], beats).durations, []);
  // Sai số không dồn lại: 10 ảnh 1,2 giây với nhịp 0,5 giây kết thúc gần 12 giây.
  const many = snapDurationsToBeats(
    Array(10).fill(1200),
    Array.from({ length: 40 }, (_, i) => i * 500),
  );
  const total = many.durations.reduce((s, d) => s + d, 0);
  assert.ok(Math.abs(total - 12000) <= 500, `tổng ${total}`);
  assert.equal(medianGap([0, 500, 1000, 1700]), 500);
  assert.equal(medianGap([42]), 500);
});

test('edit-video ảnh: chế độ "Khớp nhịp nhạc" (snap) cắt ảnh trên mốc nhịp và nhạc bắt đầu từ nhịp đầu', () => {
  const beats = Array.from({ length: 60 }, (_, i) => 320 + i * 469);
  const plan = planTiming(5, { mode: 'snap', perPhotoMs: 2000, beatsMs: beats });
  assert.equal(plan.musicStartMs, 320);
  assert.equal(plan.durations.length, 5);
  let cut = 0;
  for (const d of plan.durations) {
    cut += d;
    assert.ok(beats.includes(cut + 320), `điểm cắt ${cut} không nằm trên nhịp`);
  }
  // Chỉ có BPM: suy mốc từ BPM.
  const byBpm = planTiming(3, { mode: 'snap', perPhotoMs: 1000, bpm: 120 });
  assert.ok(byBpm.durations.every((d) => d % 500 === 0));
  // Không có nhịp: như perPhoto.
  assert.deepEqual(planTiming(3, { mode: 'snap', perPhotoMs: 1500 }).durations, [1500, 1500, 1500]);

  const photos = Array.from({ length: 6 }, (_, i) => ({ uri: `file:///p${i}.jpg`, width: 3000, height: 4000 }));
  const p = buildPhotoVideo(photos, {
    music: { uri: 'file:///m.m4a', durationMs: 60000, beatsMs: beats, bpm: 128 },
    timing: { mode: 'snap', perPhotoMs: 1500, beatsMs: beats, bpm: 128 },
    seed: 3,
  });
  assert.deepEqual(validateProject(p), []);
  assert.equal(p.audio?.[0].trimInMs, 320);
  let t = 320;
  for (const c of p.main) {
    assert.equal(c.type, 'image');
    t += c.type === 'image' ? c.durationMs : 0;
    assert.ok(beats.includes(t), `chuyển ảnh ở ${t} lệch nhịp`);
  }
});

/* ------------------------------------------------------------------ Xem trước động */

test('edit-video mẫu: kịch bản xem trước liền mạch, đủ ngắn, chữ vào trước khi ra', () => {
  const ids = [...handTemplates().map((x) => x.id), 'g1-0', 'g1-1', 'g1-77', 'g1-12345', 'g1-199999'];
  for (const id of ids) {
    const s = previewSpec(id);
    assert.ok(s, id);
    const tpl = getTemplate(id)!;
    assert.equal(s.scenes.length, Math.min(PREVIEW_MAX_SCENES, tpl.slots.length));
    assert.equal(s.scenes[0].startMs, 0);
    assert.equal(s.scenes[0].inMs, 0);
    s.scenes.forEach((sc, i) => {
      assert.ok(sc.endMs > sc.startMs);
      if (i) assert.equal(sc.startMs, s.scenes[i - 1].endMs, 'cảnh nối liền');
      assert.ok(sc.inMs <= (sc.endMs - sc.startMs) * 0.5);
    });
    assert.equal(s.cycleMs, s.scenes[s.scenes.length - 1].endMs);
    assert.ok(s.cycleMs >= 1800 && s.cycleMs <= PREVIEW_MAX_SCENES * 1300, `${id}: vòng ${s.cycleMs}`);
    assert.ok(s.restMs > 0 && s.restMs < s.scenes[0].endMs);
    const x = s.text;
    assert.ok(
      x.inStartMs < x.inEndMs && x.inEndMs < x.outStartMs && x.outStartMs < x.outEndMs && x.outEndMs <= s.cycleMs,
    );
  }
  assert.equal(previewSpec('khong-co'), null);
  for (const tr of ENGINE_TRANSITIONS) assert.ok(previewEnterOf(tr));
  assert.equal(previewEnterOf('slide-left'), 'slide-left');
  assert.equal(previewEnterOf('none'), 'cut');
});

/* ------------------------------------------------------------------ Dải ô Dùng mẫu */

const m = (i: number, kind: 'image' | 'video' = 'image'): MediaInput => ({
  uri: `file:///m${i}`,
  kind,
  durationMs: kind === 'video' ? 4000 : null,
});

test('edit-video dùng mẫu: lấp ô trống theo thứ tự, đổi chỗ, dời, thay, bỏ', () => {
  let s = emptySlots(4);
  assert.equal(s.length, 4);
  assert.equal(filledCount(s), 0);
  assert.equal(isComplete(s), false);
  assert.equal(slotMedia(s), null);
  // Chạm ô 3 (chỉ số 2) rồi chọn 3 file: vào ô 3, 4 rồi vòng về ô 1.
  let r = fillSlots(s, [m(1), m(2), m(3)], 2);
  assert.equal(r.used, 3);
  assert.deepEqual(
    r.slots.map((x) => x?.uri ?? null),
    ['file:///m3', null, 'file:///m1', 'file:///m2'],
  );
  s = r.slots;
  assert.equal(firstEmpty(s), 1);
  // Chọn thừa: chỉ dùng số ô còn trống.
  r = fillSlots(s, [m(4), m(5)], 0);
  assert.equal(r.used, 1);
  s = r.slots;
  assert.ok(isComplete(s));
  assert.equal(firstEmpty(s), -1);
  assert.deepEqual(
    slotMedia(s)!.map((x) => x.uri),
    ['file:///m3', 'file:///m4', 'file:///m1', 'file:///m2'],
  );
  const sw = swapSlots(s, 0, 3);
  assert.deepEqual([sw[0]?.uri, sw[3]?.uri], ['file:///m2', 'file:///m3']);
  assert.equal(swapSlots(s, 1, 1), s);
  assert.equal(swapSlots(s, 0, 9), s);
  const mv = moveSlot(s, 0, 2);
  assert.deepEqual(
    mv.map((x) => x?.uri),
    ['file:///m4', 'file:///m1', 'file:///m3', 'file:///m2'],
  );
  const cl = clearSlot(s, 1);
  assert.equal(cl[1], null);
  assert.equal(filledCount(cl), 3);
  assert.equal(clearSlot(cl, 1), cl);
  assert.equal(replaceSlot(cl, 1, m(9, 'video'))[1]?.kind, 'video');
  assert.equal(replaceSlot(cl, 7, m(9)), cl);
  // Hàm không sửa mảng cũ.
  assert.equal(s[1]?.uri, 'file:///m4');
});

test('edit-video dùng mẫu: đủ N file cho N ô thì dự án có đúng N đoạn theo thứ tự ô', () => {
  for (const tpl of [handTemplates()[0], getTemplate('g1-4242')!]) {
    const n = tpl.slots.length;
    const media = Array.from({ length: n }, (_, i) => m(i, i % 3 === 1 ? 'video' : 'image'));
    const p = applyTemplate(
      tpl,
      media.map((x) => ({ uri: x.uri, kind: x.kind, durationMs: x.durationMs ?? undefined })),
      { extend: false, texts: ['Chữ của tôi'], now: 1 },
    );
    assert.equal(p.main.length, n);
    p.main.forEach((c, i) => assert.equal(c.uri, media[i].uri));
    assert.deepEqual(validateProject(p), []);
    if (tpl.texts.length) assert.equal(p.overlays?.[0]?.type === 'text' && p.overlays[0].text, 'Chữ của tôi');
  }
});

/* ------------------------------------------------------------------ Yêu thích, mới dùng, xu hướng */

test('edit-video mẫu: yêu thích bật/tắt, mới dùng không trùng và có giới hạn', () => {
  assert.deepEqual(toggleId([], 'a'), ['a']);
  assert.deepEqual(toggleId(['a', 'b'], 'a'), ['b']);
  assert.deepEqual(toggleId(['a', 'b'], 'c'), ['c', 'a', 'b']);
  assert.deepEqual(toggleId(['a', 'b'], 'c', 2), ['c', 'a']);
  assert.deepEqual(pushRecent(['a', 'b', 'c'], 'c'), ['c', 'a', 'b']);
  const many = Array.from({ length: 40 }, (_, i) => `t${i}`);
  assert.equal(pushRecent(many, 'x').length, MAX_RECENT);

  const prefs = useTemplatePrefs.getState();
  prefs.toggleFavourite('h-001');
  prefs.markUsed('g1-5');
  prefs.markUsed('h-001');
  prefs.markUsed('g1-5');
  assert.deepEqual(useTemplatePrefs.getState().favourites, ['h-001']);
  assert.deepEqual(useTemplatePrefs.getState().recent, ['g1-5', 'h-001']);
  useTemplatePrefs.getState().toggleFavourite('h-001');
  assert.deepEqual(useTemplatePrefs.getState().favourites, []);
});

test('edit-video dự án: đổi tên không đẩy dự án lên đầu, tên rỗng giữ nguyên', () => {
  const st = useProjects.getState();
  const a = st.create({ name: 'A' });
  const b = st.create({ name: 'B' });
  assert.equal(useProjects.getState().order[0], b.id);
  useProjects.getState().rename(a.id, '  Chuyến đi Đà Lạt  ');
  assert.equal(useProjects.getState().byId[a.id].name, 'Chuyến đi Đà Lạt');
  assert.equal(useProjects.getState().order[0], b.id);
  const before = useProjects.getState().byId[a.id];
  useProjects.getState().rename(a.id, '   ');
  assert.equal(useProjects.getState().byId[a.id], before);
  useProjects.getState().rename('khong-co', 'X');
  const copy = useProjects.getState().duplicate(a.id)!;
  assert.equal(copy.name, 'Chuyến đi Đà Lạt (bản sao)');
  assert.notEqual(copy.id, a.id);
});

test('edit-video mẫu: xu hướng xoay theo tuần, ổn định trong tuần, mã hợp lệ không trùng', () => {
  // Thứ Hai 14/12/2026 và Chủ nhật 20/12/2026 cùng tuần; thứ Hai 21/12 sang tuần mới.
  const mon = weekIndex(new Date(2026, 11, 14, 8));
  assert.equal(weekIndex(new Date(2026, 11, 20, 23, 59)), mon);
  assert.equal(weekIndex(new Date(2026, 11, 21, 0, 1)), mon + 1);
  const a = trendingIds(mon, 6);
  assert.deepEqual(trendingIds(mon, 6), a);
  assert.equal(a.length, 6);
  assert.equal(new Set(a).size, 6);
  for (const id of a) assert.ok(getTemplate(id), id);
  assert.ok(a.some((id) => id.startsWith('h-')) && a.some((id) => id.startsWith('g1-')));
  // Không lặp mẫu nổi bật (10 mẫu tay đầu).
  const featured = new Set(
    handTemplates()
      .slice(0, 10)
      .map((x) => x.id),
  );
  assert.ok(a.every((id) => !featured.has(id)));
  assert.notDeepEqual(trendingIds(mon + 1, 6), a);
  const th = trendingThemes(mon, 6);
  assert.equal(th.length, 6);
  assert.equal(new Set(th.map((x) => x.id)).size, 6);
});
