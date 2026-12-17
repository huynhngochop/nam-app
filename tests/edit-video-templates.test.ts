import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTemplate,
  clipLengthMs,
  restyleProject,
  getTemplate,
  handTemplates,
  listTemplates,
  parseQuery,
  suggestForMedia,
  templateCard,
  templateCount,
  themeCounts,
  warmTemplateIndex,
  GEN_COUNT,
  generatorStats,
} from '../apps/edit-video/src/templates';
import { handParseErrors } from '../apps/edit-video/src/templates/catalog';
import { generate, genId, parseGenId, permute } from '../apps/edit-video/src/templates/generator';
import { parseHandTemplates } from '../apps/edit-video/src/templates/dsl';
import { validateLibrary, validateTemplate } from '../apps/edit-video/src/templates/validate';
import { FILTERS, FONTS, TEXT_ANIMS, TRANSITIONS } from '../apps/edit-video/src/templates/library';
import { MOODS, THEMES } from '../apps/edit-video/src/templates/styles';
import { ENGINE_SCHEMA_VERSION } from '../apps/edit-video/src/templates/engine-types';

const SAMPLE = Array.from({ length: 3000 }, (_, i) => Math.floor((i * GEN_COUNT) / 3000) + (i % 7));

test('edit-video templates: thư viện hiệu ứng đủ cỡ và khớp bộ máy video', () => {
  assert.ok(TRANSITIONS.length >= 40, 'chuyển cảnh');
  assert.ok(FILTERS.length >= 60, 'bộ lọc');
  assert.ok(TEXT_ANIMS.length >= 30, 'hiệu ứng chữ');
  assert.equal(FONTS.length, 12);
  assert.equal(MOODS.length, 12);
  assert.equal(THEMES.length, 16);
  assert.deepEqual(validateLibrary(), []);
});

test('edit-video templates: mẫu tay đọc được, hợp lệ, mã không trùng', () => {
  assert.deepEqual(handParseErrors(), []);
  const hand = handTemplates();
  assert.ok(hand.length >= 40, `mới có ${hand.length} mẫu tay`);
  assert.equal(new Set(hand.map((t) => t.id)).size, hand.length);
  for (const t of hand) assert.deepEqual(validateTemplate(t), [], t.id);
  // Mỗi chủ đề có ít nhất một mẫu tay.
  for (const th of THEMES)
    assert.ok(
      hand.some((t) => t.theme === th.id),
      th.id,
    );
});

test('edit-video templates: DSL báo lỗi cú pháp, kiểm tra bắt mã lạ', () => {
  const bad = parseHandTemplates(`@h-900 | Thử | sinh-nhat | 9:16 | vui-tuoi | pastel | 120 | x
s 4 q ken-in goc
t title 0-3 lexend pop-in title-center Chào`);
  assert.ok(bad.errors.some((e) => e.includes('ô sai')));
  assert.ok(validateTemplate(bad.templates[0]).some((e) => e.includes('ngoài số ô')));
  const { templates, errors } = parseHandTemplates(`@h-901 | Thử | khong-co | 9:16 | vui-tuoi | pastel | 120 | x
s 4 p ken-in goc > fade
s 4 v = = `);
  assert.deepEqual(errors, []);
  assert.ok(validateTemplate(templates[0]).some((e) => e.includes('khong-co')));
});

test('edit-video templates: bộ sinh xác định, hợp lệ, không trùng', () => {
  assert.equal(GEN_COUNT, 200_000);
  const stats = generatorStats();
  assert.ok(stats.space >= GEN_COUNT * 100, `không gian tổ hợp ${stats.space}`);
  const sigs = new Set<string>();
  for (const k of SAMPLE) {
    const a = generate(k);
    const b = generate(k);
    assert.deepEqual(a, b, 'cùng mã phải ra cùng mẫu');
    assert.equal(parseGenId(genId(k)), k);
    assert.deepEqual(validateTemplate(a), [], a.id);
    sigs.add(JSON.stringify({ ...a, id: '', name: '' }));
  }
  assert.equal(sigs.size, new Set(SAMPLE).size, 'mẫu sinh trùng nhau');
});

test('edit-video templates: hoán vị Feistel là song ánh', () => {
  for (const size of [1, 7, 1000, 4097]) {
    const seen = new Set<number>();
    for (let i = 0; i < size; i++) seen.add(permute(i, size, 12345));
    assert.equal(seen.size, size);
    for (const v of seen) assert.ok(v >= 0 && v < size);
  }
});

test('edit-video templates: số lượng và thẻ xem trước', () => {
  const c = templateCount();
  assert.equal(c.generated, GEN_COUNT);
  assert.equal(c.total, c.hand + c.generated);
  const card = templateCard('h-001')!;
  assert.ok(card.featured && card.title && card.colors.bg);
  const g = templateCard(genId(123))!;
  assert.equal(g.featured, false);
  assert.equal(getTemplate('g9-1'), null);
  assert.equal(getTemplate(genId(GEN_COUNT)), null);
});

