import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Project } from '../apps/edit-video/src/engine/types';
import { resolveForEngine, validateProject } from '../apps/edit-video/src/engine/timeline';
import { VOICE_EFFECTS } from '../apps/edit-video/src/editor/voiceEffects';

const proj = (voiceEffect?: string): Project =>
  ({
    schemaVersion: 1,
    id: 'p',
    canvas: { aspect: '9:16', background: { type: 'color', color: '#000000' } },
    fps: 30,
    main: [{ type: 'image', id: 'a', uri: 'file:///a.jpg', durationMs: 5000 }],
    audio: [{ id: 'v', uri: 'file:///v.m4a', kind: 'voice', startMs: 0, trimOutMs: 3000, voiceEffect }],
    createdAt: 1,
    updatedAt: 1,
  }) as unknown as Project;

test('E6: hiệu ứng giọng đi xuống bộ máy, mã lạ bị từ chối', () => {
  const r = resolveForEngine(proj('robot'));
  assert.equal((r.audio[0] as { voiceEffect?: string }).voiceEffect, 'robot');
  assert.deepEqual(validateProject(proj('robot')), []);
  assert.ok(validateProject(proj('alien')).some((i) => i.path === 'audio[0].voiceEffect'));
});

test('E6: mã ở giao diện khớp mã bộ máy nhận (VoiceFxProcessor.TYPES)', () => {
  const kt = readFileSync(
    join(
      __dirname,
      '../apps/edit-video/modules/video-engine/android/src/main/java/vn/namapp/editvideo/engine/VoiceFxProcessor.kt',
    ),
    'utf8',
  );
  const m = /val TYPES = setOf\(([^)]*)\)/.exec(kt)!;
  const native = new Set([...m[1].matchAll(/"([a-z]+)"/g)].map((x) => x[1]));
  assert.deepEqual(new Set(VOICE_EFFECTS.map((v) => v.id)), native);
});
