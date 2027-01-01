import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { MainClip, Project } from '../apps/edit-video/src/engine/types';
import { createSpeechApi, parseRawTranscript, type NativeSpeech } from '../apps/edit-video/src/speech/api';
import {
  bufferRangeToProject,
  bufferToProjectMs,
  planAudio,
  segmentIndexAt,
  MIN_SEGMENT_MS,
} from '../apps/edit-video/src/speech/timing';
import {
  captionLinesFromTranscript,
  isLikelyHallucination,
  maxCharsFor,
  normalizeWords,
  splitLines,
  wordsFromTranscript,
} from '../apps/edit-video/src/speech/lines';
import {
  CAPTION_ID_PREFIX,
  CAPTION_STYLES,
  CAPTION_Z,
  DEFAULT_CAPTION_STYLE_ID,
  buildCaptionOverlays,
  captionPosition,
  findCaptionStyle,
  isCaptionOverlay,
} from '../apps/edit-video/src/speech/styles';
import { CAPTION_MODEL, formatMb } from '../apps/edit-video/src/speech/model';
import { SpeechError, toSpeechError, type CaptionLine, type RawTranscript } from '../apps/edit-video/src/speech/types';
import { hasVietnameseVoice, sortVoices } from '../apps/edit-video/src/speech/voices';
import { languageName, speech } from '../apps/edit-video/src/i18n/speech';
import { FONTS } from '../apps/edit-video/src/templates/library';

// ---------------------------------------------------------------------------------------------------------------
// Dữ liệu mẫu

function video(id: string, trimInMs: number, trimOutMs: number, extra: Partial<MainClip> = {}): MainClip {
  return { id, type: 'video', uri: `file:///v/${id}.mp4`, trimInMs, trimOutMs, ...extra } as MainClip;
}

function image(id: string, durationMs: number): MainClip {
  return { id, type: 'image', uri: `file:///v/${id}.jpg`, durationMs } as MainClip;
}

function project(main: MainClip[], aspect: Project['canvas']['aspect'] = '9:16'): Pick<Project, 'main' | 'canvas'> {
  return { main, canvas: { aspect } as Project['canvas'] };
}

const word = (text: string, startMs: number, endMs: number) => ({ text, startMs, endMs });

// ---------------------------------------------------------------------------------------------------------------
// Thời gian: clip → dự án

test('planAudio: chỉ clip video có tiếng, đúng phần đã cắt, nối liền trong file ghép', () => {
  const plan = planAudio(
    project([
      video('a', 1000, 5000), // 4 s ở 1x → dự án 0..4000
      image('img', 2000), // dự án 4000..6000, không có tiếng
      video('b', 0, 6000, { speed: 2 }), // 6 s nguồn ở 2x → dự án 6000..9000
      video('mute', 0, 3000, { volume: 0 }), // dự án 9000..12000, tắt tiếng
      video('rev', 0, 1000, { reverse: true }), // dự án 12000..13000, phát ngược
      video('tiny', 0, MIN_SEGMENT_MS - 1), // quá ngắn
      video('c', 500, 2500, { speed: 0.5 }), // 2 s nguồn ở 0,5x → 4 s
    ]),
  );
  assert.deepEqual(
    plan.segments.map((s) => s.clipId),
    ['a', 'b', 'c'],
  );
  const [a, b, c] = plan.segments;
  assert.deepEqual(
    [a.fromMs, a.toMs, a.bufStartMs, a.bufEndMs, a.projectStartMs, a.projectEndMs],
    [1000, 5000, 0, 4000, 0, 4000],
  );
  assert.deepEqual(
    [b.fromMs, b.toMs, b.bufStartMs, b.bufEndMs, b.projectStartMs, b.projectEndMs],
    [0, 6000, 4000, 10000, 6000, 9000],
  );
  assert.equal(b.speed, 2);
  const tinyStart = 13000;
  const cStart = tinyStart + (MIN_SEGMENT_MS - 1);
  assert.deepEqual([c.bufStartMs, c.bufEndMs, c.projectStartMs, c.projectEndMs], [10000, 12000, cStart, cStart + 4000]);
  assert.equal(plan.totalMs, 12000);
});

