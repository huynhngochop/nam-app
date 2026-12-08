/**
 * Bài luyện Nghe và Đọc theo dạng câu hỏi IELTS, có giải thích đáp án.
 * Gồm bài soạn riêng cho phần luyện + các bài của bài kiểm tra đầu vào (dùng lại, không tốn thêm dung lượng).
 * Nội dung do Xuan English tự soạn.
 */
import { LISTENING, READING, isCorrect, type Answers, type Level, type Question } from './assessment';
import type { ScriptLine } from './voice';

export type QType = 'form' | 'mcq' | 'notes' | 'tfng' | 'headings' | 'gapfill';
export const QTYPE_VI: Record<QType, string> = {
  form: 'Điền form',
  mcq: 'Chọn đáp án',
  notes: 'Ghi chú bài giảng',
  tfng: 'True / False / Not Given',
  headings: 'Nối tiêu đề đoạn',
  gapfill: 'Điền từ tóm tắt',
};
/** Mẹo chung cho từng dạng — hiện trên đầu bài. */
export const QTYPE_TIP: Record<QType, string> = {
  form: 'Đọc trước các ô để đoán loại thông tin (tên, số, ngày). Cẩn thận khi người nói đổi ý.',
  mcq: 'Gạch từ khoá trong câu hỏi. Đáp án đúng thường được nói bằng từ khác (paraphrase).',
  notes: 'Ghi đúng số từ cho phép. Từ cần điền thường đứng sau chỗ người nói nhấn giọng.',
  tfng: 'True: bài nói đúng như vậy · False: bài nói ngược lại · Not Given: bài không khẳng định.',
  headings: 'Tiêu đề nói ý chính của cả đoạn, không phải một chi tiết trong đoạn.',
  gapfill: 'Từ điền phải đúng ngữ pháp với câu tóm tắt và lấy nguyên từ trong bài.',
};

export type ListenSet = {
  id: string;
  type: QType;
  level: Level;
  title: string;
  intro: string;
  script: ScriptLine[];
  questions: Question[];
};
export type ReadSet = { id: string; type: QType; level: Level; title: string; text: string; questions: Question[] };

const OWN_LISTEN: ListenSet[] = [
  {
    id: 'lp-hotel',
    type: 'form',
    level: 'easy',
    title: 'Đặt phòng khách sạn',
    intro: 'Hoàn thành ghi chú. Mỗi chỗ trống KHÔNG QUÁ HAI TỪ và/hoặc một số.',
    script: [
      { who: 'A', text: 'Good afternoon, Harbour View Hotel. How can I help?' },
      { who: 'B', text: "Hello, I'd like to book a room for next month, please." },
      { who: 'A', text: 'Certainly. Could I have your name?' },
      { who: 'B', text: "It's Sarah Mitchell. That's M, I, T, C, H, E, L, L." },
      { who: 'A', text: 'And how many nights will you be staying?' },
      { who: 'B', text: 'Three nights, from the twelfth of May.' },
      { who: 'A', text: 'What kind of room would you like?' },
      {
        who: 'B',
        text: "I'd booked a double last time, but actually could you change it to a twin? My sister is coming.",
      },
      { who: 'A', text: 'No problem. And your postcode, for the booking form?' },
      { who: 'B', text: "It's B S 8, 4 T J." },
    ],
    questions: [
      {
        id: 'lph1',
        kind: 'gap',
        prompt: 'Tên khách: Sarah ______',
        accept: ['mitchell'],
        explain: 'Họ được đánh vần: M-I-T-C-H-E-L-L.',
      },
      {
        id: 'lph2',
        kind: 'gap',
        prompt: 'Số đêm: ______',
        accept: ['3', 'three'],
        explain: '"Three nights, from the twelfth of May."',
      },
      {
        id: 'lph3',
        kind: 'gap',
        prompt: 'Loại phòng: ______',
        accept: ['twin', 'a twin', 'twin room'],
        explain: 'Bẫy đổi ý: nói "double" trước rồi đổi sang "twin". Đáp án là ý sau cùng.',
      },
      {
        id: 'lph4',
        kind: 'gap',
        prompt: 'Mã bưu điện: ______',
        accept: ['bs8 4tj', 'bs84tj', 'bs8-4tj'],
        explain: 'Nghe từng chữ cái và số: B S 8, 4 T J.',
      },
    ],
  },
  {
    id: 'lp-sport',
    type: 'mcq',
    level: 'mid',
    title: 'Giới thiệu trung tâm thể thao',
    intro: 'Chọn đáp án đúng A, B hoặc C.',
    script: [
      {
        text: 'Welcome to the new Westfield Sports Centre. Let me tell you about a few changes. The swimming pool, which used to close at eight, now stays open until ten on weekdays, although it still closes at six at weekends.',
      },
      {
        text: 'Membership used to be paid monthly, but most people told us they preferred to pay once, so we now offer an annual card. It works out about twenty percent cheaper.',
      },
      {
        text: "Finally, the café has moved. It was next to the main entrance, but it's now on the first floor, overlooking the tennis courts.",
      },
    ],
    questions: [
      {
        id: 'lps1',
        kind: 'mcq',
        prompt: 'Vào ngày thường, bể bơi đóng cửa lúc',
        options: ['6 giờ', '8 giờ', '10 giờ'],
        answer: 2,
        explain: '"now stays open until ten on weekdays" — 8 giờ là giờ cũ, 6 giờ là cuối tuần.',
      },
      {
        id: 'lps2',
        kind: 'mcq',
        prompt: 'Phần lớn hội viên muốn',
        options: ['trả theo tháng', 'trả một lần mỗi năm', 'trả theo lượt'],
        answer: 1,
        explain: '"preferred to pay once" = trả một lần → thẻ năm.',
      },
      {
        id: 'lps3',
        kind: 'mcq',
        prompt: 'Quán cà phê bây giờ ở',
        options: ['cạnh cửa chính', 'tầng một, nhìn ra sân tennis', 'cạnh bể bơi'],
        answer: 1,
        explain: 'Cạnh cửa chính là vị trí cũ ("It was next to…").',
      },
    ],
  },
];

