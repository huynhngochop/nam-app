/**
 * Báo cáo kho template: số mẫu, kiểm tra hợp lệ (mọi mẫu tay + mẫu sinh lấy mẫu), dung lượng JS sau khi nén và
 * giấy phép font. Thoát mã 1 nếu có lỗi hoặc vượt ngân sách trong budget.json.
 *
 *   npx tsx apps/edit-video/tools/template-gen/report.ts [--all]
 *
 * --all kiểm tra cả 200.000 mẫu sinh (chừng một phút), mặc định lấy 5.000 mẫu rải đều.
 */
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { handParseErrors, handTemplates, templateCount } from '../../src/templates/catalog';
import { GEN_COUNT, generate, generatorStats } from '../../src/templates/generator';
import { FONTS } from '../../src/templates/library';
import { validateLibrary, validateTemplate } from '../../src/templates/validate';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const budget = JSON.parse(readFileSync(join(here, 'budget.json'), 'utf8')) as { jsMinKB: number; jsGzipKB: number };
const licenses = JSON.parse(readFileSync(join(root, 'assets/templates/licenses.json'), 'utf8')) as {
  fonts: { id: string; license: string }[];
};

const errors: string[] = [...handParseErrors(), ...validateLibrary()];
for (const t of handTemplates()) errors.push(...validateTemplate(t));
const all = process.argv.includes('--all');
const step = all ? 1 : Math.floor(GEN_COUNT / 5000);
let checked = 0;
const sigs = new Set<string>();
for (let k = 0; k < GEN_COUNT; k += step) {
  const t = generate(k);
  errors.push(...validateTemplate(t));
  sigs.add(JSON.stringify({ ...t, id: '', name: '' }));
  checked++;
}
if (sigs.size !== checked) errors.push(`mẫu sinh trùng: ${checked - sigs.size}`);
for (const f of FONTS)
  if (!licenses.fonts.some((l) => l.id === f.id && l.license === 'OFL-1.1'))
    errors.push(`font ${f.id} thiếu giấy phép OFL`);

const out = buildSync({
  entryPoints: [join(root, 'src/templates/index.ts')],
  bundle: true,
  minify: true,
  format: 'esm',
  write: false,
  target: 'es2020',
});
const js = out.outputFiles[0].contents;
const minKB = js.length / 1024;
const gzKB = gzipSync(js).length / 1024;
if (minKB > budget.jsMinKB) errors.push(`JS ${minKB.toFixed(1)} KB > ngân sách ${budget.jsMinKB} KB`);
if (gzKB > budget.jsGzipKB) errors.push(`JS nén ${gzKB.toFixed(1)} KB > ngân sách ${budget.jsGzipKB} KB`);

const count = templateCount();
const stats = generatorStats();
console.log(`Mẫu tay: ${count.hand}`);
console.log(
  `Mẫu sinh: ${count.generated} (bộ sinh v${stats.version}, không gian tổ hợp ${stats.space.toLocaleString('vi-VN')})`,
);
console.log(`Tổng: ${count.total}`);
console.log(`Đã kiểm tra ${checked} mẫu sinh${all ? ' (toàn bộ)' : ''}`);
console.log(`JS kho template: ${minKB.toFixed(1)} KB rút gọn, ${gzKB.toFixed(1)} KB nén gzip`);
if (errors.length) {
  console.error(`\n${errors.length} lỗi:\n${errors.slice(0, 50).join('\n')}`);
  process.exit(1);
}
console.log('Không có lỗi.');
