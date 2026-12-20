import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DEMO_NAMES, demoPhotoFor, demoPhotosFor } from '../apps/edit-video/src/templates/demoPools';
import { THEMES } from '../apps/edit-video/src/templates/styles';

test('mỗi ảnh mẫu có file webp trong assets/demo', () => {
  for (const n of DEMO_NAMES) assert.ok(existsSync(join(__dirname, '../apps/edit-video/assets/demo', `${n}.webp`)), n);
});

test('mọi chủ đề có ảnh mẫu, ổn định theo mã mẫu, các ô cạnh nhau khác ảnh', () => {
  for (const th of THEMES) {
    const a = demoPhotosFor('g1-abc', th.id, 4);
    assert.deepEqual(a, demoPhotosFor('g1-abc', th.id, 4));
    for (const x of a) assert.ok((DEMO_NAMES as readonly string[]).includes(x));
    assert.notEqual(a[0], a[1], th.id);
  }
  assert.ok(DEMO_NAMES.includes(demoPhotoFor('x', 'khong-co', 0)));
});

test('nhạc đóng sẵn: mỗi bài có file, mọi tâm trạng của mẫu đều có bài', async () => {
  const { BUILT_IN_MUSIC, musicForMood } = await import('../apps/edit-video/src/resources/musicList');
  const { MOODS } = await import('../apps/edit-video/src/templates/styles');
  for (const m of BUILT_IN_MUSIC) {
    assert.ok(existsSync(join(__dirname, '../apps/edit-video/assets/music', `${m.id}.m4a`)), m.id);
    assert.ok(m.durationMs > 20000);
  }
  for (const mood of MOODS) assert.ok(musicForMood(mood.id));
  assert.equal(musicForMood('khong-co').id, 'vui-tuoi');
});
