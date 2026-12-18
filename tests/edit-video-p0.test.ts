import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { shouldShowInterstitial } from '../packages/ads/src/frequency';
import {
  AFTER_EXPORT_INTERSTITIAL,
  FREE_FONT_IDS,
  PERK_MS,
  extendPerks,
  isPremiumExport,
  isPremiumFont,
  isPremiumTemplate,
  perksActive,
} from '../apps/edit-video/src/monetize';
import { privacyMarkdown, PRIVACY_SECTIONS } from '../apps/edit-video/src/legal/privacy';
import { OFL_TEXT } from '../apps/edit-video/src/legal/ofl';
import { FONTS } from '../apps/edit-video/src/templates/library';
import { estimateExportMb } from '../apps/edit-video/src/editor/ops';
// @ts-expect-error script .mjs của CI, không có file khai báo kiểu
import { violations } from '../.github/scripts/check-permissions.mjs';

const app = join(__dirname, '..', 'apps', 'edit-video');

test('quảng cáo xen kẽ sau khi xuất: bỏ 2 video đầu, cách nhau 3 phút', () => {
  const r = AFTER_EXPORT_INTERSTITIAL;
  const now = 10_000_000;
  assert.equal(shouldShowInterstitial(r, { done: 1, lastShownAt: 0 }, now), false);
  assert.equal(shouldShowInterstitial(r, { done: 2, lastShownAt: 0 }, now), false);
  assert.equal(shouldShowInterstitial(r, { done: 3, lastShownAt: 0 }, now), true);
  assert.equal(shouldShowInterstitial(r, { done: 5, lastShownAt: now - 60_000 }, now), false);
  assert.equal(shouldShowInterstitial(r, { done: 5, lastShownAt: now - 3 * 60_000 }, now), true);
});

test('quyền lợi có thưởng: 24 giờ, cộng dồn tối đa 48 giờ, mở sẵn khi không có quảng cáo có thưởng', () => {
  const now = 1_000_000;
  assert.equal(perksActive(0, now, false), false);
  assert.equal(perksActive(0, now, true), true);
  assert.equal(extendPerks(0, now), now + PERK_MS);
  assert.equal(perksActive(extendPerks(0, now), now + PERK_MS - 1, false), true);
  assert.equal(perksActive(extendPerks(0, now), now + PERK_MS, false), false);
  assert.equal(extendPerks(now + PERK_MS, now), now + 2 * PERK_MS);
  assert.equal(extendPerks(now + 2 * PERK_MS, now), now + 2 * PERK_MS);
});

test('miễn phí mãi: 1080p 30 hình/giây, mẫu tay, 4 phông', () => {
  assert.equal(isPremiumExport(1080, 30), false);
  assert.equal(isPremiumExport(720, 24), false);
  assert.equal(isPremiumExport(1440, 30), true);
  assert.equal(isPremiumExport(1080, 60), true);
  assert.equal(isPremiumTemplate({ featured: true, mood: 'sang-trong' }), false);
  assert.equal(isPremiumTemplate({ featured: false, mood: 'sang-trong' }), true);
  assert.equal(isPremiumTemplate({ featured: false, mood: 'vui-tuoi' }), false);
  const ids = FONTS.map((f) => f.id);
  for (const id of FREE_FONT_IDS) assert.ok(ids.includes(id), id);
  assert.equal(ids.filter(isPremiumFont).length, 8);
});

test('dung lượng ước tính theo chất lượng và khung hình', () => {
  assert.equal(estimateExportMb(60_000, 1080), 91);
  assert.ok(estimateExportMb(60_000, 1440) > estimateExportMb(60_000, 1080));
  assert.ok(estimateExportMb(60_000, 1080, 60) > estimateExportMb(60_000, 1080, 30));
});

test('chính sách quyền riêng tư: bản web khớp bản trong app', () => {
  const md = readFileSync(join(app, 'legal', 'privacy-policy.md'), 'utf8');
  assert.equal(md, privacyMarkdown(), 'chạy: npx tsx apps/edit-video/tools/write-legal.ts');
  assert.ok(PRIVACY_SECTIONS.some((s) => s.title === 'Quảng cáo'));
});

test('giấy phép: đủ 12 phông có dòng bản quyền, kèm toàn văn OFL 1.1', () => {
  const lic = JSON.parse(readFileSync(join(app, 'assets', 'templates', 'licenses.json'), 'utf8')) as {
    fonts: { id: string; copyright: string; license: string }[];
  };
  assert.deepEqual(lic.fonts.map((f) => f.id).sort(), FONTS.map((f) => f.id).sort());
  for (const f of lic.fonts) {
    assert.match(f.copyright, /^Copyright/, f.id);
    assert.equal(f.license, 'OFL-1.1');
  }
  assert.match(OFL_TEXT, /SIL OPEN FONT LICENSE Version 1\.1/);
  assert.match(OFL_TEXT, /TERMINATION/);
});

test('không còn quyền đọc thư viện ảnh trong cấu hình app', () => {
  const pkg = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8'));
  assert.equal(pkg.dependencies['expo-media-library'], undefined);
  const cfg = JSON.parse(readFileSync(join(app, 'app.json'), 'utf8')).expo;
  for (const p of ['READ_MEDIA_IMAGES', 'READ_MEDIA_VIDEO', 'READ_MEDIA_VISUAL_USER_SELECTED', 'READ_EXTERNAL_STORAGE'])
    assert.ok(cfg.android.blockedPermissions.includes(`android.permission.${p}`), p);
});

test('kiểm quyền trên manifest đã gộp (script CI)', () => {
  const policy = JSON.parse(readFileSync(join(__dirname, '..', '.github', 'permission-policy.json'), 'utf8'));
  const ok = `<manifest><uses-permission android:name="android.permission.INTERNET"/>
    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28"/></manifest>`;
  assert.deepEqual(violations(ok, 'edit-video', policy), []);
  const bad = `<manifest><uses-permission android:name="android.permission.READ_MEDIA_VIDEO"/>
    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE"/></manifest>`;
  assert.equal(violations(bad, 'edit-video', policy).length, 2);
  assert.equal(violations(bad, 'hen-dep', policy).length, 1);
});
