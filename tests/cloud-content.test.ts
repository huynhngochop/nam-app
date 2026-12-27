// Gói nội dung nam-cloud (Mẹo Nhà, Thành Tâm): app chỉ hỏi manifest tối đa một lần mỗi tháng (chủ app 27/12),
// và giãn thêm khi máy chủ đặt min_hours. Giữ băng thông Supabase dưới 4,9 GB/tháng cho cả tổ chức.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import Storage from 'expo-sqlite/kv-store';
import { setConfig } from '../packages/core/src/config';
import { CONTENT_CHECK_HOURS, updateCloudContent } from '../packages/core/src/cloud';

const H = 3600_000;
const calls: string[] = [];
let manifest: Record<string, unknown> = {};
const checkedAgo = (hours: number) => Storage.setItem('nc:content-checked:meonha', String(Date.now() - hours * H));

beforeEach(() => {
  (Storage as unknown as { clear: () => void }).clear();
  calls.length = 0;
  setConfig({ cloudUrl: 'https://nam.example', cloudKey: 'k' });
  globalThis.fetch = (async (u: string) => {
    calls.push(String(u));
    const body = String(u).endsWith('manifest.json') ? manifest : { items: [{ id: 'a' }] };
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
});

test('mặc định một tháng một lần', async () => {
  assert.equal(CONTENT_CHECK_HOURS, 720);
  manifest = { latest: 1, full: { version: 1, path: 'meonha/full-v1.json' }, deltas: [] };
  await updateCloudContent('meonha'); // lần mở đầu: manifest + full
  assert.equal(calls.length, 2);
  await checkedAgo(24);
  assert.equal(await updateCloudContent('meonha'), null);
  await checkedAgo(29 * 24);
  assert.equal(await updateCloudContent('meonha'), null);
  assert.equal(calls.length, 2, 'không gọi mạng trong tháng');
  await checkedAgo(31 * 24);
  await updateCloudContent('meonha');
  assert.equal(calls.length, 3); // chỉ manifest (đã mới nhất)
});

test('min_hours lớn hơn một tháng từ máy chủ: giãn thêm', async () => {
  manifest = { latest: 1, min_hours: 1440, full: { version: 1, path: 'meonha/full-v1.json' }, deltas: [] };
  await updateCloudContent('meonha');
  const n = calls.length;
  await checkedAgo(31 * 24);
  assert.equal(await updateCloudContent('meonha'), null);
  assert.equal(calls.length, n, 'không gọi mạng khi chưa đủ 60 ngày');
  await checkedAgo(61 * 24);
  await updateCloudContent('meonha');
  assert.equal(calls.length, n + 1);
});

test('min_hours bị gỡ: trở về một tháng', async () => {
  manifest = { latest: 1, min_hours: 1440, full: { version: 1, path: 'meonha/full-v1.json' }, deltas: [] };
  await updateCloudContent('meonha');
  manifest = { latest: 1, full: { version: 1, path: 'meonha/full-v1.json' }, deltas: [] };
  await checkedAgo(61 * 24);
  await updateCloudContent('meonha'); // manifest mới, không còn min_hours
  const n = calls.length;
  await checkedAgo(31 * 24);
  await updateCloudContent('meonha');
  assert.equal(calls.length, n + 1);
});

test('chưa xuất bản (400): cũng đợi một tháng mới hỏi lại', async () => {
  globalThis.fetch = (async (u: string) => {
    calls.push(String(u));
    return new Response('{}', { status: 400 });
  }) as typeof fetch;
  await updateCloudContent('meonha');
  await checkedAgo(29 * 24);
  await updateCloudContent('meonha');
  assert.equal(calls.length, 1);
});

test('máy chủ khóa kho (400) khi app đã có nội dung: báo tạm dừng, mở lại thì hết báo', async () => {
  const { cloudContentPaused } = await import('../packages/core/src/cloud');
  manifest = { latest: 1, full: { version: 1, path: 'meonha/full-v1.json' }, deltas: [] };
  await updateCloudContent('meonha'); // đã có nội dung v1
  assert.equal(await cloudContentPaused('meonha'), false);
  const ok = globalThis.fetch;
  globalThis.fetch = (async () => new Response('{}', { status: 400 })) as typeof fetch;
  await checkedAgo(31 * 24);
  await updateCloudContent('meonha');
  assert.equal(await cloudContentPaused('meonha'), true);
  globalThis.fetch = ok;
  await checkedAgo(31 * 24);
  await updateCloudContent('meonha');
  assert.equal(await cloudContentPaused('meonha'), false);
});

test('chưa từng có nội dung (400): không báo tạm dừng', async () => {
  const { cloudContentPaused } = await import('../packages/core/src/cloud');
  globalThis.fetch = (async () => new Response('{}', { status: 400 })) as typeof fetch;
  await updateCloudContent('thanhtam');
  assert.equal(await cloudContentPaused('thanhtam'), false);
});
