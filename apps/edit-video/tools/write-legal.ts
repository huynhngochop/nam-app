/**
 * Ghi lại legal/privacy-policy.md từ src/legal/privacy.ts (một nguồn cho bản trong app và bản đăng web).
 * Chạy: npx tsx apps/edit-video/tools/write-legal.ts
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { privacyMarkdown } from '../src/legal/privacy';

writeFileSync(join(__dirname, '..', 'legal', 'privacy-policy.md'), privacyMarkdown());
console.log('Đã ghi legal/privacy-policy.md');
