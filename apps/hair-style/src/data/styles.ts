/**
 * Thư viện kiểu tóc: 36 nam + 58 nữ; m31–m36 và f31–f58 có mẫu 3D thật (tools/hair-assets/styles3d.txt). Viết dạng
 * một dòng một kiểu để chỉnh theo ý thợ tóc mà không sửa code (docs/lean-app.md mục 8). Kiểm thử ở tests/hair-style.test.ts chặn dòng sai cột, sai mã.
 *
 * Cột: id | giới (m/f) | tên | độ dài (n ngắn, v vừa, d dài) | chất tóc hợp (t thẳng, g gợn, x xoăn) |
 *      độ khó chăm (1 dễ – 3 khó) | dịp (l đi làm, c cưới/sự kiện, h hằng ngày) |
 *      điểm hợp 7 dáng mặt 0–9 theo thứ tự: trái xoan, tròn, vuông, dài, trái tim, kim cương, tam giác |
 *      hình minh hoạ (SILHOUETTES, chỉ làm ảnh nhỏ khi chưa có mẫu tóc thật) | tác dụng (câu lý do)
 * Mẫu tóc thật để thử lên ảnh nằm ở assets/hair/<id> (danh sách: data/assets.ts), không khai ở đây.
 * Điểm hợp là điểm ban đầu theo nguyên tắc chung của nghề tóc; cần thợ người Việt duyệt trước khi phát hành.
 */
import type { FaceShape } from '../lib/face';
import { SHAPES } from '../lib/face';
import { SILHOUETTES, type SilhouetteId } from './silhouettes';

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
  silhouette: SilhouetteId;
  why: string;
};

export const LENGTH_NAMES: Record<Length, string> = { n: 'Ngắn', v: 'Vừa', d: 'Dài' };
export const TEXTURE_NAMES: Record<Texture, string> = { t: 'Thẳng', g: 'Gợn sóng', x: 'Xoăn' };
export const OCCASION_NAMES: Record<Occasion, string> = { l: 'Đi làm', c: 'Cưới, sự kiện', h: 'Hằng ngày' };
export const CARE_NAMES = { 1: 'Dễ chăm', 2: 'Chăm vừa', 3: 'Cần tạo kiểu' } as const;

