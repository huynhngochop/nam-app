import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISES, exerciseById } from '../apps/khoe-lai/src/data/exercises';
import { CONDITIONS, BODY_ZONES, GROUP_NAMES, conditionById, slugify } from '../apps/khoe-lai/src/data/conditions';
import { SOURCES, sourceById } from '../apps/khoe-lai/src/data/sources';
import { NOTES, TIPS, tipsFor } from '../apps/khoe-lai/src/data/tips';
import { programOf } from '../apps/khoe-lai/src/lib/program';
import { searchConditions, searchExercises } from '../apps/khoe-lai/src/lib/search';

import { canStepUp, safetyFresh } from '../apps/khoe-lai/src/lib/rules';
import { buildReport } from '../apps/khoe-lai/src/lib/report';
import { MOTIONS } from '../apps/khoe-lai/src/data/motions';
import { arrows, solve } from '../apps/khoe-lai/src/lib/rig';

test('khoe-lai: id bài, bệnh, nguồn không trùng', () => {
  for (const list of [EXERCISES, CONDITIONS, SOURCES, TIPS] as { id: string }[][]) {
    const ids = list.map((x) => x.id);
    assert.equal(new Set(ids).size, ids.length, `trùng id: ${ids.filter((x, i) => ids.indexOf(x) !== i)}`);
  }
});

test('khoe-lai: danh mục đủ hàng trăm bệnh, mỗi nhóm có bệnh', () => {
  assert.ok(CONDITIONS.length >= 160, `chỉ có ${CONDITIONS.length} bệnh`);
  for (const g of GROUP_NAMES)
    assert.ok(
      CONDITIONS.some((c) => c.group === g),
      g,
    );
  for (const z of BODY_ZONES) for (const g of z.groups) assert.ok(GROUP_NAMES.includes(g), `${z.id} → ${g}`);
});

test('khoe-lai: mọi bài tập và mẹo đều có nguồn tồn tại', () => {
  for (const e of EXERCISES) {
    assert.ok(e.sources.length > 0, e.id);
    for (const s of e.sources) assert.ok(sourceById(s), `${e.id}: nguồn ${s}`);
    assert.ok(e.steps.length >= 2, `${e.id}: thiếu bước`);
    assert.ok(e.stopIf.length > 0, `${e.id}: thiếu khi nào dừng`);
  }
  for (const t of TIPS) for (const s of t.sources) assert.ok(sourceById(s), `${t.id}: nguồn ${s}`);
});

test('khoe-lai: bài dân gian chỉ dùng nguồn dân gian và không tự vào lộ trình', () => {
  const folk = EXERCISES.filter((e) => e.folk).map((e) => e.id);
  assert.ok(folk.length > 0);
  for (const c of CONDITIONS)
    for (const st of programOf(c)) for (const id of st.exercises) assert.ok(!folk.includes(id), `${c.id}: ${id}`);
});

test('khoe-lai: mọi bệnh có lộ trình 4 giai đoạn, mỗi giai đoạn có bài hợp lệ', () => {
  for (const c of CONDITIONS) {
    const p = programOf(c);
    assert.equal(p.length, 4, c.id);
    for (const st of p) {
      assert.ok(st.exercises.length > 0, `${c.id} · ${st.name} rỗng`);
      for (const id of st.exercises) assert.ok(exerciseById(id), `${c.id}: bài ${id}`);
    }
  }
});

test('khoe-lai: thuốc và mẹo dân gian luôn có câu lưu ý, không ghi liều', () => {
  assert.match(NOTES.folk, /chưa đúng/);
  assert.match(NOTES.folk, /bác sĩ/);
  assert.match(NOTES.meds, /bác sĩ|dược sĩ/);
  for (const t of TIPS.filter((x) => x.kind !== 'self')) {
    assert.doesNotMatch(t.body, /\d+\s*(mg|viên|gam|g\b|ml)/i, `${t.id}: không ghi liều`);
  }
  const lung = conditionById('dau-that-lung-lan-xuong-chan-te-chan')!;
  assert.ok(tipsFor(lung, 'folk').length >= 2);
  assert.ok(tipsFor(lung, 'meds').length >= 2);
});

test('khoe-lai: tìm kiếm không dấu', () => {
  assert.ok(searchConditions('that lung').length >= 10);
  assert.ok(searchConditions('gối').some((c) => c.id === 'thoai-hoa-khop-goi'));
  assert.ok(searchExercises('than kinh toa').some((e) => e.id === 'than-kinh-toa'));
  assert.equal(slugify('Đau thắt lưng'), 'dau-that-lung');
});

