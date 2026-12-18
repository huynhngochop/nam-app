import { styleById, LENGTH_NAMES } from './data/styles';
import { colorById, salonCode } from './data/colors';
import type { Look } from './store';

/** Thẻ đưa thợ: tên kiểu, độ dài, mã màu gần đúng theo thang level của nghề nhuộm. */
export function salonCard(l: Pick<Look, 'styleId' | 'colorId' | 'strength'>): string[] {
  const s = styleById(l.styleId);
  const c = colorById(l.colorId);
  const lines: string[] = [];
  lines.push(s ? `Kiểu: ${s.name} (${LENGTH_NAMES[s.length].toLowerCase()})` : 'Kiểu: giữ kiểu hiện tại');
  if (c) lines.push(`Màu: ${c.name}, mã gần đúng ${salonCode(c)}, độ đậm ${Math.round(l.strength * 100)}%`);
  else lines.push('Màu: giữ màu tóc hiện tại');
  return lines;
}
