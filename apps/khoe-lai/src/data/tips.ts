import type { Condition, Evidence, Tip, TipKind } from './types';
import { TIPS_2 } from './tips2';

/**
 * Mẹo tự chăm sóc, thông tin thuốc và mẹo dân gian. Quy tắc:
 * - không ghi liều thuốc, không đăng công thức bài thuốc tự sắc;
 * - mục nào cũng có nhãn mức bằng chứng và câu lưu ý (`NOTES`), hiện ở mọi nơi mục đó xuất hiện;
 * - mức bằng chứng cần chuyên gia xác nhận trước khi phát hành.
 */
const TIPS_1: Tip[] = [
  // ---- Chung cho mọi bệnh cơ xương khớp
  {
    id: 'van-dong-nhe',
    kind: 'self',
    level: 'good',
    title: 'Vẫn đi lại, làm việc nhẹ thay vì nằm yên nhiều ngày',
    body: 'Nằm lâu làm cơ yếu đi và hồi phục chậm hơn. Đi bộ ngắn nhiều lần trong ngày, nghỉ khi đau tăng.',
    for: ['lung', 'co', 'hong', 'goi'],
    sources: ['nhs-back-pain', 'nice-ng59'],
  },
  {
    id: 'chuom-am',
    kind: 'self',
    level: 'maybe',
    title: 'Chườm ấm 15–20 phút',
    body: 'Giúp cơ thả lỏng, dễ tập hơn. Không chườm lên vùng da đang tê vì khó cảm nhận nóng, dễ bỏng.',
    for: ['lung', 'co', 'lung-tren', 'vai'],
    sources: ['nhs-back-pain'],
  },
  {
    id: 'chuom-lanh',
    kind: 'self',
    level: 'maybe',
    title: 'Chườm lạnh khi mới bong gân, sưng nóng',
    body: 'Bọc đá trong khăn, chườm khoảng 15 phút, cách vài giờ một lần trong 1–2 ngày đầu. Không áp đá trực tiếp lên da.',
    for: ['chan', 'goi', 'tay'],
    sources: ['nhs-knee-pain'],
  },
  {
    id: 'ke-goi-ngu',
    kind: 'self',
    level: 'maybe',
    title: 'Kê gối khi ngủ',
    body: 'Nằm nghiêng kẹp gối giữa hai đầu gối, hoặc nằm ngửa kê gối dưới khoeo chân.',
    for: ['lung', 'hong'],
    sources: ['byt-phcn-2025'],
  },
  {
    id: 'man-hinh-ngang-mat',
    kind: 'self',
    level: 'maybe',
    title: 'Đưa màn hình lên ngang tầm mắt, nghỉ sau mỗi 30–60 phút',
    body: 'Cúi nhìn điện thoại, máy tính lâu làm cơ cổ vai mỏi. Đứng dậy vươn vai, làm vài lần thu cằm.',
    for: ['co', 'lung-tren', 'ham-mat'],
    sources: ['nhs-neck-pain'],
  },
  {
    id: 'giay-em',
    kind: 'self',
    level: 'maybe',
    title: 'Đi giày đế êm, có đệm gót',
    body: 'Hạn chế đi chân trần trên nền cứng khi đang đau gót, gan bàn chân.',
    for: ['chan'],
    sources: ['nhs-heel-pain'],
  },
  {
    id: 'giam-can-goi',
    kind: 'self',
    level: 'good',
    title: 'Giảm cân nếu đang thừa cân',
    body: 'Mỗi cân giảm được giúp đầu gối, cổ chân chịu lực ít hơn. Kết hợp tập cơ đùi đều đặn.',
    for: ['goi', 'chan'],
    sources: ['nhs-knee-pain'],
  },
  {
    id: 'dai-lung',
    kind: 'self',
    level: 'no',
    title: 'Đeo đai lưng cả ngày',
    body: 'Không được khuyến cáo cho đau thắt lưng thông thường; đeo lâu làm cơ lưng lười hoạt động.',
    for: ['lung'],
    sources: ['nice-ng59'],
  },
  // ---- Thuốc
  {
    id: 'thuoc-giam-dau-khong-ke-don',
    kind: 'meds',
    level: 'maybe',
    title: 'Thuốc giảm đau, chống viêm không kê đơn',
    body: 'Có thể giúp trong đợt đau. Hỏi dược sĩ loại phù hợp; không tự dùng kéo dài.',
    for: ['*'],
    sources: ['nice-ng59', 'nhs-back-pain'],
  },
  {
    id: 'cao-dan',
    kind: 'meds',
    level: 'weak',
    title: 'Cao dán, dầu xoa bóp',
    body: 'Có thể dễ chịu tạm thời. Không dán lên da tê hoặc trầy xước.',
    for: ['*'],
    sources: ['dan-gian'],
  },
  {
    id: 'thuoc-than-kinh-tu-mua',
    kind: 'meds',
    level: 'no',
    title: 'Tự mua thuốc giảm đau thần kinh để uống',
    body: 'Một số thuốc chỉ dùng khi bác sĩ kê và theo dõi. App không hướng dẫn tự dùng.',
    for: ['lung'],
    sources: ['nice-ng59'],
  },
  // ---- Dân gian
  {
    id: 'ngai-cuu-muoi',
    kind: 'folk',
    level: 'weak',
    title: 'Chườm lá ngải cứu rang muối',
    body: 'Mẹo dân gian, chưa có nghiên cứu đủ tin cậy. Nếu dùng, thử nhiệt trên tay trước; không đắp lên da tê.',
    for: ['lung', 'co', 'goi'],
    sources: ['dan-gian'],
  },
  {
    id: 'bai-thuoc-yhct',
    kind: 'folk',
    level: 'weak',
    title: 'Bài thuốc y học cổ truyền',
    body: 'Chỉ dùng khi thầy thuốc y học cổ truyền có chứng chỉ hành nghề khám và kê đơn. App không đăng công thức tự sắc.',
    for: ['*'],
    sources: ['dan-gian'],
  },
  {
    id: 'be-nan-cot-song',
    kind: 'folk',
    level: 'no',
    title: 'Bẻ, nắn cột sống tại nhà hoặc ở cơ sở không phép',
    body: 'Có thể làm tổn thương nặng hơn, nhất là khi đang tê chân, tê tay.',
    for: ['lung', 'co'],
    sources: ['dan-gian'],
  },
  {
    id: 'ruou-ngam-xoa',
    kind: 'folk',
    level: 'weak',
    title: 'Xoa rượu ngâm thuốc',
    body: 'Chưa rõ thành phần và hiệu quả; có thể gây bỏng rát, dị ứng da. Không uống rượu ngâm để chữa đau.',
    for: ['*'],
    sources: ['dan-gian'],
  },
];

