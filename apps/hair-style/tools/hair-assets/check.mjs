#!/usr/bin/env node
// Kiểm mẫu tóc trong assets/hair và ghi danh sách cho app (src/data/assets.ts).
//   node check.mjs          kiểm: đủ tệp, cỡ tệp, meta.json hợp lệ, danh sách trong app khớp thư mục
//   node check.mjs --write  kiểm rồi ghi lại src/data/assets.ts
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const root = join(app, 'assets', 'hair');
const registry = join(app, 'src', 'data', 'assets.ts');
const MAX_HAIR = 90 * 1024;
const MAX_THUMB = 16 * 1024;
const errors = [];
const ids = [];

const num = (v) => typeof v === 'number' && Number.isFinite(v);
const pt = (p) => Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1]);

if (existsSync(root)) {
  for (const id of readdirSync(root).sort()) {
    const dir = join(root, id);
    if (!statSync(dir).isDirectory()) continue;
    if (!/^[a-z0-9-]+$/.test(id)) errors.push(`${id}: mã chỉ gồm chữ thường, số, gạch ngang`);
    for (const [f, max] of [
      ['hair.webp', MAX_HAIR],
      ['thumb.webp', MAX_THUMB],
    ]) {
      const p = join(dir, f);
      if (!existsSync(p)) errors.push(`${id}: thiếu ${f}`);
      else if (statSync(p).size > max)
        errors.push(`${id}/${f}: ${Math.round(statSync(p).size / 1024)} KB > ${max / 1024} KB`);
    }
    let m;
    try {
      m = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
    } catch {
      errors.push(`${id}: thiếu hoặc hỏng meta.json`);
      continue;
    }
    if (!(num(m.w) && num(m.h) && m.w > 0 && m.h > 0 && Math.max(m.w, m.h) <= 800)) errors.push(`${id}: cỡ w, h`);
    if (!Array.isArray(m.oval) || m.oval.length < 16 || !m.oval.every(pt)) errors.push(`${id}: viền mặt (oval)`);
    if (!Array.isArray(m.eyes) || m.eyes.length !== 2 || !m.eyes.every(pt)) errors.push(`${id}: hai mắt (eyes)`);
    if (!Array.isArray(m.skin) || m.skin.length !== 3 || !m.skin.every(num)) errors.push(`${id}: màu da (skin)`);
    if (!(num(m.hairLum) && m.hairLum >= 0 && m.hairLum <= 1)) errors.push(`${id}: hairLum`);
    ids.push(id);
  }
}

const lines = ids.map(
  (id) =>
    `  '${id}': { hair: require('../../assets/hair/${id}/hair.webp'), thumb: require('../../assets/hair/${id}/thumb.webp'), meta: require('../../assets/hair/${id}/meta.json') },`,
);
const text = `/**
 * Mẫu tóc thật có trong gói. Tệp này do tools/hair-assets/check.mjs --write sinh ra: đừng sửa tay.
 * Thêm mẫu: xem tools/hair-assets/README.md.
 */
import type { HairMeta } from '../lib/warp';

export type HairAsset = { hair: number; thumb: number; meta: HairMeta };

export const HAIR_ASSETS: Record<string, HairAsset> = {${lines.length ? `\n${lines.join('\n')}\n` : ''}};

export const hasRealHair = (id: string | null | undefined): boolean => !!id && id in HAIR_ASSETS;
`;

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
if (process.argv.includes('--write')) {
  writeFileSync(registry, text);
  console.log(`Đã ghi src/data/assets.ts: ${ids.length} mẫu tóc.`);
} else if (!existsSync(registry) || readFileSync(registry, 'utf8') !== text) {
  console.error('src/data/assets.ts chưa khớp thư mục assets/hair. Chạy: node tools/hair-assets/check.mjs --write');
  process.exit(1);
} else {
  console.log(`Mẫu tóc: ${ids.length} mẫu hợp lệ.`);
}
