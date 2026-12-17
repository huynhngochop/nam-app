import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISES, exerciseById } from '../apps/khoe-lai/src/data/exercises';
import { CONDITIONS, BODY_ZONES, GROUP_NAMES, conditionById, slugify } from '../apps/khoe-lai/src/data/conditions';
import { SOURCES, sourceById } from '../apps/khoe-lai/src/data/sources';
import { NOTES, TIPS, tipsFor } from '../apps/khoe-lai/src/data/tips';
import { programOf } from '../apps/khoe-lai/src/lib/program';
import { searchConditions, searchExercises } from '../apps/khoe-lai/src/lib/search';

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
