#!/usr/bin/env node
// Kiểm mẫu tóc trong assets/hair và ghi danh sách cho app (src/data/assets.ts); kiểm cả mẫu 3D (src/data/hair3d.ts).
// tests/hair-style.test.ts chạy tệp này, nên CI chặn mẫu sai cỡ.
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
`;

// Mẫu 3D (src/data/hair3d.ts do pack3d.py sinh): ảnh nhỏ nằm sẵn trong app, ba tệp còn lại tải theo kiểu.
const LIMIT3D = { mesh: 250 * 1024, tex: 100 * 1024, front: 90 * 1024 };
const MAX_DOWNLOAD_TOTAL = 6 * 1024 * 1024;
const MAX_THUMBS_TOTAL = 160 * 1024;
const styleIds = new Set(
  [...readFileSync(join(app, 'src', 'data', 'styles.ts'), 'utf8').matchAll(/^([a-z0-9-]+)\|[mf]\|/gm)].map((m) => m[1]),
);
const entry3d =
  /^ {2}([a-z0-9-]+): \{ id: '([a-z0-9-]+)', src: '[\w-]+', author: '[^']+', license: '(CC0-1\.0|CC-BY)', page: 'https:\/\/[^']+', hairLum: ([\d.]+), bytes: \{ mesh: (\d+), tex: (\d+), front: (\d+) \}, thumb: require\('\.\.\/\.\.\/assets\/hair3d\/([a-z0-9-]+)\.webp'\) \},$/;
const hair3dPath = join(app, 'src', 'data', 'hair3d.ts');
const lines3d = existsSync(hair3dPath)
  ? readFileSync(hair3dPath, 'utf8')
      .split('\n')
      .filter((l) => /^ {2}[a-z0-9-]+: \{/.test(l))
  : [];
let download = 0;
let thumbs = 0;
for (const l of lines3d) {
  const m = entry3d.exec(l);
  if (!m) {
    errors.push(`hair3d.ts: dòng sai dạng: ${l.slice(0, 60)}`);
    continue;
  }
  const [, key, id, , lum, mesh, tex, front, thumb] = m;
  if (key !== id || thumb !== id) errors.push(`hair3d ${key}: mã không khớp`);
  if (!styleIds.has(id)) errors.push(`hair3d ${id}: chưa có dòng trong styles.ts`);
  if (ids.includes(id)) errors.push(`hair3d ${id}: trùng với mẫu 2D trong assets/hair`);
  if (!(Number(lum) >= 0 && Number(lum) <= 1)) errors.push(`hair3d ${id}: hairLum`);
  for (const [k, v] of Object.entries({ mesh, tex, front })) {
    if (!(Number(v) > 0 && Number(v) <= LIMIT3D[k]))
      errors.push(`hair3d ${id}: ${k} ${v} byte vượt ${LIMIT3D[k] / 1024} KB`);
    download += Number(v);
  }
  const tp = join(app, 'assets', 'hair3d', `${id}.webp`);
  if (!existsSync(tp)) errors.push(`hair3d ${id}: thiếu assets/hair3d/${id}.webp`);
  else {
    const s = statSync(tp).size;
    thumbs += s;
    if (s > MAX_THUMB) errors.push(`hair3d ${id}: ảnh nhỏ ${Math.round(s / 1024)} KB > ${MAX_THUMB / 1024} KB`);
  }
}
// Tệp tải về nằm trong repo ở hair3d/<phiên bản> và được ghim theo commit: cỡ byte phải khớp hair3d.ts (app kiểm cỡ
// trước khi dùng), không thừa tệp.
if (lines3d.length) {
  const text3d = readFileSync(hair3dPath, 'utf8');
  const ver = /HAIR3D_VERSION = '(v\d+)'/.exec(text3d)?.[1];
  const base = /HAIR3D_BASE = '([^']+)'/.exec(text3d)?.[1] ?? '';
  if (!ver) errors.push('hair3d.ts: thiếu HAIR3D_VERSION');
  if (
    !new RegExp(
      `^https://raw\\.githubusercontent\\.com/huynhngochop/nam-app/[0-9a-f]{40}/apps/hair-style/hair3d/${ver}/$`,
    ).test(base)
  )
    errors.push(`hair3d.ts: HAIR3D_BASE phải ghim theo commit (40 ký tự) và trỏ tới hair3d/${ver}/: ${base}`);
  const distDir = join(app, 'hair3d', ver ?? 'v0');
  const want = new Map();
  for (const l of lines3d) {
    const m = entry3d.exec(l);
    if (!m) continue;
    const [, id, , , , mesh, tex, front] = m;
    want.set(`${id}.h3d`, Number(mesh));
    want.set(`${id}.tex.webp`, Number(tex));
    want.set(`${id}.front.webp`, Number(front));
  }
  for (const [f, size] of want) {
    const p = join(distDir, f);
    if (!existsSync(p)) errors.push(`hair3d/${ver}/${f}: thiếu`);
    else if (statSync(p).size !== size)
      errors.push(`hair3d/${ver}/${f}: ${statSync(p).size} byte, hair3d.ts ghi ${size}`);
  }
  if (existsSync(distDir))
    for (const f of readdirSync(distDir)) if (!want.has(f)) errors.push(`hair3d/${ver}/${f}: thừa`);
}
if (download > MAX_DOWNLOAD_TOTAL)
  errors.push(`mẫu 3D: tổng tải ${Math.round(download / 1024)} KB > ${MAX_DOWNLOAD_TOTAL / 1024} KB`);
if (thumbs > MAX_THUMBS_TOTAL)
  errors.push(`mẫu 3D: ảnh nhỏ trong app ${Math.round(thumbs / 1024)} KB > ${MAX_THUMBS_TOTAL / 1024} KB`);
if (existsSync(join(app, 'assets', 'hair3d')))
  for (const f of readdirSync(join(app, 'assets', 'hair3d')))
    if (!lines3d.some((l) => l.includes(`/hair3d/${f}'`)))
      errors.push(`assets/hair3d/${f}: thừa, không có trong hair3d.ts`);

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
  console.log(
    `Mẫu tóc: ${ids.length} mẫu 2D, ${lines3d.length} mẫu 3D (tải ${Math.round(download / 1024)} KB, ảnh nhỏ ${Math.round(thumbs / 1024)} KB) hợp lệ.`,
  );
}
