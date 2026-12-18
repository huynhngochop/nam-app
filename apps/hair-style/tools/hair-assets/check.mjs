#!/usr/bin/env node
// Kiểm ảnh kiểu tóc trong assets/hair: đủ tệp, cỡ tệp, 6 điểm neo nằm trong khung 1000×1000, thứ tự hợp lý.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets', 'hair');
const MAX = 120 * 1024;
const errors = [];
let count = 0;

if (!existsSync(root)) {
  console.log('Chưa có thư mục assets/hair: app đang dùng hình tạm cho mọi kiểu.');
  process.exit(0);
}

for (const id of readdirSync(root)) {
  const dir = join(root, id);
  if (!statSync(dir).isDirectory()) continue;
  count++;
  const front = join(dir, 'front.webp');
  if (!existsSync(front)) errors.push(`${id}: thiếu front.webp`);
  for (const f of ['front.webp', 'back.webp']) {
    const p = join(dir, f);
    if (existsSync(p) && statSync(p).size > MAX)
      errors.push(`${id}/${f}: ${Math.round(statSync(p).size / 1024)} KB > 120 KB`);
  }
  const ap = join(dir, 'anchors.json');
  if (!existsSync(ap)) {
    errors.push(`${id}: thiếu anchors.json`);
    continue;
  }
  let pts;
  try {
    pts = JSON.parse(readFileSync(ap, 'utf8'));
  } catch {
    errors.push(`${id}: anchors.json không đọc được`);
    continue;
  }
  if (!Array.isArray(pts) || pts.length !== 6) {
    errors.push(`${id}: cần đúng 6 điểm neo`);
    continue;
  }
  if (
    pts.some(
      (p) => typeof p?.x !== 'number' || typeof p?.y !== 'number' || p.x < 0 || p.x > 1000 || p.y < 0 || p.y > 1000,
    )
  )
    errors.push(`${id}: điểm neo phải là {x,y} trong khung 1000×1000`);
  const [top, tl, tr, jl, jr, chin] = pts;
  if (!(tl.x < tr.x && jl.x < jr.x)) errors.push(`${id}: điểm trái phải nằm bên trái điểm phải`);
  if (!(top.y < tl.y && tl.y < jl.y && jl.y < chin.y))
    errors.push(`${id}: thứ tự trên xuống dưới phải là trán, thái dương, hàm, cằm`);
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`Ảnh kiểu tóc: ${count} kiểu hợp lệ.`);
