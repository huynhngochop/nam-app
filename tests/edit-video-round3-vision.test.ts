import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';
import {
  ANALYSIS_FPS,
  ANALYSIS_MAX_SAMPLES,
  EVMASK_HEADER_BYTES,
  FACE_MAX,
  FACE_OVAL_POINTS,
  MASK_LONG_SIDE,
  analysisFps,
  encodeEvmask,
  faceTrackAt,
  indexEvmask,
  maskFrameAt,
  maskSize,
  normalizeDetectedFace,
  parseFaceTrack,
  readEvmaskHeader,
  serializeFaceTrack,
  stillFaceTrack,
  writeEvmaskHeader,
  type FaceTrackData,
  type FaceTrackFace,
} from '../apps/edit-video/src/ai/tracks';
import { DEFAULT_STYLE_ID, STYLE_PRESETS, findStyle } from '../apps/edit-video/src/ai/styles';
import {
  analyzeOptionsJson,
  clampStrength,
  createVision,
  toEnhanceResult,
  type NativeVision,
} from '../apps/edit-video/src/ai/vision';
import { AiError, toAiError } from '../apps/edit-video/src/ai/errors';
import { aiMetaOf, buildImageProject } from '../apps/edit-video/src/ai/projects';
import { makeReport } from '../apps/edit-video/src/ai/report';
import { needsConsent } from '../apps/edit-video/src/ai/consent';
import type { DetectedFace, FaceDetection } from '../apps/edit-video/src/ai/types';

const APP = join(__dirname, '..', 'apps', 'edit-video');
const ASSETS = join(APP, 'modules', 'ai-vision', 'android', 'src', 'main', 'assets', 'ai-vision');

// ---------------------------------------------------------------------------------------------
// .evmask

test('maskSize: giữ tỉ lệ, cạnh dài 256', () => {
  assert.deepEqual(maskSize(1920, 1080), { width: 256, height: 144 });
  assert.deepEqual(maskSize(1080, 1920), { width: 144, height: 256 });
  assert.deepEqual(maskSize(500, 500), { width: 256, height: 256 });
  assert.deepEqual(maskSize(0, 0), { width: MASK_LONG_SIDE, height: MASK_LONG_SIDE });
  const s = maskSize(4000, 10);
  assert.ok(s.height >= 1);
});

test('analysisFps: 10 mẫu/giây, đoạn dài thì thưa hơn, không quá 3000 mẫu', () => {
  assert.equal(analysisFps(60_000), ANALYSIS_FPS);
  assert.equal(analysisFps(300_000), ANALYSIS_FPS);
  const long = analysisFps(600_000);
  assert.ok(long < ANALYSIS_FPS);
  assert.ok(Math.abs(long * 600 - ANALYSIS_MAX_SAMPLES) < 1e-6);
});

test('đầu file .evmask đúng 16 byte, little-endian, đọc lại được', () => {
  const h = writeEvmaskHeader({ version: 1, width: 256, height: 144, frames: 3, fps: 10 });
  assert.equal(h.length, EVMASK_HEADER_BYTES);
  assert.equal(String.fromCharCode(h[0], h[1], h[2], h[3]), 'EVMK');
  assert.equal(h[4] | (h[5] << 8), 1);
  assert.equal(h[6] | (h[7] << 8), 256);
  assert.equal(h[8] | (h[9] << 8), 144);
  assert.equal(h[10] | (h[11] << 8), 3);
  assert.equal(new DataView(h.buffer).getFloat32(12, true), 10);
  assert.deepEqual(readEvmaskHeader(h), { version: 1, width: 256, height: 144, frames: 3, fps: 10 });
});

test('readEvmaskHeader từ chối file sai', () => {
  assert.equal(readEvmaskHeader(new Uint8Array(8)), null);
  const bad = writeEvmaskHeader({ version: 1, width: 256, height: 144, frames: 1, fps: 10 });
  bad[0] = 'X'.charCodeAt(0);
  assert.equal(readEvmaskHeader(bad), null);
  assert.equal(readEvmaskHeader(writeEvmaskHeader({ version: 2, width: 256, height: 1, frames: 1, fps: 1 })), null);
  assert.equal(readEvmaskHeader(writeEvmaskHeader({ version: 1, width: 300, height: 1, frames: 1, fps: 1 })), null);
});