const OWN_READ: ReadSet[] = [
  {
    id: 'rp-bees',
    type: 'tfng',
    level: 'mid',
    title: 'Urban beekeeping',
    text: 'Over the past decade, rooftop hives have appeared in cities from London to Tokyo. Supporters claim that urban bees are healthier than their rural counterparts, largely because city gardens offer a wider variety of flowers and are less exposed to pesticides. However, a 2019 survey found that hive numbers in some districts had grown faster than the supply of flowering plants, raising concerns about competition with wild pollinators. Several cities now require new beekeepers to register their hives, and London has introduced free training courses for beginners.',
    questions: [
      {
        id: 'rpb1',
        kind: 'tfng',
        prompt: 'Rooftop hives have become more common in cities over the last ten years.',
        answer: 'T',
        explain: '"Over the past decade, rooftop hives have appeared in cities…" khớp với câu hỏi.',
      },
      {
        id: 'rpb2',
        kind: 'tfng',
        prompt: 'Bees kept in cities are generally in better health than those in the countryside.',
        answer: 'NG',
        explain:
          'Bài chỉ nói "người ủng hộ cho rằng" (Supporters claim), không khẳng định đó là sự thật. Ý kiến ≠ sự thật.',
      },
      {
        id: 'rpb3',
        kind: 'tfng',
        prompt: 'In some areas, the number of hives increased more slowly than the number of flowering plants.',
        answer: 'F',
        explain: 'Bài nói ngược lại: số tổ ong tăng NHANH hơn cây có hoa.',
      },
      {
        id: 'rpb4',
        kind: 'tfng',
        prompt: 'Beginners in London must pay for their training.',
        answer: 'F',
        explain: '"London has introduced free training courses" → miễn phí, trái với câu hỏi.',
      },
      {
        id: 'rpb5',
        kind: 'tfng',
        prompt: 'Urban honey is more expensive than rural honey.',
        answer: 'NG',
        explain: 'Bài không nhắc tới giá mật ong.',
      },
    ],
  },
  {
    id: 'rp-headings',
    type: 'headings',
    level: 'hard',
    title: 'The four-day week',
    text: 'A. When a software company in Auckland cut its working week to four days without reducing pay, managers expected output to fall. Instead, productivity rose by a fifth over six months.\n\nB. Staff reported spending less time in meetings and more time on focused work. Many said they planned their days more carefully because they knew time was limited.\n\nC. Not every sector can copy the model easily. Hospitals and shops, which must stay open every day, would need to hire extra staff, raising costs considerably.\n\nD. Some economists warn that early results may be misleading, since employees who know they are part of a trial may simply work harder for a while.',
    questions: [
      {
        id: 'rph1',
        kind: 'mcq',
        prompt: 'Đoạn A',
        options: ['An unexpected result', 'Changes in daily habits', 'A limit to the idea', 'A reason for doubt'],
        answer: 0,
        explain: 'Quản lý tưởng năng suất giảm nhưng lại tăng → kết quả bất ngờ.',
      },
      {
        id: 'rph2',
        kind: 'mcq',
        prompt: 'Đoạn B',
        options: ['An unexpected result', 'Changes in daily habits', 'A limit to the idea', 'A reason for doubt'],
        answer: 1,
        explain: 'Đoạn nói nhân viên họp ít hơn, lên kế hoạch kỹ hơn → thay đổi thói quen làm việc.',
      },
      {
        id: 'rph3',
        kind: 'mcq',
        prompt: 'Đoạn C',
        options: ['An unexpected result', 'Changes in daily habits', 'A limit to the idea', 'A reason for doubt'],
        answer: 2,
        explain: 'Không phải ngành nào cũng áp dụng được → giới hạn của ý tưởng.',
      },
      {
        id: 'rph4',
        kind: 'mcq',
        prompt: 'Đoạn D',
        options: ['An unexpected result', 'Changes in daily habits', 'A limit to the idea', 'A reason for doubt'],
        answer: 3,
        explain: 'Nhà kinh tế cảnh báo kết quả có thể sai lệch → lý do để nghi ngờ.',
      },
    ],
  },
];