const RAW = `
m01|m|Side part 7/3|n|tg|2|lhc|8686687|m-side|Đường ngôi lệch tạo nét gọn, làm mặt cân đối hơn|
m02|m|Undercut vuốt ngược|n|tg|2|lh|8779576|m-quiff|Hai bên ngắn, đỉnh cao làm mặt trông dài và thon|
m03|m|Two block Hàn|n|tg|2|h|8758778|m-fringe|Mái phủ trán làm ngắn khuôn mặt dài, phần dưới gọn|
m04|m|Crew cut|n|tgx|1|lh|8586464|m-crop|Ngắn gọn, nam tính, gần như không phải chăm|
m05|m|Buzz cut|n|tgx|1|h|8273534|m-buzz|Lộ trọn đường nét, hợp mặt cân đối và hàm rõ|
m06|m|Quiff|n|tg|3|lch|8889576|m-quiff|Độ phồng phía trước kéo dài khuôn mặt|
m07|m|Pompadour|n|tg|3|c|7889466|m-quiff|Phồng cao và bóng, hợp dịp trang trọng|
m08|m|Mái ngố Hàn|n|t|2|h|8649675|m-fringe|Mái dày che trán rộng, cân lại cằm nhọn|
m09|m|Layer nam|v|tg|2|h|8778777|m-side|Các lớp so le tạo độ phồng tự nhiên hai bên|
m10|m|Xoăn ruffled|n|gx|2|h|8879577|m-curly|Độ rối nhẹ trên đỉnh, che khuyết điểm trán|
m11|m|Mullet hiện đại|v|tgx|2|h|7569454|m-long|Phần gáy dài kéo dài đường nét, cá tính|
m12|m|Rẽ ngôi giữa|v|t|2|h|8579665|m-fringe|Hai mảng mái ôm má làm mặt tròn trông thon|
m13|m|French crop|n|tg|1|lh|8778777|m-fringe|Mái ngắn vuông che trán, gọn và hiện đại|
m14|m|Textured crop|n|tgx|1|lh|8778677|m-crop|Vân tóc rối có chủ ý trên đỉnh, ít phải vuốt|
m15|m|Slick back|n|tg|3|lc|8677466|m-quiff|Vuốt ngược để lộ trán, hợp mặt trái xoan và vuông|
m16|m|Faux hawk|n|tg|2|h|7789366|m-quiff|Đỉnh nhô cao làm mặt tròn và vuông trông dài hơn|
m17|m|Đầu đinh|n|tgx|1|lh|7584464|m-buzz|Ngắn đều, mát, dễ chăm cho người bận|
m18|m|Comma hair|n|t|3|h|8659686|m-fringe|Mái cong dấu phẩy làm mềm đường hàm|
m19|m|Half bun nam|d|tg|2|h|8568575|m-long|Búi nửa đầu gọn, kéo dài mặt tròn|
m20|m|Tóc dài ngang vai|d|tgx|2|h|8569675|m-long|Tóc dài hai bên che bớt hàm rộng|
m21|m|Uốn con sâu|v|gx|2|h|8668577|m-curly|Lọn xoăn tạo độ đầy hai bên, hợp mặt dài|
m22|m|Fade thấp|n|tgx|1|lh|8687565|m-crop|Hai bên mờ dần gọn gàng, đỉnh giữ độ dày|
m23|m|Fade cao|n|tgx|1|h|7788465|m-crop|Hai bên ngắn sát làm mặt tròn thon gọn|
m24|m|Ivy league|n|tg|1|lc|8678576|m-side|Kiểu công sở lịch sự, rẽ ngôi nhẹ|
m25|m|Caesar|n|tg|1|lh|7559686|m-fringe|Mái ngắn ngang trán, hợp mặt dài và trái tim|
m26|m|Side swept|v|t|2|lh|8778777|m-side|Mái hất chéo làm mềm trán rộng|
m27|m|Xoăn ngắn tự nhiên|n|x|1|h|8668577|m-curly|Giữ xoăn tự nhiên, cắt gọn hai bên|
m28|m|Spiky|n|t|2|h|7779465|m-quiff|Tóc dựng nhọn tạo chiều cao cho mặt tròn|
m29|m|Man bun|d|tg|2|h|8478564|m-long|Búi cao gọn, lộ đường xương mặt|
m30|m|Middle part dài|v|tg|2|h|8479674|m-long|Hai mảng dài ôm mặt, làm thon gò má|
f01|f|Bob ngang cằm|n|tg|1|lh|8659777|w-bob|Đường cắt ngang cằm cân lại trán rộng|
f02|f|Lob ngang vai|v|tg|1|lhc|9888877|w-lob|Độ dài vừa phải hợp hầu hết khuôn mặt|
f03|f|Dài thẳng|d|t|1|lhc|8673766|w-long|Đường thẳng dài làm mặt tròn trông thon|
f04|f|Layer dài|d|tg|2|lhc|9878777|w-long|Các lớp quanh mặt làm mềm góc hàm|
f05|f|Uốn sóng lơi|d|tg|2|ch|8889787|w-wavy|Sóng mềm hai bên tạo độ đầy cho mặt dài|
f06|f|Uốn cụp đuôi|v|t|2|lh|8778777|w-lob|Đuôi cụp vào ôm cằm, gọn gàng nữ tính|
f07|f|Mái thưa Hàn|v|tg|2|lh|8669786|w-bangs|Mái thưa che bớt trán, làm mặt dài ngắn lại|
f08|f|Mái ngố|v|t|2|h|7449765|w-bangs|Mái dày ngang chân mày cân lại mặt dài|
f09|f|Pixie|n|tg|1|h|8357564|w-pixie|Ngắn sát lộ cổ, hợp mặt trái xoan và trái tim|
f10|f|Tóc tém|n|t|1|h|8358564|w-pixie|Gọn, mát, cá tính cho người bận|
f11|f|Bob cụp|n|t|2|lh|8559765|w-bob|Đuôi cụp ôm hàm, làm mềm cằm nhọn|
f12|f|Bob so le|n|tg|2|h|8669777|w-bob|Ngắn trước dài sau tạo đường chéo làm thon mặt|
f13|f|Wolf cut|v|gx|2|h|8778777|w-curtain|Nhiều lớp, phồng đỉnh và tỉa mỏng đuôi|
f14|f|Shag|v|gx|2|h|8688787|w-curtain|Lớp rối tự nhiên che bớt góc hàm|
f15|f|Butterfly cut|d|tg|2|ch|9878777|w-curtain|Lớp ngắn quanh mặt như cánh bướm, làm thon gò má|
f16|f|Hime cut|d|t|3|h|7349675|w-bangs|Mái ngang và hai mảng ngang má, cân mặt dài|
f17|f|Đuôi ngựa cao|d|tgx|1|lh|8577464|w-ponytail|Kéo tóc lên cao làm mặt trông thon và trẻ|
f18|f|Búi thấp|d|tgx|1|lc|8568565|w-updo|Gọn, thanh lịch, hợp dịp cưới hỏi|
f19|f|Búi củ tỏi|d|tgx|1|h|8469574|w-updo|Búi cao tạo chiều dài cho mặt tròn|
f20|f|Tết lệch|d|tgx|2|ch|8778777|w-long|Bím lệch một bên làm mềm khuôn mặt|
f21|f|Xoăn lọn to|d|tg|3|c|8689787|w-wavy|Lọn to hai bên làm đầy mặt dài, hẹp|
f22|f|Ngắn uốn phồng|n|tg|2|lh|7559687|w-bob|Độ phồng hai bên cân lại cằm nhọn|
f23|f|Rẽ ngôi lệch dài|d|tg|1|lhc|8888777|w-long|Ngôi lệch tạo đường chéo, làm thon mặt tròn|
f24|f|Mái bay|v|t|2|lh|8788787|w-curtain|Mái tỉa mỏng hất sang hai bên, che trán vừa phải|
f25|f|Mái rèm|v|tg|2|lhc|8888887|w-curtain|Mái chia đôi ôm gò má, làm mềm mọi dáng mặt|
f26|f|Long bob uốn|v|tg|2|lhc|8889787|w-lob|Sóng nhẹ ngang vai, nữ tính và dễ chăm|
f27|f|Layer ngắn|n|tg|2|h|8768777|w-bob|Nhiều lớp ngắn tạo độ phồng, mặt trông thon|
f28|f|Ngang vai uốn đuôi|v|tg|2|lh|8888787|w-lob|Đuôi uốn ra ngoài tạo độ rộng ở ngang cằm|
f29|f|Half up half down|d|tg|1|ch|8778677|w-wavy|Buộc nửa trên tạo chiều cao, nửa dưới mềm mại|
f30|f|Xoăn tự nhiên dài|d|x|2|h|8789787|w-wavy|Giữ xoăn tự nhiên, tỉa lớp cho gọn|
m31|m|Nam ngắn gọn|n|tg|1|lh|8686676|m-crop|Ngắn gọn tự nhiên, hợp hầu hết khuôn mặt|
m32|m|Ngắn rối nhẹ|n|tgx|1|h|8778677|m-crop|Vân rối nhẹ trên đỉnh, ít phải vuốt|
m33|m|Vuốt ngược gọn|n|tg|2|lc|8677466|m-quiff|Lộ trán gọn gàng, hợp mặt trái xoan và vuông|
m34|m|Vuốt dựng|n|tg|2|h|7789366|m-quiff|Đỉnh dựng cao làm mặt tròn trông dài hơn|
m35|m|Xoăn ngắn sát|n|x|1|h|8668577|m-curly|Giữ xoăn tự nhiên, cắt gọn sát đầu|
m36|m|Vuốt ngược gợn sóng|v|gx|2|lc|8679576|m-quiff|Sóng vuốt ra sau tạo độ phồng, làm mặt thon|
f31|f|Bob lệch che mắt|n|tg|2|h|8669777|w-bob|Mảng mái dài lệch tạo đường chéo, làm thon mặt tròn|
f32|f|Bob mái lệch|n|tg|1|lh|8659777|w-bob|Ngang cằm, mái lệch nhẹ cân lại trán rộng|
f33|f|Tết lệch một bên|d|tgx|2|ch|8778777|w-long|Bím lệch một bên làm mềm khuôn mặt|
f34|f|Dài thẳng rẽ giữa|d|t|1|lhc|8573766|w-long|Hai mảng dài ôm mặt, làm thon gò má|
f35|f|Đuôi ngựa|d|tgx|1|lh|8577464|w-ponytail|Kéo tóc ra sau gọn gàng, trẻ trung|
f36|f|Pixie mái lệch|n|tg|1|h|8357564|w-pixie|Ngắn sát lộ cổ, mái lệch làm mềm trán|
f37|f|Bob ngang|n|t|1|lh|8559765|w-bob|Đường cắt ngang dứt khoát cân lại trán rộng|
f38|f|Bob ngang mái bằng|n|t|2|h|7449765|w-bangs|Mái bằng che trán, làm mặt dài ngắn lại|
f39|f|Bob cụp|n|t|2|lh|8559765|w-bob|Đuôi cụp ôm hàm, làm mềm cằm nhọn|
f40|f|Bob cụp mái bằng|n|t|2|lh|7449775|w-bangs|Mái bằng và đuôi cụp, hợp mặt dài, trán cao|
f41|f|Bob chữ A|n|t|2|lh|8669777|w-bob|Ngắn sau dài trước tạo đường chéo làm thon mặt|
f42|f|Bob chữ A mái bằng|n|t|2|h|7559775|w-bangs|Đường chéo và mái bằng, cân lại mặt dài|
f43|f|Búi tết sau|d|tgx|2|c|8568565|w-updo|Búi gọn có tết, thanh lịch cho dịp cưới hỏi|
f44|f|Búi phồng cổ điển|v|tg|3|c|8469574|w-updo|Độ phồng trên đỉnh tạo chiều dài cho mặt tròn|
f45|f|Dài gợn vén một bên|d|tg|2|ch|8888777|w-wavy|Sóng vén một bên tạo đường chéo, mềm mại|
f46|f|Ngang vai uốn cụp|v|tg|2|lh|8778777|w-lob|Đuôi cụp vào ôm cằm, gọn gàng nữ tính|
f47|f|Búi cao tết|d|tgx|2|ch|8469574|w-updo|Búi cao tạo chiều dài cho mặt tròn|
f48|f|Dài thẳng mái thưa|d|t|1|lh|8669786|w-bangs|Mái thưa che bớt trán, tóc dài thẳng dễ chăm|
f49|f|Dài gợn rẽ giữa|d|tg|2|h|8879787|w-wavy|Sóng mềm hai bên tạo độ đầy cho mặt dài|
f50|f|Bob xoăn rối|n|gx|2|h|8679787|w-bob|Lọn xoăn hai bên làm đầy mặt dài, hẹp|
f51|f|Ngang vai mái bằng|v|t|2|lh|7559775|w-bangs|Mái bằng ngang chân mày cân lại mặt dài|
f52|f|Dài buộc nửa đầu|d|tg|1|ch|8778677|w-wavy|Buộc nửa trên tạo chiều cao, nửa dưới mềm mại|
f53|f|Dài mái lệch|d|tg|1|h|8888777|w-long|Mái lệch tạo đường chéo, làm thon mặt tròn|
f54|f|Tết đuôi sau|d|tgx|2|lh|8577464|w-ponytail|Bím gọn phía sau, lộ đường nét, năng động|
f55|f|Lob rẽ giữa|v|t|1|lhc|8788777|w-lob|Độ dài vừa phải hợp hầu hết khuôn mặt|
f56|f|Xoăn sóng dài|d|gx|3|c|8689787|w-wavy|Lọn xoăn to bồng bềnh làm đầy mặt dài|
f57|f|Bob sóng cổ điển|n|g|3|c|8679787|w-bob|Sóng cổ điển ngang cằm, nữ tính và sang|
f58|f|Bob tầng mái thưa|n|t|2|h|8669786|w-bangs|Mái thưa và tầng ngắn làm mặt trông nhỏ gọn|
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
        silhouette: c[8] as SilhouetteId,
        why: c[9],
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
    if (!(s.silhouette in SILHOUETTES)) errs.push(`${s.id}: hình tạm ${s.silhouette}`);
    if (!s.name || !s.why) errs.push(`${s.id}: thiếu tên hoặc lý do`);
  }
  return errs;
}