test('encodeEvmask → indexEvmask: khung zlib giải nén ra đúng W×H byte và thời điểm nguồn', () => {
  const w = 16;
  const h = 9;
  const frames = [0, 100, 200].map((t, k) => ({
    timeMs: 1000 + t,
    data: Uint8Array.from({ length: w * h }, (_, i) => (i * (k + 1)) & 255),
  }));
  const file = encodeEvmask({ width: w, height: h, fps: 10 }, frames, (raw) => new Uint8Array(deflateSync(raw)));
  const idx = indexEvmask(file);
  assert.ok(idx);
  assert.equal(idx.header.frames, 3);
  assert.deepEqual(
    idx.frames.map((f) => f.timeMs),
    [1000, 1100, 1200],
  );
  for (let k = 0; k < 3; k++) {
    const ref = idx.frames[k];
    const raw = inflateSync(file.subarray(ref.offset, ref.offset + ref.length));
    assert.deepEqual(new Uint8Array(raw), frames[k].data);
  }
  // Cắt cụt file thì không đọc.
  assert.equal(indexEvmask(file.subarray(0, file.length - 3)), null);
  assert.throws(() =>
    encodeEvmask({ width: w, height: h, fps: 10 }, [{ timeMs: 0, data: new Uint8Array(3) }], (r) => r),
  );
});

test('maskFrameAt: khung gần nhất có thời điểm ≤ t', () => {
  const f = [{ timeMs: 100 }, { timeMs: 200 }, { timeMs: 300 }];
  assert.equal(maskFrameAt(f, 0), 0);
  assert.equal(maskFrameAt(f, 100), 0);
  assert.equal(maskFrameAt(f, 199), 0);
  assert.equal(maskFrameAt(f, 200), 1);
  assert.equal(maskFrameAt(f, 10_000), 2);
  assert.equal(maskFrameAt([], 5), -1);
});

// ---------------------------------------------------------------------------------------------
// .evface

function face(cx: number, cy: number): FaceTrackFace {
  const oval: [number, number][] = [];
  for (let i = 0; i < FACE_OVAL_POINTS; i++) {
    const a = (2 * Math.PI * i) / FACE_OVAL_POINTS;
    oval.push([cx + 0.1 * Math.cos(a), cy + 0.12 * Math.sin(a)]);
  }
  return {
    box: [cx - 0.1, cy - 0.12, 0.2, 0.24],
    oval,
    le: [cx + 0.04, cy - 0.03, 0.015],
    re: [cx - 0.04, cy - 0.03, 0.015],
    nose: [cx, cy + 0.02],
    mouth: [cx, cy + 0.07],
  };
}

test('parseFaceTrack: đọc JSON đúng dạng, bỏ mặt hỏng, tối đa 3 mặt, xếp theo thời gian', () => {
  const broken = { box: [0, 0, 0.1, 0.1], oval: [[0, 0]] };
  const src = {
    v: 1,
    w: 1080,
    h: 1920,
    samples: [
      { t: 200, faces: [face(0.5, 0.5)] },
      { t: 100, faces: [face(0.3, 0.3), broken, face(0.5, 0.5), face(0.7, 0.7), face(0.2, 0.8)] },
      { t: -5, faces: [] },
    ],
  };
  const d = parseFaceTrack(JSON.stringify(src));
  assert.ok(d);
  assert.equal(d.w, 1080);
  assert.deepEqual(
    d.samples.map((s) => s.t),
    [100, 200],
  );
  assert.equal(d.samples[0].faces.length, FACE_MAX);
  assert.equal(d.samples[0].faces[0].oval.length, FACE_OVAL_POINTS);
  assert.equal(parseFaceTrack('{'), null);
  assert.equal(parseFaceTrack({ v: 2, w: 1, h: 1, samples: [] }), null);
  assert.equal(parseFaceTrack({ v: 1, w: 0, h: 1, samples: [] }), null);
  // Ghi rồi đọc lại không đổi.
  assert.deepEqual(parseFaceTrack(serializeFaceTrack(d)), d);
});

