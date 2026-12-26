import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BUILT_IN_MUSIC,
  GENRE_LABEL,
  MOOD_LABEL,
  MUSIC_FILTERS,
  foldVi,
  genresInLibrary,
  musicForMood,
  searchMusic,
} from '../apps/edit-video/src/resources/musicList';

const MUSIC_DIR = join(__dirname, '..', 'apps', 'edit-video', 'assets', 'music');

test('thư viện có ít nhất 100 bài, mã và tên không trùng', () => {
  assert.ok(BUILT_IN_MUSIC.length >= 100, `chỉ có ${BUILT_IN_MUSIC.length} bài`);
  assert.equal(new Set(BUILT_IN_MUSIC.map((x) => x.id)).size, BUILT_IN_MUSIC.length);
  assert.equal(new Set(BUILT_IN_MUSIC.map((x) => x.name)).size, BUILT_IN_MUSIC.length);
});

test('mỗi bài có file .m4a, độ dài hợp lý, nhãn tâm trạng và phong cách biết được', () => {
  for (const x of BUILT_IN_MUSIC) {
    assert.ok(existsSync(join(MUSIC_DIR, `${x.id}.m4a`)), `thiếu file ${x.id}`);
    assert.ok(x.durationMs >= 18_000 && x.durationMs <= 40_000, `${x.id} dài ${x.durationMs}`);
    assert.ok(x.bpm >= 50 && x.bpm <= 150, `${x.id} bpm ${x.bpm}`);
    assert.ok(x.moods.length > 0);
    for (const m of x.moods) assert.ok(MOOD_LABEL[m], `${x.id}: tâm trạng lạ ${m}`);
    assert.ok(x.genre && GENRE_LABEL[x.genre], `${x.id}: phong cách lạ ${x.genre}`);
  }
});

test('bảng require có đủ mọi bài của thư viện', () => {
  const files = readFileSync(
    join(__dirname, '..', 'apps', 'edit-video', 'src', 'resources', 'musicFiles.gen.ts'),
    'utf8',
  );
  for (const x of BUILT_IN_MUSIC.filter((t) => t.id.startsWith('lib-'))) assert.ok(files.includes(`'${x.id}':`), x.id);
});

test('tổng dung lượng nhạc không vượt 30 MB', () => {
  let total = 0;
  for (const x of BUILT_IN_MUSIC) total += readFileSync(join(MUSIC_DIR, `${x.id}.m4a`)).length;
  assert.ok(total < 30 * 1024 * 1024, `${(total / 1048576).toFixed(1)} MB`);
});

test('foldVi bỏ dấu tiếng Việt', () => {
  assert.equal(foldVi('Mưa Đêm Ấm'), 'mua dem am');
});

test('tìm theo tên không dấu, theo tâm trạng, theo nhiều từ', () => {
  const one = BUILT_IN_MUSIC.find((x) => x.name.includes('ư') || x.name.includes('ê'))!;
  const hit = searchMusic({ text: foldVi(one.name) });
  assert.ok(hit.some((x) => x.id === one.id));
  const lofi = searchMusic({ text: 'lofi' });
  assert.ok(lofi.length > 0 && lofi.every((x) => x.genre === 'lofi'));
  assert.equal(searchMusic({ text: 'zzzzzz' }).length, 0);
  assert.equal(searchMusic({}).length, BUILT_IN_MUSIC.length);
});

test('mọi nhóm lọc đều có bài và mỗi bài thuộc ít nhất một nhóm', () => {
  for (const f of MUSIC_FILTERS.filter((g) => g.id !== 'all')) {
    assert.ok(searchMusic({ filter: f.id }).length >= 5, `nhóm ${f.id} quá ít bài`);
  }
  for (const x of BUILT_IN_MUSIC) {
    assert.ok(
      MUSIC_FILTERS.some((f) => f.moods.some((m) => x.moods.includes(m))),
      `${x.id} không thuộc nhóm lọc nào`,
    );
  }
});

test('lọc theo phong cách', () => {
  const genres = genresInLibrary();
  assert.ok(genres.length >= 10);
  for (const g of genres) assert.ok(searchMusic({ genre: g }).every((x) => x.genre === g));
});

test('musicForMood vẫn trả bài đúng tâm trạng và có mặc định', () => {
  assert.equal(musicForMood('dien-anh').id, 'dien-anh');
  assert.equal(musicForMood('khong-co').id, BUILT_IN_MUSIC[0].id);
});