test('bufferToProjectMs: đổi theo cắt và tốc độ, kẹp trong clip', () => {
  const plan = planAudio(project([video('a', 1000, 5000), image('img', 2000), video('b', 0, 6000, { speed: 2 })]));
  assert.equal(bufferToProjectMs(plan, 0), 0);
  assert.equal(bufferToProjectMs(plan, 2500), 2500);
  // 2 s vào clip b (nguồn) ở 2x = 1 s trên dự án, clip b bắt đầu ở 6000.
  assert.equal(bufferToProjectMs(plan, 6000), 7000);
  assert.equal(bufferToProjectMs(plan, 10000), 9000);
  // Ngoài file: kẹp vào đoạn gần nhất.
  assert.equal(bufferToProjectMs(plan, 99999), 9000);
  assert.equal(segmentIndexAt(plan, 3999), 0);
  assert.equal(segmentIndexAt(plan, 4000), 1);
  assert.equal(segmentIndexAt(planAudio(project([])), 10), -1);
});

test('bufferRangeToProject: chữ vắt qua chỗ nối bị cắt ở cuối clip trước', () => {
  const plan = planAudio(project([video('a', 0, 3000), video('b', 0, 3000, { speed: 2 })]));
  assert.deepEqual(bufferRangeToProject(plan, 2800, 3300), { startMs: 2800, endMs: 3000 });
  assert.deepEqual(bufferRangeToProject(plan, 3200, 3600), { startMs: 3100, endMs: 3300 });
  // t1 < t0 không ra độ dài âm.
  assert.deepEqual(bufferRangeToProject(plan, 1000, 900), { startMs: 1000, endMs: 1000 });
});

// ---------------------------------------------------------------------------------------------------------------
// Chia dòng

test('splitLines: ngắt ở cuối câu, khi ngừng nói lâu và khi quá dài', () => {
  const words = [
    word('Xin', 0, 300),
    word('chào', 300, 600),
    word('các', 600, 800),
    word('bạn.', 800, 1100),
    word('Hôm', 1200, 1400),
    word('nay', 1400, 1600),
    // ngừng 2 giây
    word('trời', 3600, 3900),
    word('đẹp', 3900, 4200),
  ];
  const lines = splitLines(words, { maxChars: 26 });
  assert.deepEqual(
    lines.map((l) => l.text),
    ['Xin chào các bạn.', 'Hôm nay', 'trời đẹp'],
  );
  for (const l of lines) {
    assert.equal(l.words.map((w) => w.text).join(' '), l.text);
    assert.ok(l.endMs > l.startMs);
    assert.equal(l.startMs, l.words[0].startMs);
  }
  // Dòng không chồng lên dòng sau.
  for (let i = 0; i + 1 < lines.length; i++) assert.ok(lines[i].endMs <= lines[i + 1].startMs);

  const long = Array.from({ length: 30 }, (_, i) => word(`chữ${i}`, i * 200, i * 200 + 180));
  const split = splitLines(long, { maxChars: 20 });
  assert.ok(split.length > 1);
  for (const l of split) assert.ok([...l.text].length <= 20 + 6, l.text);
});

test('splitLines: không để một chữ lẻ một dòng nếu kéo về dòng trước được', () => {
  const words = [word('một', 0, 200), word('hai', 200, 400), word('ba', 400, 600), word('bốn', 600, 800)];
  const lines = splitLines(words, { maxChars: 11 });
  assert.equal(lines.length, 1);
  assert.equal(lines[0].text, 'một hai ba bốn');
});

test('maxCharsFor: khung dọc ngắn hơn khung ngang', () => {
  assert.ok(maxCharsFor('9:16') < maxCharsFor('1:1'));
  assert.ok(maxCharsFor('1:1') < maxCharsFor('16:9'));
});

test('normalizeWords: sắp theo thời gian, không chồng nhau, chữ ngắn nhất 60 ms', () => {
  const ws = normalizeWords([word('b', 500, 520), word('a', 0, 600), word(' ', 10, 20)]);
  assert.deepEqual(
    ws.map((w) => w.text),
    ['a', 'b'],
  );
  assert.ok(ws[0].endMs <= ws[1].startMs);
  assert.ok(ws[1].endMs - ws[1].startMs >= 60);
});

const RAW: RawTranscript = {
  lang: 'vi',
  segments: [
    {
      t0: 0,
      t1: 2000,
      ns: 0.05,
      words: [
        { w: 'Xin', t0: 0, t1: 300, p: 0.9 },
        { w: 'chào', t0: 300, t1: 700, p: 0.9 },
        { w: ',', t0: 700, t1: 720, p: 0.5 },
        { w: 'mọi', t0: 800, t1: 1000, p: 0.8 },
        { w: 'người!', t0: 1000, t1: 1400, p: 0.8 },
      ],
    },
    {
      t0: 2000,
      t1: 4000,
      ns: 0.9,
      words: [
        { w: 'Hãy', t0: 2000, t1: 2300, p: 0.2 },
        { w: 'subscribe', t0: 2300, t1: 2900, p: 0.2 },
      ],
    },
  ],
};