test('faceTrackAt: nội suy giữa hai mẫu, không nội suy qua khoảng trống dài', () => {
  const track: FaceTrackData = {
    v: 1,
    w: 100,
    h: 100,
    samples: [
      { t: 0, faces: [face(0.4, 0.5)] },
      { t: 100, faces: [face(0.6, 0.5)] },
      { t: 2000, faces: [face(0.2, 0.2), face(0.8, 0.8)] },
    ],
  };
  const mid = faceTrackAt(track, 50);
  assert.equal(mid.length, 1);
  assert.ok(Math.abs(mid[0].nose[0] - 0.5) < 1e-9);
  assert.deepEqual(faceTrackAt(track, -10), track.samples[0].faces);
  assert.deepEqual(faceTrackAt(track, 99_999), track.samples[2].faces);
  // Khoảng 100 → 2000 ms dài hơn 400 ms: lấy mẫu gần hơn.
  assert.deepEqual(faceTrackAt(track, 300), track.samples[1].faces);
  assert.equal(faceTrackAt(track, 1900).length, 2);
  assert.deepEqual(faceTrackAt({ v: 1, w: 1, h: 1, samples: [] }, 0), []);
});

function detected(x: number, y: number, w: number, h: number, withContours: boolean): DetectedFace {
  const pts = (n: number, cx: number, cy: number, r: number) => {
    const a: number[] = [];
    for (let i = 0; i < n; i++) {
      const t = (2 * Math.PI * i) / n;
      a.push(cx + r * Math.cos(t), cy + r * Math.sin(t));
    }
    return a;
  };
  return {
    box: [x, y, w, h],
    contours: withContours
      ? {
          face: pts(36, x + w / 2, y + h / 2, w / 2),
          leftEye: pts(16, x + w * 0.68, y + h * 0.4, w * 0.08),
          rightEye: pts(16, x + w * 0.32, y + h * 0.4, w * 0.08),
          noseBottom: [x + w * 0.45, y + h * 0.6, x + w * 0.5, y + h * 0.62, x + w * 0.55, y + h * 0.6],
          upperLipBottom: [x + w * 0.45, y + h * 0.78, x + w * 0.55, y + h * 0.78],
          lowerLipTop: [x + w * 0.45, y + h * 0.8, x + w * 0.55, y + h * 0.8],
        }
      : {},
  } as unknown as DetectedFace;
}

test('normalizeDetectedFace và stillFaceTrack: toạ độ 0..1, đủ 36 điểm viền, tối đa 3 mặt lớn nhất', () => {
  const f = normalizeDetectedFace(detected(100, 200, 400, 500, true), 1000, 1000);
  assert.equal(f.oval.length, FACE_OVAL_POINTS);
  assert.deepEqual(f.box, [0.1, 0.2, 0.4, 0.5]);
  assert.ok(Math.abs(f.le[0] - 0.372) < 1e-3);
  assert.ok(f.le[2] > 0 && f.le[2] < 0.1);
  assert.ok(Math.abs(f.nose[0] - 0.3) < 1e-3);
  // Không có đường viền: elip trong khung mặt.
  const g = normalizeDetectedFace(detected(0, 0, 500, 500, false), 1000, 1000);
  assert.equal(g.oval.length, FACE_OVAL_POINTS);
  for (const [x, y] of g.oval) assert.ok(x >= -0.5 && x <= 1.5 && y >= -0.5 && y <= 1.5);

  const det = {
    width: 1000,
    height: 1000,
    faces: [10, 300, 50, 200].map((s, i) => detected(i * 200, 0, s, s, true)),
  } as unknown as FaceDetection;
  const t = stillFaceTrack(det);
  assert.equal(t.samples.length, 1);
  assert.equal(t.samples[0].t, 0);
  assert.equal(t.samples[0].faces.length, 3);
  assert.equal(t.samples[0].faces[0].box[2], 0.3);
  assert.ok(parseFaceTrack(serializeFaceTrack(t)));
});

