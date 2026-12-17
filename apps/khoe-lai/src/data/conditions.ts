import type { Condition, Region, Stage, Tier } from './types';

/**
 * Danh mục bệnh. Mỗi dòng: tên, đuôi `*` = cần bác sĩ đồng ý trước khi tập, `!` = tập có giám sát.
 * Bệnh chưa có lộ trình viết riêng thì dựng lộ trình theo vùng (src/lib/program.ts).
 */
const GROUPS: { name: string; regions: Region[]; items: string }[] = [
  {
    name: 'Cổ – gáy',
    regions: ['co', 'lung-tren'],
    items:
      'Đau mỏi cổ vai gáy|Thoái hóa đốt sống cổ|Thoát vị đĩa đệm cổ*|Vẹo cổ cấp khi ngủ dậy|Cổ đưa ra trước (cổ rùa)|Đau cổ do dùng điện thoại|Tê tay do chèn rễ thần kinh cổ*|Đau đầu do căng cơ cổ',
  },
  {
    name: 'Lưng trên & tư thế',
    regions: ['lung-tren', 'co'],
    items:
      'Gù lưng do tư thế|Đau lưng giữa do ngồi lâu|Vai nhô ra trước|Vẹo cột sống nhẹ*|Cứng lồng ngực, khó thở sâu|Đau cơ liên sườn do tư thế',
  },
  {
    name: 'Thắt lưng',
    regions: ['lung', 'hong'],
    items:
      'Đau thắt lưng cấp|Đau thắt lưng mạn tính|Đau thắt lưng lan xuống chân, tê chân|Thoát vị đĩa đệm thắt lưng|Thoái hóa cột sống thắt lưng|Hẹp ống sống thắt lưng*|Trượt đốt sống mức nhẹ*|Hội chứng cơ hình lê|Đau khớp cùng chậu|Đau lưng do ngồi nhiều|Đau lưng khi cúi nhấc đồ|Cứng lưng buổi sáng|Viêm cột sống dính khớp*|Sau mổ cột sống thắt lưng*',
  },
  {
    name: 'Vai',
    regions: ['vai', 'lung-tren'],
    items:
      'Viêm quanh khớp vai|Vai đông cứng|Hội chứng chèn ép dưới mỏm cùng vai|Viêm gân chóp xoay|Rách chóp xoay đã điều trị*|Viêm gân cơ nhị đầu|Sau trật khớp vai đã nắn*|Mất vững khớp vai*|Sau mổ nội soi khớp vai*|Đau vai do ngủ nghiêng|Vôi hóa gân vai|Đau khớp cùng đòn',
  },
  {
    name: 'Khuỷu – cổ tay – bàn tay',
    regions: ['tay'],
    items:
      'Khuỷu tay tennis|Khuỷu tay golf|Hội chứng ống cổ tay|Viêm bao gân De Quervain|Ngón tay lò xo|Thoái hóa khớp ngón tay|Cứng cổ tay sau gãy xương*|Đau cổ tay do gõ phím|Tê ngón út do chèn thần kinh trụ|Bong gân cổ tay|Yếu cơ bàn tay ở người cao tuổi|Viêm khớp dạng thấp ở bàn tay*',
  },
  {
    name: 'Hông – háng – mông',
    regions: ['hong', 'lung'],
    items:
      'Thoái hóa khớp háng|Viêm bao hoạt dịch mấu chuyển lớn|Căng cơ khép háng|Căng cơ gập hông|Đau háng do ngồi lâu|Sau thay khớp háng*|Hoại tử chỏm xương đùi!|Đau mông sâu|Yếu cơ mông',
  },
  {
    name: 'Gối',
    regions: ['goi', 'hong'],
    items:
      'Thoái hóa khớp gối|Đau gối khi leo cầu thang|Hội chứng đau bánh chè – đùi|Viêm gân bánh chè|Hội chứng dải chậu – chày|Rách sụn chêm mức nhẹ*|Sau mổ nội soi sụn chêm*|Sau tái tạo dây chằng chéo trước*|Bong gân dây chằng bên gối|Viêm điểm bám gân chân ngỗng|Nang khoeo chân (Baker)*|Sau thay khớp gối*|Yếu cơ đùi trước|Cứng gối sau bó bột*|Đau lồi củ chày ở tuổi dậy thì*',
  },
  {
    name: 'Cổ chân – bàn chân',
    regions: ['chan', 'goi'],
    items:
      'Viêm cân gan chân|Viêm gân gót (Achilles)|Bong gân cổ chân|Lỏng cổ chân hay lật|Bàn chân bẹt|Gai gót chân|Đau mặt trong cẳng chân khi chạy|Ngón cái vẹo ngoài|Đau gan bàn chân trước*|Cứng cổ chân sau gãy xương*|Chuột rút bắp chân|Thoái hóa khớp cổ chân|Viêm gân chày sau|Sau mổ nối gân gót*',
  },
  {
    name: 'Thần kinh',
    regions: ['toan-than', 'goi'],
    items:
      'Sau đột quỵ: vận động tay!|Sau đột quỵ: đi lại, thăng bằng!|Parkinson: dáng đi!|Parkinson: độ linh hoạt!|Đa xơ cứng*|Liệt mặt ngoại biên (liệt VII)*|Tê chân do biến chứng tiểu đường*|Chóng mặt khi đổi tư thế*|Rối loạn tiền đình*|Run vô căn*|Hội chứng chân không yên|Tê bì tay chân do tư thế|Hồi phục sau chấn thương đầu nhẹ*',
  },
  {
    name: 'Tim mạch – hô hấp',
    regions: ['toan-than'],
    items:
      'Tăng huyết áp*|Sau nhồi máu cơ tim!|Suy tim ổn định!|Bệnh phổi tắc nghẽn mạn tính (COPD)*|Hen phế quản ổn định*|Hồi phục sau viêm phổi*|Mệt, khó thở kéo dài sau COVID*|Suy giãn tĩnh mạch chân|Phòng tắc mạch khi ngồi lâu, đi máy bay|Tập thở cho người ít vận động',
  },
  {
    name: 'Chuyển hóa – xương',
    regions: ['toan-than', 'goi'],
    items:
      'Tiểu đường típ 2*|Tiền tiểu đường|Thừa cân, béo phì|Loãng xương*|Gút ngoài cơn đau*|Mỡ máu cao|Gan nhiễm mỡ|Mất cơ ở người cao tuổi',
  },
  {
    name: 'Người cao tuổi',
    regions: ['toan-than', 'goi'],
    items:
      'Phòng ngã|Thăng bằng kém|Khó đứng dậy khỏi ghế|Cứng khớp buổi sáng|Đi lại chậm, nhanh mỏi|Sợ ngã sau một lần ngã*|Tập ngồi trên ghế cho người khó đi lại|Vận động giữ trí nhớ',
  },
  {
    name: 'Sàn chậu & phụ nữ',
    regions: ['san-chau', 'lung'],
    items:
      'Són tiểu khi ho, hắt hơi|Tiểu gấp|Phục hồi sau sinh thường*|Tách cơ bụng sau sinh*|Đau lưng khi mang thai*|Đau khớp mu khi mang thai*|Đau bụng kinh|Sa tạng chậu mức nhẹ*',
  },
  {
    name: 'Hàm – mặt – đầu',
    regions: ['ham-mat', 'co'],
    items:
      'Rối loạn khớp thái dương – hàm|Nghiến răng, mỏi hàm|Đau đầu do căng thẳng|Mỏi mắt, mỏi cổ do màn hình|Nuốt khó nhẹ ở người cao tuổi*',
  },
  {
    name: 'Thể thao & cơ bắp',
    regions: ['goi', 'chan', 'hong'],
    items:
      'Căng cơ đùi sau|Căng cơ bắp chân|Rách cơ mức nhẹ*|Chuột rút khi tập|Đau mỏi cơ sau tập|Viêm gân do động tác lặp lại|Đau vai khi bơi|Đau gối khi chạy|Phòng chấn thương cho người mới chạy|Hồi phục sau trận đấu',
  },
  {
    name: 'Sau phẫu thuật & bệnh mạn',
    regions: ['toan-than', 'vai'],
    items:
      'Phù tay sau mổ ung thư vú*|Vận động vai sau mổ ung thư vú*|Sau mổ tim!|Tập thở, đi lại sau mổ bụng*|Sau gãy xương đùi*|Đau xơ cơ*|Mệt mỏi mạn tính*|Viêm khớp dạng thấp*|Lupus: vận động nhẹ*',
  },
  {
    name: 'Thư giãn & giấc ngủ',
    regions: ['toan-than', 'co'],
    items: 'Khó ngủ: thả lỏng cơ trước khi ngủ|Căng thẳng: tập thở chậm|Mỏi người sau ngày làm việc',
  },
];