test('wordsFromTranscript: gộp dấu câu đứng riêng, bỏ đoạn bịa, đổi về thời gian dự án', () => {
  // Clip cắt từ giây 1, tốc độ 2x: chữ ở 1000 ms của file ghép nằm ở 500 ms trên dự án.
  const plan = planAudio(project([video('a', 1000, 5000, { speed: 2 })]));
  const ws = wordsFromTranscript(RAW, plan);
  assert.deepEqual(
    ws.map((w) => w.text),
    ['Xin', 'chào,', 'mọi', 'người!'],
  );
  assert.equal(ws[3].startMs, 500);
  assert.equal(ws[3].endMs, 700);
  assert.ok(isLikelyHallucination(RAW.segments[1]));
  assert.ok(!isLikelyHallucination(RAW.segments[0]));
  const lines = captionLinesFromTranscript(RAW, plan, { maxChars: 26 });
  assert.equal(lines.length, 1);
  assert.equal(lines[0].text, 'Xin chào, mọi người!');
});

test('isLikelyHallucination: vòng lặp một chữ', () => {
  const words = Array.from({ length: 10 }, (_, i) => ({ w: 'à', t0: i * 100, t1: i * 100 + 90, p: 0.9 }));
  assert.ok(isLikelyHallucination({ t0: 0, t1: 1000, ns: 0, words }));
});

test('parseRawTranscript: bỏ phần sai kiểu, JSON hỏng ra SpeechError', () => {
  const r = parseRawTranscript(
    JSON.stringify({
      lang: 'vi',
      segments: [{ t0: 0, t1: 1, ns: 'x', words: [{ w: 'a', t0: 0, t1: 5 }, { w: 3 }] }, { nope: 1 }],
    }),
  );
  assert.equal(r.segments.length, 1);
  assert.deepEqual(r.segments[0].words, [{ w: 'a', t0: 0, t1: 5, p: 1 }]);
  assert.equal(r.segments[0].ns, 0);
  assert.throws(
    () => parseRawTranscript('{'),
    (e) => e instanceof SpeechError && e.code === 'TRANSCRIBE_FAILED',
  );
});

// ---------------------------------------------------------------------------------------------------------------
// Lớp phụ đề

const LINES: CaptionLine[] = [
  {
    startMs: 0,
    endMs: 1500,
    text: 'xin chào',
    words: [word('xin', 0, 500), word('chào', 500, 1200)],
  },
  {
    startMs: 2000,
    endMs: 3000,
    text: 'đi thôi',
    words: [word('đi', 2000, 2400), word('thôi', 2500, 2900)],
  },
];