// ---------------------------------------------------------------------------------------------
// Phong cách tranh

test('STYLE_PRESETS: 8–12 mẫu, mã duy nhất, có tên và nguồn, khớp styles.json và ảnh nhỏ', () => {
  assert.ok(STYLE_PRESETS.length >= 8 && STYLE_PRESETS.length <= 12);
  const ids = new Set(STYLE_PRESETS.map((s) => s.id));
  assert.equal(ids.size, STYLE_PRESETS.length);
  for (const s of STYLE_PRESETS) {
    assert.match(s.id, /^[a-z0-9-]+$/);
    assert.ok(s.name.length > 0 && s.source.length > 0);
    assert.ok(existsSync(join(APP, 'src', 'ai', 'style-thumbs', `${s.id}.webp`)), s.id);
  }
  assert.ok(findStyle(DEFAULT_STYLE_ID));
  assert.equal(findStyle('khong-co'), undefined);
  const json = JSON.parse(readFileSync(join(ASSETS, 'styles.json'), 'utf8')) as {
    v: number;
    size: number;
    styles: Record<string, number[]>;
  };
  assert.equal(json.size, 100);
  assert.deepEqual(Object.keys(json.styles).sort(), [...ids].sort());
  for (const v of Object.values(json.styles)) {
    assert.equal(v.length, 100);
    assert.ok(v.every((x) => Number.isFinite(x)));
  }
  const thumbs = readFileSync(join(APP, 'src', 'ai', 'styleThumbs.ts'), 'utf8');
  for (const id of ids) assert.ok(thumbs.includes(`./style-thumbs/${id}.webp`), id);
});

test('mô hình gộp trong APK có đủ và nhỏ (tổng dưới 5 MB)', () => {
  const names = [
    'selfie_segmenter.tflite',
    'selfie_segmenter_landscape.tflite',
    'style_transfer.tflite',
    'realesr_x4v3.tflite',
    // Tìm mặt khi mô-đun ML Kit chưa tải (làm đẹp chạy không mạng).
    'face_detection_full_range.tflite',
  ];
  let total = 0;
  for (const n of names) {
    const p = join(ASSETS, n);
    assert.ok(existsSync(p), n);
    const b = readFileSync(p);
    // Định danh FlatBuffer của TFLite ở byte 4..7.
    assert.equal(b.subarray(4, 8).toString('latin1'), 'TFL3', n);
    total += statSync(p).size;
  }
  assert.ok(total < 5 * 1024 * 1024, `tổng ${total}`);
});

test('clampStrength và analyzeOptionsJson', () => {
  assert.equal(clampStrength(undefined), 1);
  assert.equal(clampStrength(Number.NaN), 1);
  assert.equal(clampStrength(0), 0.2);
  assert.equal(clampStrength(5), 1);
  assert.equal(clampStrength(0.5), 0.5);
  assert.deepEqual(JSON.parse(analyzeOptionsJson({ mask: true, face: false })), { mask: true, face: false });
  assert.deepEqual(JSON.parse(analyzeOptionsJson({ mask: true, face: true, trimInMs: 1000.4, trimOutMs: 5000 })), {
    mask: true,
    face: true,
    trimInMs: 1000,
    trimOutMs: 5000,
  });
  const bad = (o: Parameters<typeof analyzeOptionsJson>[0]) =>
    assert.throws(
      () => analyzeOptionsJson(o),
      (e: unknown) => e instanceof AiError && e.code === 'BAD_VIDEO',
    );
  bad({ mask: true, face: false, trimInMs: -1 });
  bad({ mask: true, face: false, trimOutMs: 0 });
  bad({ mask: true, face: false, trimInMs: 3000, trimOutMs: 2000 });
});

// ---------------------------------------------------------------------------------------------
// Không có native (iOS, web, Expo Go) và bọc native giả

