/**
 * Bảng 40 màu tóc. Một màu chỉ là vài con số nên thêm màu = thêm một dòng.
 * Cột: id | tên | mã hex (màu hiển thị khi phủ lên tóc) | level 1 (đen) – 10 (bạch kim) |
 *      sắc (a ấm, l lạnh, t trung tính) | độ sáng da hợp (s sáng, b trung bình, n ngăm, o tối) | đi làm được (y/n)
 * Các hãng khuyên ngược nhau về ánh da (Garnier: da ấm hợp màu ấm; L'Oréal Úc: da ấm hợp màu khói), nên bảng này
 * cần một thợ nhuộm người Việt duyệt trước khi phát hành.
 */
import type { SkinDepth, Undertone } from '../lib/skin';

export type HairColor = {
  id: string;
  name: string;
  hex: string;
  level: number;
  tone: Undertone;
  depths: SkinDepth[];
  office: boolean;
};

const RAW = `
c01|Đen tự nhiên|#1d1915|1|t|sbno|y
c02|Đen ánh nâu|#2a1e18|2|a|sbno|y
c03|Đen ánh xanh|#171c26|1|l|sbo|y
c04|Nâu đen|#33241c|2|t|sbno|y
c05|Nâu socola|#4b3023|3|a|sbno|y
c06|Nâu mocha|#5c4436|4|t|sbn|y
c07|Nâu hạt dẻ|#5d3a25|4|a|sbn|y
c08|Nâu hạt dẻ đỏ|#683223|4|a|sbn|y
c09|Nâu lạnh|#4c3f3b|4|l|sb|y
c10|Nâu khói|#5c4c45|5|l|sb|y
c11|Nâu tây|#6d4a31|5|a|sbn|y
c12|Nâu caramel|#8a5a33|6|a|sbn|y
c13|Nâu vàng|#7d5a36|6|a|bn|y
c14|Nâu trà sữa|#9a7b5f|7|t|sb|y
c15|Nâu be|#a58d74|7|l|s|y
c16|Nâu lạnh sáng|#7a6a62|6|l|sb|y
c17|Nâu rêu|#4f4a36|5|l|sb|y
c18|Nâu matcha|#5b5a44|5|l|s|n
c19|Nâu tím|#4a3141|4|l|sb|y
c20|Nâu đỏ|#5f2b22|4|a|bno|y
c21|Nâu cam|#7a4428|5|a|bn|y
c22|Đỏ rượu vang|#5a1f2c|3|l|sbn|y
c23|Đỏ cherry|#6e1524|3|l|sb|n
c24|Đỏ đồng|#8c3f1f|6|a|sbn|n
c25|Cam đất|#9e5230|6|a|bn|n
c26|Cam cháy|#b5532a|7|a|sb|n
c27|Vàng đồng|#a36b3a|7|a|bn|n
c28|Vàng mật ong|#b9874a|7|a|sbn|n
c29|Vàng khói|#b8a68f|8|l|s|n
c30|Vàng chanh nhạt|#d8c48a|9|a|s|n
c31|Bạch kim|#e3ddd2|10|l|s|n
c32|Xám khói|#8a8987|8|l|sb|n
c33|Xám bạc|#b6b6b4|9|l|s|n
c34|Xanh rêu khói|#3f4a3d|4|l|sb|n
c35|Xanh đen|#1f2a3a|2|l|sbo|y
c36|Xanh dương khói|#3f5367|5|l|s|n
c37|Tím khói|#5c4b6c|5|l|sb|n
c38|Tím than|#2f2739|2|l|sbno|y
c39|Hồng khói|#b0858b|8|l|s|n
c40|Hồng đào|#c98f86|8|a|s|n
`;

const DEPTH: Record<string, SkinDepth> = { s: 'sang', b: 'trung-binh', n: 'ngam', o: 'toi' };
const TONE: Record<string, Undertone> = { a: 'am', l: 'lanh', t: 'trung-tinh' };

export const COLORS: HairColor[] = RAW.trim()
  .split('\n')
  .map((line) => {
    const [id, name, hex, level, tone, depths, office] = line.split('|');
    return {
      id,
      name,
      hex,
      level: Number(level),
      tone: TONE[tone],
      depths: depths.split('').map((d) => DEPTH[d]),
      office: office === 'y',
    };
  });

const BY_ID = new Map(COLORS.map((c) => [c.id, c]));
export const colorById = (id: string | null | undefined) => (id ? BY_ID.get(id) : undefined);

/** Mã màu để đưa thợ: level.sắc (1 lạnh, 3 ấm, 0 trung tính) kèm hex. */
export function salonCode(c: HairColor): string {
  return `${c.level}.${c.tone === 'lanh' ? 1 : c.tone === 'am' ? 3 : 0} · ${c.hex.toUpperCase()}`;
}

export function validateColors(list: HairColor[] = COLORS): string[] {
  const errs: string[] = [];
  const ids = new Set<string>();
  for (const c of list) {
    if (ids.has(c.id)) errs.push(`trùng id ${c.id}`);
    ids.add(c.id);
    if (!/^#[0-9a-f]{6}$/i.test(c.hex)) errs.push(`${c.id}: hex`);
    if (!(c.level >= 1 && c.level <= 10)) errs.push(`${c.id}: level`);
    if (!c.tone) errs.push(`${c.id}: sắc`);
    if (!c.depths.length || c.depths.some((d) => !d)) errs.push(`${c.id}: độ sáng da`);
  }
  return errs;
}
