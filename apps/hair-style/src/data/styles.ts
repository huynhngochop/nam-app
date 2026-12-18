/**
 * Thư viện kiểu tóc: 26 nam + 42 nữ, kiểu nào cũng có mẫu 3D thật (tools/hair-assets/styles3d.txt). Viết dạng
 * một dòng một kiểu để chỉnh theo ý thợ tóc mà không sửa code (docs/lean-app.md mục 8). Kiểm thử ở tests/hair-style.test.ts chặn dòng sai cột, sai mã.
 *
 * Cột: id | giới (m/f) | tên | độ dài (n ngắn, v vừa, d dài) | chất tóc hợp (t thẳng, g gợn, x xoăn) |
 *      độ khó chăm (1 dễ – 3 khó) | dịp (l đi làm, c cưới/sự kiện, h hằng ngày) |
 *      điểm hợp 7 dáng mặt 0–9 theo thứ tự: trái xoan, tròn, vuông, dài, trái tim, kim cương, tam giác |
 *      tác dụng (câu lý do)
 * Mẫu 3D của mỗi mã (mesh, texture, ảnh mặt trước, ảnh nhỏ) nằm ở data/hair3d.ts, không khai ở đây.
 * Mã đã phát hành không dùng lại cho kiểu khác (m01–m30, f01–f30 là kiểu vẽ tạm cũ, đã bỏ).
 * Điểm hợp là điểm ban đầu theo nguyên tắc chung của nghề tóc; cần thợ người Việt duyệt trước khi phát hành.
 */
import type { FaceShape } from '../lib/face';
import { SHAPES } from '../lib/face';

export type Gender = 'm' | 'f';
export type Length = 'n' | 'v' | 'd';
export type Texture = 't' | 'g' | 'x';
export type Occasion = 'l' | 'c' | 'h';

export type HairStyle = {
  id: string;
  gender: Gender;
  name: string;
  length: Length;
  textures: Texture[];
  care: 1 | 2 | 3;
  occasions: Occasion[];
  fit: Record<FaceShape, number>;
  why: string;
};

export const LENGTH_NAMES: Record<Length, string> = { n: 'Ngắn', v: 'Vừa', d: 'Dài' };
export const TEXTURE_NAMES: Record<Texture, string> = { t: 'Thẳng', g: 'Gợn sóng', x: 'Xoăn' };
export const OCCASION_NAMES: Record<Occasion, string> = { l: 'Đi làm', c: 'Cưới, sự kiện', h: 'Hằng ngày' };
export const CARE_NAMES = { 1: 'Dễ chăm', 2: 'Chăm vừa', 3: 'Cần tạo kiểu' } as const;