test('không có module native: available = false, mọi hàm báo UNAVAILABLE, huỷ không lỗi', async () => {
  const v = createVision(null);
  assert.equal(v.available, false);
  const isUnavailable = (e: unknown) => e instanceof AiError && e.code === 'UNAVAILABLE';
  await assert.rejects(v.analyzeVideo('file:///a.mp4', { mask: true, face: false }), isUnavailable);
  await assert.rejects(v.styleImage('file:///a.jpg', DEFAULT_STYLE_ID), isUnavailable);
  await assert.rejects(v.enhanceImage('file:///a.jpg'), isUnavailable);
  v.cancelAnalyzeVideo();
  v.cancelEnhance();
});

function fakeNative(over: Partial<NativeVision> = {}) {
  const calls: string[] = [];
  const listeners = new Map<string, (p: never) => void>();
  const n: NativeVision = {
    async analyzeVideo(uri, json) {
      calls.push(`analyze ${uri} ${json}`);
      listeners.get('onVideoProgress')?.({ percent: 50 } as never);
      return { maskUri: 'file:///t/a.evmask', faceUri: 'file:///t/a.evface', width: 1080, height: 1920 };
    },
    cancelAnalyzeVideo() {
      calls.push('cancel');
    },
    async styleImage(uri, id, s) {
      calls.push(`style ${uri} ${id} ${s}`);
      return { uri: 'file:///c/style.jpg', width: 960, height: 720 };
    },
    async enhanceImage(uri) {
      calls.push(`enhance ${uri}`);
      listeners.get('onEnhanceProgress')?.({ percent: 30 } as never);
      return { uri: 'file:///c/e.jpg', width: 400, height: 400, gpu: true, method: 'ai' };
    },
    cancelEnhance() {
      calls.push('cancelEnhance');
    },
    addListener(event, cb) {
      listeners.set(event, cb);
      return { remove: () => listeners.delete(event) };
    },
    ...over,
  };
  return { n, calls, listeners };
}

test('analyzeVideo: chỉ trả rãnh được hỏi, tải bộ tìm mặt trước khi cần, tiến độ theo giai đoạn', async () => {
  const { n, calls, listeners } = fakeNative();
  let ensured = 0;
  const v = createVision(n, {
    ensureFaceModel: async (p) => {
      ensured++;
      p(100);
    },
  });
  const seen: string[] = [];
  const r = await v.analyzeVideo('file:///v.mp4', { mask: true, face: false }, (p, s) => seen.push(`${s}:${p}`));
  assert.deepEqual(r, { maskUri: 'file:///t/a.evmask' });
  assert.equal(ensured, 0);
  assert.deepEqual(seen, ['analyze:50']);
  assert.equal(listeners.size, 0);

  seen.length = 0;
  const r2 = await v.analyzeVideo('file:///v.mp4', { mask: false, face: true, trimInMs: 0, trimOutMs: 2000 }, (p, s) =>
    seen.push(`${s}:${p}`),
  );
  assert.deepEqual(r2, { faceUri: 'file:///t/a.evface' });
  assert.equal(ensured, 1);
  assert.deepEqual(seen, ['model:0', 'model:100', 'analyze:50']);
  assert.ok(calls.some((c) => c.includes('"trimOutMs":2000')));

  assert.deepEqual(await v.analyzeVideo('file:///v.mp4', { mask: false, face: false }), {});
});

test('analyzeVideo: tải mô hình mặt hỏng (không mạng) vẫn chạy native, huỷ thì dừng', async () => {
  const { n, calls } = fakeNative();
  let fail = 'MODEL_DOWNLOAD_FAILED';
  const v = createVision(n, {
    ensureFaceModel: async () => {
      throw Object.assign(new Error('Tải bộ nhận diện không thành công'), { code: fail });
    },
  });
  const r = await v.analyzeVideo('file:///v.mp4', { mask: false, face: true });
  assert.deepEqual(r, { faceUri: 'file:///t/a.evface' });
  const before = calls.length;
  fail = 'CANCELLED';
  await assert.rejects(v.analyzeVideo('file:///v.mp4', { mask: false, face: true }), (e: { code?: string }) => {
    assert.equal(e.code, 'CANCELLED');
    return true;
  });
  assert.equal(calls.length, before);
});