test('edit-video templates: tìm kiếm tiếng Việt và lọc', async () => {
  const q = parseQuery('Sinh nhật dọc ngắn');
  assert.equal(q.facets.theme, 'sinh-nhat');
  assert.equal(q.facets.aspect, '9:16');
  assert.ok(q.facets.maxDurationMs! <= 12_000);
  await warmTemplateIndex(20_000, async () => {});
  const page = await listTemplates({ text: 'sinh nhat doc' }, 0, 30);
  assert.ok(page.total > 1000, `chỉ ${page.total} mẫu`);
  for (const id of page.ids) {
    const t = getTemplate(id)!;
    assert.equal(t.theme, 'sinh-nhat');
    assert.equal(t.aspect, '9:16');
  }
  const counts = await themeCounts();
  assert.equal(counts.length, THEMES.length);
  assert.equal(
    counts.reduce((a, b) => a + b.count, 0),
    templateCount().total,
  );
  const sug = await suggestForMedia({ count: 5, aspect: '1:1', limit: 10 });
  assert.equal(sug.length, 10);
  assert.equal(getTemplate(sug[0])!.slots.length, 5);
});

test('edit-video templates: áp mẫu ra Project đúng hợp đồng bộ máy video', () => {
  const t = getTemplate('h-001')!;
  const media = [
    { uri: 'file://a.jpg', kind: 'image' as const },
    { uri: 'file://b.mp4', kind: 'video' as const, durationMs: 900 },
    { uri: 'file://c.jpg', kind: 'image' as const },
  ];
  const p = applyTemplate(t, media, {
    texts: ['Chào bạn'],
    music: { uri: 'file://m.m4a', durationMs: 5000 },
    resolveFont: (id) => `file://fonts/${id}.ttf`,
    now: 1,
  });
  assert.equal(p.schemaVersion, ENGINE_SCHEMA_VERSION);
  assert.equal(p.canvas.aspect, t.aspect);
  assert.equal(p.main.length, t.slots.length);
  const total = p.main.reduce(
    (a, c) => a + (c.type === 'image' ? c.durationMs : ((c.trimOutMs - (c.trimInMs ?? 0)) / (c.speed ?? 1)) | 0),
    0,
  );
  for (const c of p.main) {
    if (c.type === 'video') {
      assert.ok((c.speed ?? 1) >= 0.25 && (c.speed ?? 1) <= 4);
      assert.ok(c.trimOutMs <= 900);
    }
    if (c.transitionOut) assert.ok(c.transitionOut.durationMs! >= 150);
  }
  const texts = p.overlays!.filter((o) => o.type === 'text');
  assert.ok(texts.length > 0);
  assert.equal(texts[0].type === 'text' && texts[0].text, 'Chào bạn');
  for (const o of texts) {
    assert.ok(o.startMs < o.endMs && o.endMs <= total + 5);
    assert.ok(o.type === 'text' && o.style?.fontUri?.startsWith('file://fonts/'));
  }
  assert.equal(p.audio![0].loop, true);
  assert.equal(p.meta!.templateId, 'h-001');

  // Nhiều tệp hơn ô: nối thêm ô; ít hơn với fit trim: bớt ô.
  const many = Array.from({ length: t.slots.length + 4 }, (_, i) => ({
    uri: `file://${i}.jpg`,
    kind: 'image' as const,
  }));
  assert.equal(applyTemplate(t, many).main.length, many.length);
  assert.equal(applyTemplate(t, media.slice(0, 1), { fit: 'trim' }).main.length, 1);
  assert.throws(() => applyTemplate(t, []));
  assert.throws(() => applyTemplate(t, [{ uri: 'x', kind: 'video' }]));
});

test('edit-video templates: áp được mọi mẫu tay và mẫu sinh mẫu thử', () => {
  const media = Array.from({ length: 6 }, (_, i) => ({
    uri: `file://${i}`,
    kind: i % 3 === 1 ? ('video' as const) : ('image' as const),
    durationMs: 4000,
  }));
  for (const t of [...handTemplates(), ...SAMPLE.slice(0, 300).map(generate)]) {
    const p = applyTemplate(t, media);
    assert.ok(p.main.length > 0, t.id);
    for (const c of p.main)
      if (c.motion)
        for (let i = 1; i < c.motion.keyframes.length; i++)
          assert.ok(c.motion.keyframes[i].atMs >= c.motion.keyframes[i - 1].atMs, t.id);
  }
});

test('edit-video templates: khoác kiểu template lên dự án có sẵn (video từ ảnh)', () => {
  const t = generate(4242);
  const media = Array.from({ length: 7 }, (_, i) => ({ uri: `file://${i}.jpg`, kind: 'image' as const }));
  const base = applyTemplate(getTemplate('h-010')!, media, { now: 1 });
  const p = restyleProject(base, t, { now: 2 });
  assert.equal(p.main.length, base.main.length);
  assert.deepEqual(
    p.main.map((c) => c.uri),
    base.main.map((c) => c.uri),
  );
  assert.deepEqual(p.main.map(clipLengthMs), base.main.map(clipLengthMs));
  assert.equal(p.meta!.templateId, t.id);
  assert.equal(p.updatedAt, 2);
  assert.notEqual(base.meta!.templateId, t.id, 'không sửa bản cũ');
  for (let i = 0; i < p.main.length - 1; i++) {
    const tr = p.main[i].transitionOut;
    if (tr) assert.ok(tr.durationMs! <= Math.min(clipLengthMs(p.main[i]), clipLengthMs(p.main[i + 1])) / 2);
  }
  assert.equal(p.main[p.main.length - 1].transitionOut, undefined);
});
