/**
 * Bài kiểm tra đầu vào 4 kỹ năng: Nghe, Đọc (chấm tự động, trong máy), Viết và Nói (AI chấm trên máy chủ).
 *
 * Mỗi phần Nghe/Đọc có 3 mức khó tăng dần (dễ · vừa · khó), mỗi mức 4 câu. Câu khó tính điểm nhiều hơn,
 * rồi quy về thang 40 câu và tra bảng quy đổi band của IELTS Academic. 12 câu nên chỉ là ước tính để xếp lộ trình.
 * Nội dung bài do Xuan English tự soạn.
 */
import type { ScriptLine } from './voice';

export type Skill = 'L' | 'R' | 'W' | 'S';
export const SKILLS: Skill[] = ['L', 'R', 'W', 'S'];
export const SKILL_VI: Record<Skill, string> = { L: 'Nghe', R: 'Đọc', W: 'Viết', S: 'Nói' };

/** `explain`: giải thích đáp án (tiếng Việt), hiện sau khi chấm ở phần luyện tập. */
export type Question = { explain?: string } & (
  | { id: string; kind: 'gap'; prompt: string; accept: string[] }
  | { id: string; kind: 'mcq'; prompt: string; options: string[]; answer: number }
  | { id: string; kind: 'tfng'; prompt: string; answer: 'T' | 'F' | 'NG' }
);

export type Level = 'easy' | 'mid' | 'hard';
export const LEVEL_VI: Record<Level, string> = { easy: 'Dễ', mid: 'Vừa', hard: 'Khó' };
const WEIGHT: Record<Level, number> = { easy: 1, mid: 1.5, hard: 2 };

export type ListeningPart = {
  id: string;
  level: Level;
  title: string;
  intro: string;
  script: ScriptLine[];
  questions: Question[];
};
export type ReadingPart = { id: string; level: Level; title: string; text: string; questions: Question[] };

export const TFNG_VI = { T: 'True', F: 'False', NG: 'Not Given' } as const;