const RAW = `
m31|m|Nam ngắn gọn|n|tg|1|lh|8686676|Ngắn gọn tự nhiên, hợp hầu hết khuôn mặt|
m32|m|Ngắn rối nhẹ|n|tgx|1|h|8778677|Vân rối nhẹ trên đỉnh, ít phải vuốt|
m33|m|Vuốt ngược gọn|n|tg|2|lc|8677466|Lộ trán gọn gàng, hợp mặt trái xoan và vuông|
m34|m|Vuốt dựng|n|tg|2|h|7789366|Đỉnh dựng cao làm mặt tròn trông dài hơn|
m35|m|Xoăn ngắn sát|n|x|1|h|8668577|Giữ xoăn tự nhiên, cắt gọn sát đầu|
m36|m|Vuốt ngược gợn sóng|v|gx|2|lc|8679576|Sóng vuốt ra sau tạo độ phồng, làm mặt thon|
m37|m|Buzz cut|n|tgx|1|h|8273534|Lộ trọn đường nét, hợp mặt cân đối và hàm rõ|
m38|m|Crew cut|n|tgx|1|lh|8586464|Ngắn gọn, nam tính, gần như không phải chăm|
m39|m|Ivy League|n|tg|1|lh|8686676|Hai bên gọn, đỉnh đủ dài để rẽ ngôi, lịch sự khi đi làm|
m40|m|Side part 7/3|n|tg|2|lhc|8686687|Đường ngôi lệch tạo nét gọn, làm mặt cân đối hơn|
m41|m|Undercut vuốt ngược|n|tg|2|lh|8779576|Hai bên ngắn, đỉnh cao làm mặt trông dài và thon|
m42|m|Slick back|n|tg|3|lc|8677466|Vuốt ngược để lộ trán, hợp mặt trái xoan và vuông|
m43|m|Quiff|n|tg|3|lch|8889576|Độ phồng phía trước kéo dài khuôn mặt|
m44|m|Pompadour|n|tg|3|c|7889466|Phồng cao và bóng, hợp dịp trang trọng|
m45|m|Two block Hàn|n|tg|2|h|8758778|Mái phủ trán làm ngắn khuôn mặt dài, phần dưới gọn|
m46|m|French crop|n|tg|1|lh|8778777|Mái ngắn vuông che trán, gọn và hiện đại|
m47|m|Textured crop|n|tgx|1|lh|8778677|Vân tóc rối có chủ ý trên đỉnh, ít phải vuốt|
m48|m|Tóc dựng ngắn|n|tg|2|h|7789466|Tóc dựng đều trên đỉnh làm mặt tròn trông dài hơn|
m49|m|Faux hawk|n|tg|2|h|7789366|Đỉnh nhô cao làm mặt tròn và vuông trông dài hơn|
m50|m|Xoăn ruffled|n|gx|2|h|8879577|Độ rối nhẹ trên đỉnh, che khuyết điểm trán|
m51|m|Rẽ ngôi giữa|v|t|2|h|8579665|Hai mảng mái ôm má làm mặt tròn trông thon|
m52|m|Tóc dài ngang vai|d|tgx|2|h|8569675|Tóc dài hai bên che bớt hàm rộng|
m53|m|Tết cornrows|n|gx|3|h|7577567|Tết sát đầu gọn gàng, giữ được lâu, hợp tóc xoăn|
m54|m|Low taper fade|n|gx|1|lh|8475544|Hai bên mờ dần xuống gáy, gọn và hiện đại|
m55|m|Dreads, hai bên fade|v|x|3|h|7679576|Lọn dreads trên đỉnh tạo chiều cao, hai bên mờ gọn|
m56|m|Ngắn tỉa lớp mái nhẹ|n|tg|1|lh|8778677|Tóc ngắn tỉa lớp phủ nhẹ trán, dễ chăm|
f31|f|Bob lệch che mắt|n|tg|2|h|8669777|Mảng mái dài lệch tạo đường chéo, làm thon mặt tròn|
f32|f|Bob mái lệch|n|tg|1|lh|8659777|Ngang cằm, mái lệch nhẹ cân lại trán rộng|
f33|f|Tết lệch một bên|d|tgx|2|ch|8778777|Bím lệch một bên làm mềm khuôn mặt|
f34|f|Dài thẳng rẽ giữa|d|t|1|lhc|8573766|Hai mảng dài ôm mặt, làm thon gò má|
f35|f|Đuôi ngựa|d|tgx|1|lh|8577464|Kéo tóc ra sau gọn gàng, trẻ trung|
f36|f|Pixie mái lệch|n|tg|1|h|8357564|Ngắn sát lộ cổ, mái lệch làm mềm trán|
f37|f|Bob ngang|n|t|1|lh|8559765|Đường cắt ngang dứt khoát cân lại trán rộng|
f38|f|Bob ngang mái bằng|n|t|2|h|7449765|Mái bằng che trán, làm mặt dài ngắn lại|
f39|f|Bob cụp|n|t|2|lh|8559765|Đuôi cụp ôm hàm, làm mềm cằm nhọn|
f40|f|Bob cụp mái bằng|n|t|2|lh|7449775|Mái bằng và đuôi cụp, hợp mặt dài, trán cao|
f41|f|Bob chữ A|n|t|2|lh|8669777|Ngắn sau dài trước tạo đường chéo làm thon mặt|
f42|f|Bob chữ A mái bằng|n|t|2|h|7559775|Đường chéo và mái bằng, cân lại mặt dài|
f43|f|Búi tết sau|d|tgx|2|c|8568565|Búi gọn có tết, thanh lịch cho dịp cưới hỏi|
f44|f|Búi phồng cổ điển|v|tg|3|c|8469574|Độ phồng trên đỉnh tạo chiều dài cho mặt tròn|
f45|f|Dài gợn vén một bên|d|tg|2|ch|8888777|Sóng vén một bên tạo đường chéo, mềm mại|
f46|f|Ngang vai uốn cụp|v|tg|2|lh|8778777|Đuôi cụp vào ôm cằm, gọn gàng nữ tính|
f47|f|Búi cao tết|d|tgx|2|ch|8469574|Búi cao tạo chiều dài cho mặt tròn|
f48|f|Dài thẳng mái thưa|d|t|1|lh|8669786|Mái thưa che bớt trán, tóc dài thẳng dễ chăm|
f49|f|Dài gợn rẽ giữa|d|tg|2|h|8879787|Sóng mềm hai bên tạo độ đầy cho mặt dài|
f50|f|Bob xoăn rối|n|gx|2|h|8679787|Lọn xoăn hai bên làm đầy mặt dài, hẹp|
f51|f|Ngang vai mái bằng|v|t|2|lh|7559775|Mái bằng ngang chân mày cân lại mặt dài|
f52|f|Dài buộc nửa đầu|d|tg|1|ch|8778677|Buộc nửa trên tạo chiều cao, nửa dưới mềm mại|
f53|f|Dài mái lệch|d|tg|1|h|8888777|Mái lệch tạo đường chéo, làm thon mặt tròn|
f54|f|Tết đuôi sau|d|tgx|2|lh|8577464|Bím gọn phía sau, lộ đường nét, năng động|
f55|f|Lob rẽ giữa|v|t|1|lhc|8788777|Độ dài vừa phải hợp hầu hết khuôn mặt|
f56|f|Xoăn sóng dài|d|gx|3|c|8689787|Lọn xoăn to bồng bềnh làm đầy mặt dài|
f57|f|Bob sóng cổ điển|n|g|3|c|8679787|Sóng cổ điển ngang cằm, nữ tính và sang|
f58|f|Bob tầng mái thưa|n|t|2|h|8669786|Mái thưa và tầng ngắn làm mặt trông nhỏ gọn|
f59|f|Xoăn lọn dài lệch|d|x|3|hc|8679787|Lọn xoăn dày lệch một bên tạo độ phồng, làm mặt thon|
f60|f|Dài tỉa lớp mái lệch|d|tg|2|lh|8789687|Lớp tỉa và mái lệch che bớt trán, làm mặt tròn thon gọn|
f61|f|Bob rẽ lệch dài|v|tg|2|lh|8789687|Mảng tóc lệch ôm một bên má, làm mặt tròn và vuông thon hơn|
f62|f|Tết sát đầu, lọn rủ|v|gx|3|hc|8577566|Tết gọn sát đầu, vài lọn rủ hai bên mềm mại|
f63|f|Dài suôn buộc nửa đầu|d|tg|2|ch|8689676|Tóc dài suôn, buộc nửa trên đầu làm mặt trông dài ra|
f64|f|Ngang vai mái thưa|v|tg|1|lh|8778777|Dài vừa, mái thưa nhẹ, dễ chăm hằng ngày|
f65|f|Búi afro hai bên|v|x|2|hc|7469566|Hai búi afro tròn hai bên tạo nét vui, hợp mặt dài|
f66|f|Tết xoăn đính hạt|v|x|3|c|8578667|Tết xoăn kèm hạt, nổi bật trong dịp lễ|
f67|f|Búi cao tết sát|v|gx|2|ch|8679456|Tết sát đầu dồn lên búi cao, kéo dài khuôn mặt|
f68|f|Afro buộc đuôi|v|x|2|lh|8578567|Buộc gọn ra sau, giữ độ phồng tự nhiên của tóc xoăn|
f69|f|Afro vuốt sát buộc đuôi|v|x|2|lc|8477467|Vuốt sát và bóng, gọn gàng cho dịp trang trọng|
f70|f|Tết cornrows hai dải|v|gx|3|h|7577567|Hai dải tết dài sát đầu, gọn và giữ được lâu|
f71|f|Buộc hai bên thấp|d|tg|1|h|7489676|Hai túm buộc thấp tạo độ rộng hai bên, hợp mặt dài|
f72|f|Dài gợn sóng tết hai bên|d|gx|3|hc|8689787|Sóng lớn và hai bím tết làm mềm nét mặt|
`;