/** Lộ trình viết riêng (theo thiết kế). */
const PROGRAMS: Record<string, { intro: string; program: Stage[] }> = {
  'dau-that-lung-lan-xuong-chan-te-chan': {
    intro: 'Mỗi ngày 10–20 phút. Lên giai đoạn sau khi đau giảm và tập hết bài không thấy tê lan thêm.',
    program: [
      {
        name: 'Giảm đau',
        weeks: 'Tuần 1',
        exercises: ['nam-ghe-9090', 'nam-sap-khuyu', 'nghieng-chau', 'tho-bung', 'than-kinh-toa'],
      },
      {
        name: 'Vận động',
        weeks: 'Tuần 2–3',
        exercises: ['nam-sap-day', 'meo-bo', 'than-kinh-toa', 'cau-mong', 'di-bo'],
      },
      {
        name: 'Sức mạnh',
        weeks: 'Tuần 4–6',
        exercises: ['chim-cho', 'bo-chet', 'plank-nghieng-goi', 'gian-hinh-le', 'gap-bung-mcgill'],
      },
      {
        name: 'Phòng tái phát',
        weeks: 'Duy trì',
        exercises: ['ngoi-dung-ghe', 'cau-mong', 'chim-cho', 'di-bo'],
      },
    ],
  },
};