export const LISTENING: ListeningPart[] = [
  {
    id: 'l1',
    level: 'easy',
    title: 'Đặt chỗ lớp nấu ăn',
    intro: 'Một người gọi điện đặt chỗ lớp học. Điền MỘT từ hoặc một con số.',
    script: [
      { who: 'A', text: 'Good morning, Riverside Community Centre. How can I help you?' },
      { who: 'B', text: "Hi, I'd like to book a place on the Thai cooking class, please." },
      { who: 'A', text: 'Of course. We have classes on Tuesday and Thursday evenings. Which would you prefer?' },
      { who: 'B', text: 'Thursday is better for me. On Tuesdays I play football.' },
      { who: 'A', text: 'Fine. Can I have your surname, please?' },
      { who: 'B', text: "Yes, it's Carter. C, A, R, T, E, R." },
      { who: 'A', text: 'Thank you, Mr Carter. The class starts at half past six and finishes at eight thirty.' },
      { who: 'B', text: 'And how much does it cost?' },
      {
        who: 'A',
        text: "It's forty-five pounds for the whole course of four weeks. That includes all the ingredients.",
      },
      { who: 'B', text: 'Great. Do I need to bring anything?' },
      { who: 'A', text: 'Just an apron. We provide everything else, including the knives.' },
    ],
    questions: [
      { id: 'l1a', kind: 'gap', prompt: 'Ngày học: ______', accept: ['thursday', 'thursdays'] },
      { id: 'l1b', kind: 'gap', prompt: 'Họ của người gọi: ______', accept: ['carter'] },
      { id: 'l1c', kind: 'gap', prompt: 'Học phí cả khoá: £______', accept: ['45', 'forty-five', 'forty five', '£45'] },
      { id: 'l1d', kind: 'gap', prompt: 'Học viên cần mang theo một cái ______', accept: ['apron', 'an apron'] },
    ],
  },
  {
    id: 'l2',
    level: 'mid',
    title: 'Giới thiệu vườn bách thảo',
    intro: 'Một hướng dẫn viên nói với du khách. Chọn đáp án đúng.',
    script: [
      {
        text: 'Welcome to Greenfield Botanical Gardens. Before we start, here are a few pieces of information.',
      },
      {
        text: 'The gardens first opened to the public in nineteen twenty-three, although the glasshouse you can see on your left was added much later, in the nineteen seventies.',
      },
      {
        text: "Today's tour will last about ninety minutes. We'll begin in the rose garden, then walk down to the lake, and we'll finish at the tropical glasshouse, where it's much warmer, so you may want to take your coats off there.",
      },
      {
        text: "Please note that the café near the main gate is closed today for repairs, but there's a small kiosk by the lake selling drinks and sandwiches.",
      },
      {
        text: 'Finally, photography is allowed everywhere except inside the orchid room, because the flash can damage the flowers.',
      },
    ],
    questions: [
      {
        id: 'l2a',
        kind: 'mcq',
        prompt: 'When was the glasshouse built?',
        options: ['In 1923', 'In the 1970s', 'Last year'],
        answer: 1,
      },
      {
        id: 'l2b',
        kind: 'mcq',
        prompt: 'Where does the tour finish?',
        options: ['In the rose garden', 'At the lake', 'At the tropical glasshouse'],
        answer: 2,
      },
      {
        id: 'l2c',
        kind: 'mcq',
        prompt: 'Where can visitors buy food today?',
        options: ['At the café near the main gate', 'At a kiosk by the lake', 'Inside the glasshouse'],
        answer: 1,
      },
      {
        id: 'l2d',
        kind: 'mcq',
        prompt: 'Why is photography not allowed in the orchid room?',
        options: ['The flowers may be damaged', 'The room is too dark', 'It is a private area'],
        answer: 0,
      },
    ],
  },
  {
    id: 'l3',
    level: 'hard',
    title: 'Bài giảng: đảo nhiệt đô thị',
    intro: 'Một đoạn bài giảng đại học. Chọn đáp án đúng hoặc điền MỘT con số.',
    script: [
      { text: "In today's lecture I want to look at what's known as the urban heat island effect." },
      {
        text: 'Put simply, cities tend to be noticeably warmer than the surrounding countryside, particularly at night.',
      },
      {
        text: 'Now, the most obvious explanation is the heat produced by cars and air conditioners, and that does play a part. However, most researchers would argue that it is a secondary factor.',
      },
      {
        text: 'The main cause is the materials cities are built from. Concrete and asphalt absorb heat during the day and release it slowly after sunset, which is why the difference is greatest at night rather than at midday.',
      },
      {
        text: 'Interestingly, one of the cheapest solutions turns out to be colour. Studies in several cities have found that painting roofs white, or a light colour, can lower indoor temperatures by up to three degrees.',
      },
      {
        text: "Trees help too, of course, but they take years to grow, and in very dense districts there's simply no space to plant them.",
      },
    ],
    questions: [
      {
        id: 'l3a',
        kind: 'mcq',
        prompt: 'According to the lecturer, the main cause of the effect is…',
        options: ['traffic and air conditioning', 'the materials cities are built from', 'a lack of wind'],
        answer: 1,
      },
      {
        id: 'l3b',
        kind: 'mcq',
        prompt: 'The temperature difference is greatest…',
        options: ['at midday', 'at night', 'only in summer'],
        answer: 1,
      },
      {
        id: 'l3c',
        kind: 'gap',
        prompt: 'Light-coloured roofs can lower indoor temperatures by up to ______ degrees.',
        accept: ['3', 'three'],
      },
      {
        id: 'l3d',
        kind: 'mcq',
        prompt: 'What is the problem with planting trees?',
        options: ['They are too expensive', 'They grow slowly and need space', 'They make the air more humid'],
        answer: 1,
      },
    ],
  },
];