function parse(raw: string): HairStyle[] {
  return raw
    .trim()
    .split('\n')
    .map((line) => {
      const c = line.split('|');
      const fit = {} as Record<FaceShape, number>;
      SHAPES.forEach((s, i) => (fit[s] = Number(c[7][i]) / 9));
      return {
        id: c[0],
        gender: c[1] as Gender,
        name: c[2],
        length: c[3] as Length,
        textures: c[4].split('') as Texture[],
        care: Number(c[5]) as 1 | 2 | 3,
        occasions: c[6].split('') as Occasion[],
        fit,
        why: c[8],
      };
    });
}

export const STYLES: HairStyle[] = parse(RAW);
const BY_ID = new Map(STYLES.map((s) => [s.id, s]));
export const styleById = (id: string | null | undefined) => (id ? BY_ID.get(id) : undefined);

/** Kiểm tra dữ liệu (dùng trong test): trả về danh sách lỗi. */
export function validateStyles(list: HairStyle[] = STYLES): string[] {
  const errs: string[] = [];
  const ids = new Set<string>();
  for (const s of list) {
    if (ids.has(s.id)) errs.push(`trùng id ${s.id}`);
    ids.add(s.id);
    if (!['m', 'f'].includes(s.gender)) errs.push(`${s.id}: giới`);
    if (!['n', 'v', 'd'].includes(s.length)) errs.push(`${s.id}: độ dài`);
    if (!s.textures.length || s.textures.some((t) => !'tgx'.includes(t))) errs.push(`${s.id}: chất tóc`);
    if (![1, 2, 3].includes(s.care)) errs.push(`${s.id}: độ khó chăm`);
    if (!s.occasions.length || s.occasions.some((o) => !'lch'.includes(o))) errs.push(`${s.id}: dịp`);
    if (SHAPES.some((sh) => !(s.fit[sh] >= 0 && s.fit[sh] <= 1))) errs.push(`${s.id}: điểm hợp`);
    if (!s.name || !s.why) errs.push(`${s.id}: thiếu tên hoặc lý do`);
  }
  return errs;
}
