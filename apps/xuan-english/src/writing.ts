/**
 * Luyện Viết IELTS: đề Task 1 (mô tả số liệu) và Task 2 (nghị luận), khung đoạn văn từng bước.
 * Quy tắc trình độ (chốt 02/12/2026): từ band 5.0 trở lên, Viết có trong giáo án hằng ngày;
 * dưới 5.0, Viết là tùy chọn, không tính vào chuỗi ngày học.
 * Nội dung do Xuan English tự soạn; số liệu Task 1 là số liệu minh hoạ.
 */
import { WRITING_PROMPTS } from './assessment';

export const WRITING_REQUIRED_FROM = 5;
/** Viết có bắt buộc trong giáo án hằng ngày không, theo trình độ tổng hiện tại. */
export const writingRequired = (level: number) => level >= WRITING_REQUIRED_FROM;

export type Task1 = {
  id: string;
  task: 1;
  title: string;
  text: string;
  unit: string;
  series: { label: string; value: number }[];
};
export type Task2 = { id: string; task: 2; title: string; type: string; text: string };
export type WritingTask = Task1 | Task2;

export const TASK_SPEC = {
  1: { minutes: 20, words: 150, min: 80 },
  2: { minutes: 40, words: 250, min: 80 },
} as const;

export const TASK1: Task1[] = [
  {
    id: 't1-visitors',
    task: 1,
    title: 'Khách du lịch tới Đà Nẵng',
    text: 'The chart below shows the number of international visitors to a coastal city between 2016 and 2023. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
    unit: 'nghìn lượt',
    series: [
      { label: '2016', value: 1200 },
      { label: '2018', value: 2100 },
      { label: '2020', value: 400 },
      { label: '2021', value: 150 },
      { label: '2022', value: 900 },
      { label: '2023', value: 2400 },
    ],
  },
  {
    id: 't1-energy',
    task: 1,
    title: 'Nguồn điện của một quốc gia',
    text: 'The chart below shows the share of electricity produced from different sources in one country in 2022. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
    unit: '%',
    series: [
      { label: 'Than', value: 46 },
      { label: 'Thuỷ điện', value: 28 },
      { label: 'Khí', value: 12 },
      { label: 'Mặt trời', value: 9 },
      { label: 'Gió', value: 5 },
    ],
  },
];

export const TASK2: Task2[] = [
  {
    id: 't2-free-uni',
    task: 2,
    title: 'Đại học miễn phí',
    type: 'Opinion',
    text: 'Some people think university education should be free for everyone. To what extent do you agree or disagree?',
  },
  {
    id: 't2-cars',
    task: 2,
    title: 'Hạn chế ô tô trong thành phố',
    type: 'Problem – Solution',
    text: 'Traffic congestion is becoming a serious problem in many cities. What are the causes, and what measures could be taken to solve it?',
  },
  {
    id: 't2-ads',
    task: 2,
    title: 'Quảng cáo nhắm vào trẻ em',
    type: 'Discussion',
    text: 'Some people believe advertising aimed at children should be banned, while others think it is acceptable. Discuss both views and give your own opinion.',
  },
  ...WRITING_PROMPTS.map((p) => ({
    id: `t2-${p.id}`,
    task: 2 as const,
    title: p.title,
    type: 'Opinion',
    text: p.text,
  })),
];

export function taskById(id: string): WritingTask | undefined {
  return [...TASK1, ...TASK2].find((t) => t.id === id);
}

/** Các bước viết và khung gợi ý (tắt khi luyện như thi thật). */
export const STEPS: Record<1 | 2, { key: string; label: string; frame: string }[]> = {
  1: [
    { key: 'intro', label: 'Mở bài', frame: 'Viết lại đề bằng từ khác: The chart illustrates… between … and …' },
    {
      key: 'overview',
      label: 'Tổng quan',
      frame: 'Overall, … (xu hướng chính, số cao nhất/thấp nhất). Không đưa số liệu chi tiết.',
    },
    { key: 'body1', label: 'Thân 1', frame: 'Nhóm số liệu thứ nhất: số cụ thể + so sánh (rose from … to …).' },
    { key: 'body2', label: 'Thân 2', frame: 'Nhóm số liệu còn lại, so sánh với nhóm 1 (by contrast, …).' },
  ],
  2: [
    { key: 'intro', label: 'Mở bài', frame: 'Viết lại đề + nêu rõ quan điểm của bạn (1–2 câu).' },
    { key: 'body1', label: 'Thân 1', frame: 'Ý chính → Giải thích → Ví dụ cụ thể → Liên hệ lại đề.' },
    { key: 'body2', label: 'Thân 2', frame: 'Ý thứ hai (hoặc mặt còn lại) theo cùng khung: ý → giải thích → ví dụ.' },
    { key: 'end', label: 'Kết bài', frame: 'In conclusion, … nhắc lại quan điểm bằng từ khác, không thêm ý mới.' },
  ],
};

/** Đoạn đang viết = số đoạn đã có (ngăn bằng dòng trống), tối đa bằng số bước. */
export function currentStep(text: string, task: 1 | 2): number {
  const paras = text.split(/\n\s*\n/).filter((p) => p.trim()).length;
  return Math.min(STEPS[task].length - 1, Math.max(0, paras - (text.endsWith('\n\n') ? 0 : 1)));
}

/** Đề kế tiếp nên viết: Task 2 nhiều hơn (gấp đôi điểm), xen Task 1; tránh đề đã viết. */
export function nextTask(doneIds: string[]): WritingTask {
  const all: WritingTask[] = [TASK2[0], TASK1[0], TASK2[1], TASK2[2], TASK1[1], ...TASK2.slice(3)];
  return all.find((t) => !doneIds.includes(t.id)) ?? all[doneIds.length % all.length];
}