/** Bỏ dấu tiếng Việt, chữ thường, nối bằng '-'. */
export function slugify(s: string) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function tierOf(raw: string): Tier {
  return raw.endsWith('!') ? 'gs' : raw.endsWith('*') ? 'bs' : 'tu';
}

export const CONDITIONS: Condition[] = GROUPS.flatMap((g) =>
  g.items.split('|').map((raw) => {
    const name = raw.replace(/[*!]$/, '');
    const id = slugify(name);
    return { id, name, group: g.name, tier: tierOf(raw), regions: g.regions, ...PROGRAMS[id] };
  }),
);

export const GROUP_NAMES = GROUPS.map((g) => g.name);

const byId = new Map(CONDITIONS.map((c) => [c.id, c]));
export const conditionById = (id: string) => byId.get(id);

export const TIER_LABEL: Record<Tier, { label: string; short: string; note: string }> = {
  tu: { label: 'Tự tập được', short: 'Tự tập', note: 'Bài nhẹ, tự tập ở nhà theo hướng dẫn.' },
  bs: {
    label: 'Cần bác sĩ đồng ý',
    short: 'Hỏi bác sĩ',
    note: 'Chỉ tập khi bác sĩ đã khám và đồng ý cho bạn tập các bài này.',
  },
  gs: {
    label: 'Tập có giám sát',
    short: 'Giám sát',
    note: 'Cần tập theo phác đồ của cơ sở phục hồi chức năng, có người giám sát. App chỉ để bạn tham khảo.',
  },
};

/** Lộ trình mẫu cho màn Hôm nay khi người dùng chưa chọn bệnh. */
export const DEFAULT_CONDITION = 'dau-that-lung-lan-xuong-chan-te-chan';

/** Vùng chạm trên hình người → các nhóm bệnh. */
export const BODY_ZONES: {
  id: string;
  label: string;
  side: 'front' | 'back';
  x: number;
  y: number;
  groups: string[];
}[] = [
  { id: 'co', label: 'Cổ gáy', side: 'back', x: 0.5, y: 0.13, groups: ['Cổ – gáy'] },
  { id: 'vai', label: 'Vai', side: 'back', x: 0.24, y: 0.22, groups: ['Vai'] },
  { id: 'lung-tren', label: 'Lưng trên', side: 'back', x: 0.74, y: 0.3, groups: ['Lưng trên & tư thế'] },
  { id: 'lung', label: 'Thắt lưng', side: 'back', x: 0.5, y: 0.43, groups: ['Thắt lưng'] },
  { id: 'mong', label: 'Mông – hông', side: 'back', x: 0.76, y: 0.53, groups: ['Hông – háng – mông'] },
  { id: 'khoeo', label: 'Khoeo', side: 'back', x: 0.26, y: 0.72, groups: ['Gối'] },
  { id: 'got', label: 'Gót', side: 'back', x: 0.72, y: 0.92, groups: ['Cổ chân – bàn chân'] },
  { id: 'dau', label: 'Đầu – hàm', side: 'front', x: 0.5, y: 0.06, groups: ['Hàm – mặt – đầu'] },
  { id: 'vai-truoc', label: 'Vai', side: 'front', x: 0.24, y: 0.22, groups: ['Vai'] },
  { id: 'nguc', label: 'Ngực – thở', side: 'front', x: 0.76, y: 0.28, groups: ['Tim mạch – hô hấp'] },
  { id: 'tay', label: 'Khuỷu – tay', side: 'front', x: 0.78, y: 0.42, groups: ['Khuỷu – cổ tay – bàn tay'] },
  { id: 'hang', label: 'Háng', side: 'front', x: 0.24, y: 0.52, groups: ['Hông – háng – mông', 'Sàn chậu & phụ nữ'] },
  { id: 'goi', label: 'Gối', side: 'front', x: 0.74, y: 0.7, groups: ['Gối'] },
  { id: 'co-chan', label: 'Cổ chân', side: 'front', x: 0.26, y: 0.9, groups: ['Cổ chân – bàn chân'] },
];