export const READING: ReadingPart[] = [
  {
    id: 'r1',
    level: 'easy',
    title: 'Thông báo của thư viện',
    text: "Starting next month, Hillside Library will open on Sundays from 10 a.m. to 4 p.m. This change follows a survey in which more than half of local residents said they would visit more often at weekends. To cover the extra hours, the library will close one hour earlier on Mondays, at 6 p.m. instead of 7 p.m. Membership remains free for everyone living in the area, and members can now borrow up to eight books at a time, up from six. The library's popular children's reading club, which used to meet on Saturday mornings, will move to Sunday afternoons.",
    questions: [
      { id: 'r1a', kind: 'tfng', prompt: 'The library will be open for six hours on Sundays.', answer: 'T' },
      {
        id: 'r1b',
        kind: 'tfng',
        prompt: 'Most residents in the survey wanted longer opening hours on weekdays.',
        answer: 'F',
      },
      { id: 'r1c', kind: 'tfng', prompt: 'Members will have to pay a small fee from next month.', answer: 'F' },
      {
        id: 'r1d',
        kind: 'tfng',
        prompt: "The children's reading club is the library's oldest activity.",
        answer: 'NG',
      },
    ],
  },
  {
    id: 'r2',
    level: 'mid',
    title: 'Thử nghiệm làm việc 4 ngày',
    text: "When a software company in Auckland trialled a four-day working week, managers expected productivity to fall. Staff kept the same salary but worked thirty-two hours instead of forty. After six months, however, the company reported that output had stayed roughly the same, while sick days had dropped by almost a quarter. Employees said they spent less time in unnecessary meetings and felt more motivated on the days they did work. Not everyone was convinced. Some customers complained that it was harder to reach the support team on Fridays, and the company eventually had to arrange a rota so that a small number of staff were always available. The firm's director admitted that the model might not suit every industry, particularly those such as healthcare or retail, where someone must be physically present at all times.",
    questions: [
      {
        id: 'r2a',
        kind: 'mcq',
        prompt: 'What did managers originally predict?',
        options: ['Staff would leave', 'Productivity would fall', 'Salaries would rise'],
        answer: 1,
      },
      {
        id: 'r2b',
        kind: 'mcq',
        prompt: 'What happened to sick days?',
        options: ['They fell by about 25%', 'They doubled', 'They did not change'],
        answer: 0,
      },
      {
        id: 'r2c',
        kind: 'mcq',
        prompt: 'How did the company respond to customer complaints?',
        options: ['It ended the trial', 'It hired new staff', 'It organised a rota so someone was available'],
        answer: 2,
      },
      {
        id: 'r2d',
        kind: 'mcq',
        prompt: 'The director believes the four-day model…',
        options: [
          'should be adopted by all companies',
          'may be unsuitable for some sectors',
          'works best in healthcare',
        ],
        answer: 1,
      },
    ],
  },
  {
    id: 'r3',
    level: 'hard',
    title: 'Hiệu ứng kiểm tra trong học tập',
    text: 'For decades, rereading notes and highlighting textbooks were regarded as sensible ways to prepare for examinations. A growing body of research, however, suggests that such methods create an illusion of competence: material feels familiar, and learners mistake this familiarity for genuine understanding. By contrast, the so-called testing effect, the finding that actively retrieving information strengthens memory far more than passively reviewing it, has been replicated across age groups and subjects. In one frequently cited experiment, students who read a passage once and then attempted to recall it remembered considerably more a week later than those who read it four times. Crucially, the benefit held even when students received no feedback on their recall attempts, although feedback further increased the gains. Critics have pointed out that most studies involve relatively simple material, such as word lists or short texts, and question whether the effect extends to complex problem-solving. Recent work in mathematics and medical education has begun to address this concern, with broadly encouraging, if less dramatic, results.',
    questions: [
      {
        id: 'r3a',
        kind: 'mcq',
        prompt: 'According to the passage, rereading notes can lead learners to…',
        options: [
          'understand material more deeply',
          'overestimate how well they know something',
          'remember more after a week',
        ],
        answer: 1,
      },
      {
        id: 'r3b',
        kind: 'mcq',
        prompt: 'In the experiment, students who tried to recall the passage…',
        options: [
          'remembered more than those who reread it four times',
          'only benefited when they received feedback',
          'performed worse than the other group',
        ],
        answer: 0,
      },
      {
        id: 'r3c',
        kind: 'mcq',
        prompt: 'What does the passage say about feedback?',
        options: [
          'It is essential for the testing effect',
          'It adds to the benefit but is not required',
          'It reduces the effect',
        ],
        answer: 1,
      },
      {
        id: 'r3d',
        kind: 'mcq',
        prompt: "The critics' main concern is that…",
        options: [
          'the studies used too few participants',
          'the effect may not apply to complex tasks',
          'the experiments were too short',
        ],
        answer: 1,
      },
    ],
  },
];

