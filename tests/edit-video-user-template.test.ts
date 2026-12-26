import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyUserTemplate,
  parseUserTemplate,
  serializeUserTemplate,
  userTemplateFromProject,
} from '../apps/edit-video/src/templates/user';
import { validateProject } from '../apps/edit-video/src/engine/timeline';
import type { Project } from '../apps/edit-video/src/engine/types';

const proj = (): Project =>
  ({
    schemaVersion: 1,
    id: 'p',
    canvas: { aspect: '9:16', background: { type: 'color', color: '#112233' } },
    fps: 30,
    main: [
      {
        type: 'image',
        id: 'a',
        uri: 'file:///secret/a.jpg',
        durationMs: 2000,
        filter: { preset: 'warm' },
        transitionOut: { type: 'fade', durationMs: 500 },
      },
      { type: 'video', id: 'b', uri: 'file:///secret/b.mp4', trimInMs: 0, trimOutMs: 3000, flipH: true },
    ],
    overlays: [
      { type: 'text', id: 't', text: 'Xin chào', startMs: 0, endMs: 5000, position: { x: 0.5, y: 0.5 } },
      { type: 'sticker', id: 's', uri: 'file:///secret/s.png', startMs: 0, endMs: 1000, position: { x: 0.5, y: 0.5 } },
    ],
    createdAt: 1,
    updatedAt: 1,
  }) as unknown as Project;

test('mẫu không giữ URI file và bỏ nhãn dán ảnh', () => {
  const t = userTemplateFromProject(proj(), { id: 'u1', name: 'Mẫu A', now: 5 })!;
  assert.equal(t.slots.length, 2);
  assert.equal(t.texts.length, 1);
  assert.ok(!JSON.stringify(t).includes('secret'));
});

test('áp mẫu: ảnh, video ngắn chậm lại, chữ kéo tới cuối', () => {
  const t = userTemplateFromProject(proj(), { id: 'u1', name: 'A', now: 5 })!;
  const p = applyUserTemplate(
    t,
    [
      { uri: 'file:///n1.jpg', kind: 'image' },
      { uri: 'file:///n2.mp4', kind: 'video', durationMs: 1500 },
    ],
    { projectId: 'x', now: 9 },
  );
  assert.equal(p.main.length, 2);
  const v = p.main[1];
  assert.equal(v.type, 'video');
  if (v.type === 'video') assert.equal(v.speed, 0.5);
  assert.equal(p.main[0].filter?.preset, 'warm');
  assert.equal(p.main[1].flipH, true);
  assert.equal(p.main[1].transitionOut, undefined);
  const end = p.overlays![0].endMs;
  assert.equal(end, 2000 + 3000);
  assert.deepEqual(validateProject(p), []);
});

test('nhiều file hơn ô thì nối thêm; thiếu độ dài video thì lỗi', () => {
  const t = userTemplateFromProject(proj(), { id: 'u1', name: 'A', now: 5 })!;
  const media = Array.from({ length: 5 }, (_, i) => ({ uri: `file:///${i}.jpg`, kind: 'image' as const }));
  assert.equal(applyUserTemplate(t, media, { projectId: 'x', now: 1 }).main.length, 5);
  assert.throws(() => applyUserTemplate(t, [{ uri: 'v', kind: 'video' }], { projectId: 'x', now: 1 }));
  assert.throws(() => applyUserTemplate(t, [], { projectId: 'x', now: 1 }));
});

test('xuất rồi nhập lại cho mẫu giống; mã mới', () => {
  const t = userTemplateFromProject(proj(), { id: 'u1', name: 'A', now: 5 })!;
  const back = parseUserTemplate(serializeUserTemplate(t), 'new', 7)!;
  assert.equal(back.id, 'new');
  assert.equal(back.slots.length, 2);
  assert.equal(back.texts[0].overlay.text, 'Xin chào');
});

test('nhập file xấu: từ chối hoặc làm sạch', () => {
  assert.equal(parseUserTemplate('không phải json', 'n', 1), null);
  assert.equal(parseUserTemplate('{"v":2}', 'n', 1), null);
  assert.equal(parseUserTemplate('{"v":1,"aspect":"3:1","slots":[{}]}', 'n', 1), null);
  assert.equal(parseUserTemplate('x'.repeat(600_000), 'n', 1), null);
  const evil = JSON.stringify({
    v: 1,
    aspect: '9:16',
    name: 'Xấu',
    slots: [
      {
        durationMs: 99999999,
        look: { background: { type: 'image', uri: 'file:///etc/passwd' }, filter: { preset: 'file:///x' }, evil: 1 },
      },
    ],
    texts: [{ startMs: -5, endMs: 1e12, overlay: { type: 'text', text: 'hi', uri: 'file:///a' } }],
  });
  const t = parseUserTemplate(evil, 'n', 1)!;
  assert.equal(t.slots[0].durationMs, 60000);
  assert.ok(!JSON.stringify(t).includes('file:'));
  assert.ok(!JSON.stringify(t).includes('evil'));
  assert.equal(t.texts[0].startMs, 0);
});