test('khoe-lai: kiểm tra an toàn hết hạn sau 7 ngày', () => {
  const now = new Date(2026, 11, 17, 9);
  assert.equal(safetyFresh(undefined, now), false);
  assert.equal(safetyFresh('2026-12-17', now), true);
  assert.equal(safetyFresh('2026-12-11', now), true);
  assert.equal(safetyFresh('2026-12-10', now), false);
});

test('khoe-lai: gợi ý lên giai đoạn chỉ khi tập đủ 5 ngày và đau ≤ 3', () => {
  const now = new Date(2026, 11, 17, 9);
  const full = (day: string) => ({ day, conditionId: 'x', stage: 0, done: 5, total: 5 });
  const days = ['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'];
  const base = {
    sessions: days.map(full),
    painLogs: [{ day: '2026-12-17', level: 3 }],
    conditionId: 'x',
    stage: 0,
    stageHintDismissed: null,
  };
  assert.equal(canStepUp(base, 4, now), true);
  assert.equal(canStepUp({ ...base, sessions: base.sessions.slice(1) }, 4, now), false, 'chưa đủ 5 ngày');
  assert.equal(canStepUp({ ...base, painLogs: [{ day: '2026-12-17', level: 5 }] }, 4, now), false, 'còn đau');
  assert.equal(canStepUp({ ...base, stage: 3 }, 4, now), false, 'giai đoạn cuối');
  assert.equal(canStepUp({ ...base, stageHintDismissed: '2026-12-16' }, 4, now), false, 'vừa bấm Chưa');
  assert.equal(
    canStepUp({ ...base, sessions: days.map((d) => ({ ...full(d), done: 2 })) }, 4, now),
    false,
    'buổi chưa xong',
  );
});

test('khoe-lai: báo cáo gửi bác sĩ có mức đau, trước/sau, không có dòng trống thừa', () => {
  const r = buildReport({
    conditionName: 'Đau thắt lưng',
    stageName: '2/4 · Vận động',
    sessions: [
      { day: '2026-12-16', conditionId: 'x', stage: 1, done: 5, total: 5, painBefore: 5, painAfter: 3 },
      { day: '2026-12-17', conditionId: 'x', stage: 1, done: 5, total: 5, painBefore: 4, painAfter: 2 },
    ],
    painLogs: [{ day: '2026-12-17', level: 4 }],
    skipped: [],
  });
  assert.match(r, /17\/12: 4/);
  assert.match(r, /5→3, 4→2/);
  assert.match(r, /không chẩn đoán/);
  assert.doesNotMatch(r, /\n\n\n/);
});

test('khoe-lai: kho có hơn 100 bài, bài nào cũng có hình động mô hình người', () => {
  assert.ok(EXERCISES.length >= 100, `chỉ có ${EXERCISES.length} bài`);
  for (const e of EXERCISES) assert.ok(MOTIONS[e.id], `${e.id}: thiếu chuyển động`);
  for (const id of Object.keys(MOTIONS)) assert.ok(exerciseById(id), `chuyển động thừa: ${id}`);
});

test('khoe-lai: mô hình người đứng chạm đất, không chi nào xuyên sàn quá 6 điểm', () => {
  const stand = solve(MOTIONS['di-tai-cho'].a, 'side');
  const foot = stand.segments.find((s) => s.key === 'shin1')!.to.y;
  assert.ok(Math.abs(foot - 140) <= 6, `bàn chân ở y=${foot}`);
  for (const [id, m] of Object.entries(MOTIONS)) {
    for (const p of [m.a, m.b]) {
      for (const s of solve(p, m.view).segments)
        assert.ok(s.to.y <= 147, `${id}: ${s.key} xuống y=${Math.round(s.to.y)}`);
    }
  }
});

test('khoe-lai: bài có cử động thì có mũi tên chỉ hướng', () => {
  for (const id of ['than-kinh-toa', 'nang-tay-truoc', 'cau-mong', 'xoay-co', 'dang-chan-dung']) {
    const m = MOTIONS[id];
    assert.ok(arrows(m).length + (m.extra?.length ?? 0) > 0, id);
  }
});

test('khoe-lai: mẹo trỏ tới bệnh, nhóm, vùng có thật; nhóm nào cũng có đủ 3 loại mẹo', () => {
  const ok = new Set<string>(['*', ...CONDITIONS.map((c) => c.id), ...GROUP_NAMES, ...EXERCISES.map((e) => e.region)]);
  for (const t of TIPS) for (const f of t.for) assert.ok(ok.has(f), `${t.id}: không có "${f}"`);
  for (const g of GROUP_NAMES) {
    const c = CONDITIONS.find((x) => x.group === g)!;
    for (const k of ['self', 'meds', 'folk'] as const) assert.ok(tipsFor(c, k).length > 0, `${g}: thiếu mẹo ${k}`);
  }
  assert.ok(TIPS.length >= 50, `chỉ có ${TIPS.length} mẹo`);
});