export const TIPS: Tip[] = [...TIPS_1, ...TIPS_2];

/** Câu lưu ý cố định cho từng loại (theo thiết kế). Đổi câu ở đây, không viết lại trong màn hình. */
export const NOTES: Record<TipKind | 'exercise' | 'folkExercise', string> = {
  self: 'Thông tin tham khảo, không thay lời khuyên của bác sĩ.',
  meds: 'Có thể không phù hợp với bệnh và thuốc bạn đang dùng. Hỏi bác sĩ hoặc dược sĩ trước khi dùng.',
  folk: 'Mẹo dân gian, có thể chưa đúng với bệnh của bạn. Cần hỏi ý kiến bác sĩ trước khi áp dụng.',
  exercise:
    'Bài tập chỉ để tham khảo, không thay thế chẩn đoán và điều trị của bác sĩ. Đau tăng hoặc tê lan: dừng tập và đi khám.',
  folkExercise: 'Bài dưỡng sinh dân gian, có thể chưa đúng với bệnh của bạn. Hỏi bác sĩ trước khi tập.',
};

export const EVIDENCE_LABEL: Record<Evidence, string> = {
  good: 'Khuyến cáo rõ',
  maybe: 'Có thể giúp',
  weak: 'Chưa đủ bằng chứng',
  no: 'Không nên',
};

export const KIND_LABEL: Record<TipKind, string> = {
  self: 'Tự chăm sóc',
  meds: 'Thuốc',
  folk: 'Dân gian, bài thuốc',
};

/** Mẹo áp dụng cho một bệnh: theo id bệnh, nhóm bệnh, vùng của bệnh, hoặc '*'. Mẹo riêng của bệnh lên trước. */
export function tipsFor(c: Condition, kind?: TipKind) {
  const keys = new Set<string>(['*', c.id, c.group, ...c.regions]);
  const score = (t: Tip) => (t.for.includes(c.id) ? 0 : t.for.includes(c.group) ? 1 : t.for.includes('*') ? 3 : 2);
  return TIPS.filter((t) => (!kind || t.kind === kind) && t.for.some((f) => keys.has(f))).sort(
    (a, b) => score(a) - score(b),
  );
}

/** Dấu hiệu cần đi khám ngay (hiện trước khi mở lộ trình). */
export const RED_FLAGS = [
  'Khó tiểu, bí tiểu hoặc không nhịn được tiểu / đại tiện',
  'Tê vùng hậu môn, bộ phận sinh dục, mặt trong đùi',
  'Chân hoặc tay yếu dần, bước hụt, bàn chân rũ xuống',
  'Sốt, sụt cân không rõ lý do kèm đau',
  'Đau sau ngã, tai nạn hoặc va đập mạnh',
  'Đau dữ dội cả khi nằm yên, đêm không ngủ được',
  'Đang hoặc từng điều trị ung thư',
  'Đau ngực, khó thở, choáng ngất khi gắng sức',
];