const typeOfListen = (qs: Question[]): QType => (qs.every((q) => q.kind === 'gap') ? 'notes' : 'mcq');
const typeOfRead = (qs: Question[]): QType => (qs.every((q) => q.kind === 'tfng') ? 'tfng' : 'mcq');

let listen: ListenSet[] | null = null;
let read: ReadSet[] | null = null;
export function listenSets(): ListenSet[] {
  listen ??= [
    ...OWN_LISTEN,
    ...LISTENING.map((p) => ({
      ...p,
      id: `lt-${p.id}`,
      type: p.id === 'l1' ? ('form' as QType) : typeOfListen(p.questions),
    })),
  ];
  return listen;
}
export function readSets(): ReadSet[] {
  read ??= [...OWN_READ, ...READING.map((p) => ({ ...p, id: `rt-${p.id}`, type: typeOfRead(p.questions) }))];
  return read;
}

/** Đáp án đúng để hiện sau khi chấm. */
export function answerText(q: Question): string {
  if (q.kind === 'gap') return q.accept[0];
  if (q.kind === 'tfng') return { T: 'TRUE', F: 'FALSE', NG: 'NOT GIVEN' }[q.answer];
  return q.options[q.answer];
}

export type PracticeLog = { set: string; skill: 'L' | 'R'; type: QType; correct: number; total: number; at: number };
export function scoreSet(qs: Question[], a: Answers): { correct: number; total: number } {
  return { correct: qs.filter((q) => isCorrect(q, a[q.id])).length, total: qs.length };
}

/** Dạng câu người học làm kém nhất (tỉ lệ đúng thấp nhất, cần ít nhất 1 lần làm) — để gợi ý luyện thêm. */
export function weakestType(logs: PracticeLog[], skill: 'L' | 'R'): QType | null {
  const m = new Map<QType, [number, number]>();
  for (const l of logs) {
    if (l.skill !== skill) continue;
    const v = m.get(l.type) ?? [0, 0];
    m.set(l.type, [v[0] + l.correct, v[1] + l.total]);
  }
  let best: QType | null = null;
  let rate = 2;
  for (const [t, [c, n]] of m) if (n && c / n < rate) [best, rate] = [t, c / n];
  return rate < 0.8 ? best : null;
}

/** Bài kế tiếp nên làm: ưu tiên dạng yếu nhất, rồi bài chưa làm. */
export function nextSet<T extends { id: string; type: QType }>(sets: T[], logs: PracticeLog[], weak: QType | null): T {
  const doneIds = new Set(logs.map((l) => l.set));
  return (
    sets.find((s) => s.type === weak && !doneIds.has(s.id)) ??
    sets.find((s) => !doneIds.has(s.id)) ??
    sets.find((s) => s.type === weak) ??
    sets[logs.length % sets.length]
  );
}