test('analyzeVideo: lỗi native thành AiError có mã, lệnh sau vẫn chạy', async () => {
  let first = true;
  const { n } = fakeNative({
    async analyzeVideo() {
      if (first) {
        first = false;
        throw Object.assign(new Error('huỷ'), { code: 'ERR_CANCELLED' });
      }
      return { maskUri: 'file:///m.evmask' };
    },
  });
  const v = createVision(n);
  const a = v.analyzeVideo('file:///v.mp4', { mask: true, face: false });
  const b = v.analyzeVideo('file:///v.mp4', { mask: true, face: false });
  await assert.rejects(a, (e: unknown) => e instanceof AiError && e.code === 'CANCELLED');
  assert.deepEqual(await b, { maskUri: 'file:///m.evmask' });
  v.cancelAnalyzeVideo();
});

test('styleImage: kiểm mã mẫu, kẹp độ đậm', async () => {
  const { n, calls } = fakeNative();
  const v = createVision(n);
  const r = await v.styleImage('file:///a.jpg', 'great-wave', { strength: 3 });
  assert.equal(r.uri, 'file:///c/style.jpg');
  assert.equal(calls.at(-1), 'style file:///a.jpg great-wave 1');
  await assert.rejects(
    v.styleImage('file:///a.jpg', 'khong-co'),
    (e: unknown) => e instanceof AiError && e.code === 'BAD_STYLE',
  );
});

test('enhanceImage: tiến độ, cách làm (ai/basic), lỗi thiếu file', async () => {
  const { n } = fakeNative();
  const v = createVision(n);
  const seen: number[] = [];
  const r = await v.enhanceImage('file:///a.jpg', (p) => seen.push(p));
  assert.deepEqual(seen, [30]);
  assert.equal(r.method, 'ai');
  assert.equal(r.gpu, true);
  assert.deepEqual(toEnhanceResult({ uri: 'file:///x.jpg', width: 4, height: 8, method: 'basic' }), {
    uri: 'file:///x.jpg',
    width: 4,
    height: 8,
    gpu: false,
    method: 'basic',
  });
  assert.equal(toEnhanceResult({ uri: 'file:///x.jpg' }).method, 'ai');
  assert.throws(
    () => toEnhanceResult({}),
    (e: unknown) => e instanceof AiError && e.code === 'UNKNOWN',
  );
});

test('toAiError nhận mã mới của đợt 3', () => {
  assert.equal(toAiError({ code: 'ERR_BAD_VIDEO' }).code, 'BAD_VIDEO');
  assert.equal(toAiError({ code: 'BAD_STYLE' }).code, 'BAD_STYLE');
  assert.equal(toAiError({ code: 'CANCELLED' }).code, 'CANCELLED');
  assert.equal(toAiError({ code: 'LA' }).code, 'UNKNOWN');
});

// ---------------------------------------------------------------------------------------------
// Dự án và báo cáo

test('dự án từ phong cách tranh có nhãn AI (gỡ được); làm nét thì không gắn nhãn', () => {
  const image = { uri: 'file:///c/a.jpg', width: 1080, height: 1920 };
  const style = buildImageProject({ id: 's', name: 'S', now: 1, image, kind: 'style' });
  assert.equal(aiMetaOf(style).aiLabel, true);
  assert.notEqual(aiMetaOf(style).aiLocked, true);
  assert.equal(style.overlays?.length, 1);
  const enh = buildImageProject({ id: 'e', name: 'E', now: 1, image, kind: 'enhance' });
  assert.equal(aiMetaOf(enh).aiLabel, undefined);
  assert.equal(enh.overlays?.length ?? 0, 0);
  assert.equal(enh.main.length, 1);
});

test('báo cáo nhận hai công cụ mới, không cần màn cam kết khuôn mặt', () => {
  assert.equal(makeReport('style', 'bad-result', '', 1)?.tool, 'style');
  assert.equal(makeReport('enhance', 'bad-result', '', 1)?.tool, 'enhance');
  assert.equal(needsConsent('style', null), false);
  assert.equal(needsConsent('enhance', null), false);
});