export const WRITING_PROMPTS = [
  {
    id: 'w1',
    title: 'Học ngoại ngữ từ tiểu học',
    text: 'Some people think children should start learning a foreign language at primary school rather than secondary school. Do the advantages of this outweigh the disadvantages?',
  },
  {
    id: 'w2',
    title: 'Thời gian đi lại trong thành phố',
    text: 'In many cities, people spend more and more time travelling to and from work. What are the causes of this problem, and what can be done to solve it?',
  },
  {
    id: 'w3',
    title: 'Học trực tuyến',
    text: 'Online learning is gradually replacing traditional classrooms. To what extent do you agree or disagree?',
  },
];
/** Bài viết đầu vào rút gọn: khuyên 150–250 từ trong 20 phút; dưới mức này máy chủ từ chối chấm. */
export const WRITING_MIN_WORDS = 80;
export const WRITING_MINUTES = 20;

export const wordCount = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

const norm = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[.,!?;:"']/g, '')
    .replace(/\s+/g, ' ');

export type Answers = Record<string, string | number | undefined>;

export function isCorrect(q: Question, a: string | number | undefined): boolean {
  if (a === undefined || a === '') return false;
  if (q.kind === 'gap') return q.accept.some((x) => norm(x) === norm(String(a)));
  return a === q.answer;
}

// Bảng quy đổi (số câu đúng trên 40 → band) theo IELTS Academic, bản công bố công khai phổ biến.
const LISTENING_TABLE: [number, number][] = [
  [39, 9],
  [37, 8.5],
  [35, 8],
  [32, 7.5],
  [30, 7],
  [26, 6.5],
  [23, 6],
  [18, 5.5],
  [16, 5],
  [13, 4.5],
  [10, 4],
  [8, 3.5],
  [6, 3],
];
const READING_TABLE: [number, number][] = [
  [39, 9],
  [37, 8.5],
  [35, 8],
  [33, 7.5],
  [30, 7],
  [27, 6.5],
  [23, 6],
  [19, 5.5],
  [15, 5],
  [13, 4.5],
  [10, 4],
  [8, 3.5],
  [6, 3],
];
const MIN_BAND = 2.5;

export type SectionScore = { correct: number; total: number; raw40: number; band: number };

/** Chấm một phần Nghe hoặc Đọc: điểm có trọng số theo mức khó → quy về 40 câu → tra bảng. */
export function scoreSection(
  skill: 'L' | 'R',
  parts: { level: Level; questions: Question[] }[],
  answers: Answers,
): SectionScore {
  let got = 0;
  let max = 0;
  let correct = 0;
  let total = 0;
  for (const p of parts)
    for (const q of p.questions) {
      const ok = isCorrect(q, answers[q.id]);
      max += WEIGHT[p.level];
      total += 1;
      if (ok) {
        got += WEIGHT[p.level];
        correct += 1;
      }
    }
  const raw40 = max ? Math.round((got / max) * 40) : 0;
  const table = skill === 'L' ? LISTENING_TABLE : READING_TABLE;
  const band = table.find(([min]) => raw40 >= min)?.[1] ?? MIN_BAND;
  return { correct, total, raw40, band };
}

const round = (x: number) => Math.floor(x * 2 + 0.5) / 2;

/** Band tổng của IELTS: trung bình 4 kỹ năng, làm tròn tới 0.5 gần nhất (.25 lên .5, .75 lên 1). Thiếu kỹ năng → null. */
export function overallIelts(b: Partial<Record<Skill, number>>): number | null {
  const v = SKILLS.map((k) => b[k]);
  if (v.some((x) => x === undefined)) return null;
  return round((v as number[]).reduce((a, x) => a + x, 0) / 4);
}

/** Kỹ năng yếu nhất (để gợi ý ưu tiên khi chưa có nhận xét của AI). */
export function weakestSkill(b: Partial<Record<Skill, number>>): Skill | null {
  const have = SKILLS.filter((k) => b[k] !== undefined);
  if (!have.length) return null;
  return have.reduce((w, k) => (b[k]! < b[w]! ? k : w), have[0]);
}