test('CAPTION_STYLES: 8–12 kiểu, mã riêng, phông có trong app, luôn có màu và độ phóng chữ đang đọc', () => {
  assert.ok(CAPTION_STYLES.length >= 8 && CAPTION_STYLES.length <= 12);
  assert.equal(new Set(CAPTION_STYLES.map((s) => s.id)).size, CAPTION_STYLES.length);
  assert.ok(findCaptionStyle(DEFAULT_CAPTION_STYLE_ID));
  for (const s of CAPTION_STYLES) {
    assert.ok(s.name.length > 0);
    if (s.fontId)
      assert.ok(
        FONTS.some((f) => f.id === s.fontId),
        s.fontId,
      );
    assert.match(s.style.activeColor, /^#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/);
    assert.ok(s.style.activeScale >= 1 && s.style.activeScale <= 1.5);
    assert.ok((s.style.maxWidth ?? 0.9) <= 0.9);
  }
});

test('buildCaptionOverlays: mỗi dòng một lớp chữ có words, nằm vùng an toàn phía dưới', () => {
  let n = 0;
  const out = buildCaptionOverlays(LINES, 'karaoke-yellow', { makeId: () => `cap-${++n}`, fontUri: 'file:///f.ttf' });
  assert.equal(out.length, 2);
  const [a] = out;
  assert.equal(a.type, 'text');
  assert.equal(a.id, 'cap-1');
  assert.equal(a.text, 'xin chào');
  assert.equal(a.words?.map((w) => w.text).join(' '), a.text);
  assert.deepEqual([a.startMs, a.endMs], [0, 1500]);
  assert.equal(a.style?.fontUri, 'file:///f.ttf');
  assert.equal(a.style?.activeColor, '#FFE14D');
  assert.equal(a.z, CAPTION_Z);
  assert.ok(a.position && a.position.y >= 0.7 && a.position.y <= 0.9);
  assert.ok(isCaptionOverlay(a));
  // Mỗi lớp có style riêng (sửa một lớp không đổi lớp khác).
  assert.notEqual(out[0].style, out[1].style);
});

test('buildCaptionOverlays: kiểu từng chữ ra một lớp mỗi chữ, viết hoa tiếng Việt', () => {
  const out = buildCaptionOverlays(LINES, 'word-pop');
  assert.equal(out.length, 4);
  assert.deepEqual(
    out.map((o) => o.text),
    ['XIN', 'CHÀO', 'ĐI', 'THÔI'],
  );
  for (const o of out) {
    assert.ok(o.id.startsWith(CAPTION_ID_PREFIX));
    assert.equal(o.words?.length, 1);
    assert.equal(o.words?.[0].text, o.text);
    assert.ok(o.endMs > o.startMs);
  }
  // Chữ hiện tới khi chữ sau bắt đầu, chữ cuối dòng tới hết dòng.
  assert.equal(out[0].endMs, 500);
  assert.equal(out[1].endMs, 1500);
  assert.equal(out[2].endMs, 2500);
});

test('buildCaptionOverlays: mã kiểu lạ dùng kiểu mặc định; dòng rỗng bị bỏ; vị trí theo khung', () => {
  const out = buildCaptionOverlays(
    [...LINES, { startMs: 4000, endMs: 5000, text: ' ', words: [word(' ', 4000, 5000)] }],
    'không-có',
  );
  assert.equal(out.length, 2);
  assert.equal(out[0].style?.activeColor, findCaptionStyle(DEFAULT_CAPTION_STYLE_ID)?.style.activeColor);
  assert.ok(captionPosition('bottom', '16:9').y > captionPosition('bottom', '9:16').y);
  const moved = buildCaptionOverlays(LINES, 'minimal', { position: { x: 0.5, y: 0.3 } });
  assert.deepEqual(moved[0].position, { x: 0.5, y: 0.3 });
});

// ---------------------------------------------------------------------------------------------------------------
// Không có module native (iOS, web, Expo Go, test)

test('không có native: speechAvailable false, hàm native ném UNAVAILABLE, phần thuần vẫn chạy', async () => {
  const api = createSpeechApi(null);
  assert.equal(api.speechAvailable, false);
  const unavailable = (e: unknown) => e instanceof SpeechError && e.code === 'UNAVAILABLE';
  await assert.rejects(api.captionModelStatus(), unavailable);
  await assert.rejects(api.downloadCaptionModel(), unavailable);
  await assert.rejects(api.transcribe(project([video('a', 0, 3000)]), { language: 'vi' }), unavailable);
  await assert.rejects(api.ttsVoices(), unavailable);
  await assert.rejects(api.synthesize('xin chào'), unavailable);
  assert.doesNotThrow(() => api.cancelSpeech());
});

type Listener = Parameters<NativeSpeech['addListener']>[1];

function fakeNative(over: Partial<NativeSpeech> = {}) {
  const listeners = new Set<Listener>();
  const calls: { plan?: string; language?: string; synth?: string } = {};
  const native: NativeSpeech = {
    modelStatus: async () => ({ ready: false, sizeBytes: 63_000_000 }),
    downloadModel: async () => {
      for (const l of listeners) l({ task: 'download', percent: 50, received: 10, total: 20 });
      return { ready: true, sizeBytes: 59_000_000 };
    },
    deleteModel: async () => undefined,
    transcribe: async (_spec, planJson, language) => {
      calls.plan = planJson;
      calls.language = language;
      for (const l of listeners) l({ task: 'transcribe', percent: 42 });
      return JSON.stringify(RAW);
    },
    cancel: () => undefined,
    ttsVoices: async () => [
      { id: 'en-1', name: 'en-us-x-1', language: 'en-US', quality: 300 },
      { id: 'vi-2', name: 'vi-vn-x-2', language: 'vi-VN', quality: 300 },
      { id: 'vi-1', name: 'vi-vn-x-1', language: 'vi-VN', quality: 400 },
      { id: '', name: 'bad', language: 'xx' },
    ],
    synthesize: async (text, optionsJson) => {
      calls.synth = optionsJson;
      return { uri: 'file:///c/tts.m4a', durationMs: text.length * 10.4 };
    },
    addListener: (_e, cb) => {
      listeners.add(cb);
      return { remove: () => listeners.delete(cb) };
    },
    ...over,
  };
  return { native, calls, listeners };
}

test('có native: trạng thái, tải có tiến độ, nhận giọng ra dòng theo thời gian dự án', async () => {
  const { native, calls, listeners } = fakeNative();
  const api = createSpeechApi(native);
  assert.equal(api.speechAvailable, true);
  assert.deepEqual(await api.captionModelStatus(), { ready: false, sizeBytes: CAPTION_MODEL.approxBytes });

  const seen: number[] = [];
  const st = await api.downloadCaptionModel((p) => seen.push(p.percent));
  assert.deepEqual(st, { ready: true, sizeBytes: 59_000_000 });
  assert.deepEqual(seen, [50]);
  assert.equal(listeners.size, 0, 'gỡ listener sau khi tải');

  const prog: number[] = [];
  const lines = await api.transcribe(
    project([video('a', 1000, 5000, { speed: 2 }), video('m', 0, 1000, { volume: 0 })]),
    { language: 'auto' },
    (p) => prog.push(p),
  );
  assert.deepEqual(prog, [42]);
  assert.equal(calls.language, 'auto');
  assert.deepEqual(JSON.parse(calls.plan ?? '{}'), {
    segments: [{ uri: 'file:///v/a.mp4', fromMs: 1000, toMs: 5000 }],
  });
  assert.equal(lines.length, 1);
  assert.equal(lines[0].text, 'Xin chào, mọi người!');
  assert.ok(lines[0].endMs <= 3000);
  assert.equal(listeners.size, 0);
});

test('có native: lỗi native đổi sang mã SpeechError, không có tiếng thì NO_AUDIO', async () => {
  const { native } = fakeNative({
    downloadModel: async () => {
      throw Object.assign(new Error('mất mạng'), { code: 'ERR_NO_NETWORK' });
    },
  });
  const api = createSpeechApi(native);
  await assert.rejects(api.downloadCaptionModel(), (e) => e instanceof SpeechError && e.code === 'NO_NETWORK');
  await assert.rejects(
    api.transcribe(project([image('i', 3000), video('m', 0, 3000, { volume: 0 })]), { language: 'vi' }),
    (e) => e instanceof SpeechError && e.code === 'NO_AUDIO',
  );
  assert.equal(toSpeechError({ code: 'LẠ' }).code, 'UNKNOWN');
});

test('đọc chữ: giọng tiếng Việt lên trước, tham số bị kẹp, chữ rỗng bị từ chối', async () => {
  const { native, calls } = fakeNative();
  const api = createSpeechApi(native);
  const voices = await api.ttsVoices();
  assert.deepEqual(
    voices.map((v) => v.id),
    ['vi-1', 'vi-2', 'en-1'],
  );
  assert.ok(hasVietnameseVoice(voices));
  assert.match(voices[0].name, /^Tiếng Việt · Giọng 1/);
  const r = await api.synthesize('  xin chào  ', { rate: 9, pitch: 0 });
  assert.deepEqual(JSON.parse(calls.synth ?? '{}'), { voice: null, rate: 4, pitch: 0.25 });
  assert.deepEqual(r, { uri: 'file:///c/tts.m4a', durationMs: 83 });
  await assert.rejects(api.synthesize('   '), (e) => e instanceof SpeechError && e.code === 'TTS_FAILED');
  assert.deepEqual(sortVoices([]), []);
});

test('mô hình và chữ giao diện', () => {
  assert.equal(CAPTION_MODEL.url, 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin');
  // Bản gộp trong APK: CI đặt đúng đường dẫn này (.github/scripts/fetch-caption-model.sh), đuôi .ggml để không bị nén.
  assert.equal(CAPTION_MODEL.assetPath, 'speech/ggml-base-q5_1.ggml');
  assert.ok(CAPTION_MODEL.approxBytes >= CAPTION_MODEL.minBytes && CAPTION_MODEL.approxBytes <= CAPTION_MODEL.maxBytes);
  assert.equal(formatMb(CAPTION_MODEL.approxBytes), '57 MB');
  assert.equal(languageName('vi-VN'), 'Tiếng Việt');
  assert.equal(speech.captions.progress(150), 'Đang tạo phụ đề… 100%');
  assert.ok(speech.model.download.includes('57 MB'));
});
