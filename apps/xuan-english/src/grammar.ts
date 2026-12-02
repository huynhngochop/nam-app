/**
 * Bài ngữ pháp ngắn cho IELTS: quy tắc 30 giây, ví dụ dùng trong bài thi, 6–8 câu luyện có giải thích.
 * Mỗi bài gắn với mã lỗi người Việt hay gặp (bảng `error_codes` trên máy chủ, VN-xx) để chọn bài theo lỗi thật.
 * Nội dung do Xuan English tự soạn, nằm trong app nên học được khi không có mạng.
 */
import type { LearnerError } from './api';

export type GrammarQuiz = { q: string; options: string[]; answer: number; why: string };
export type GrammarLesson = {
  id: string;
  title: string;
  /** Band nên học: bài nền cho người dưới 6, bài nâng cao cho 6.5 trở lên. */
  band: number;
  codes: string[];
  rules: { name: string; rule: string; eg: string }[];
  /** Ví dụ trong bài thi: W1 = Writing Task 1, W2 = Task 2, S = Speaking. */
  uses: { where: 'W1' | 'W2' | 'S'; text: string }[];
  quiz: GrammarQuiz[];
};

export const GRAMMAR: GrammarLesson[] = [
  {
    id: 'sva',
    title: 'Chủ ngữ và động từ cho khớp',
    band: 4.5,
    codes: ['VN-01', 'VN-03', 'VN-05', 'VN-06'],
    rules: [
      { name: 'Ngôi thứ ba', rule: 'he / she / it / danh từ số ít + V-s', eg: 'My brother works in a bank.' },
      { name: 'Có to be', rule: 'chủ ngữ + am/is/are + tính từ', eg: 'The city is very crowded.' },
      { name: 'There is/are', rule: 'Có cái gì: There is + số ít, There are + số nhiều', eg: 'There are many parks.' },
    ],
    uses: [
      { where: 'S', text: 'My hometown is quite small, but there are a lot of good restaurants.' },
      { where: 'W2', text: 'Every student needs access to a computer.' },
    ],
    quiz: [
      {
        q: 'My mother ___ as a nurse.',
        options: ['work', 'works', 'working'],
        answer: 1,
        why: '"My mother" là ngôi thứ ba số ít → works.',
      },
      {
        q: '___ many tourists in Hoi An in summer.',
        options: ['There have', 'There are', 'It has'],
        answer: 1,
        why: 'Nói "có" cái gì dùng There is/are, không dùng "There have".',
      },
      {
        q: 'The weather ___ really hot today.',
        options: ['is', '—', 'are'],
        answer: 0,
        why: 'Trước tính từ cần to be.',
      },
      {
        q: 'I have visited three ___ this year.',
        options: ['country', 'countries', 'countrys'],
        answer: 1,
        why: 'Số nhiều của danh từ đếm được: country → countries.',
      },
      {
        q: 'Each of the students ___ a laptop.',
        options: ['have', 'has', 'having'],
        answer: 1,
        why: '"Each of…" đi với động từ số ít.',
      },
      {
        q: 'The number of cars ___ risen sharply.',
        options: ['have', 'has', 'are'],
        answer: 1,
        why: '"The number of" là số ít → has (Task 1 hay gặp).',
      },
    ],
  },
  {
    id: 'past',
    title: 'Quá khứ đơn khi kể chuyện',
    band: 4.5,
    codes: ['VN-02'],
    rules: [
      { name: 'Có quy tắc', rule: 'V + ed', eg: 'I visited Da Lat last year.' },
      { name: 'Bất quy tắc', rule: 'học thuộc cột 2', eg: 'go → went, buy → bought, take → took' },
      { name: 'Dấu hiệu', rule: 'last…, …ago, in 2019, when I was a child', eg: 'When I was a child, I lived in Hue.' },
    ],
    uses: [
      { where: 'S', text: 'I learned to swim when I was ten, and it took me a whole summer.' },
      { where: 'W1', text: 'In 2010, sales fell to 20 million units.' },
    ],
    quiz: [
      {
        q: 'Last weekend I ___ to the beach with my family.',
        options: ['go', 'went', 'have gone'],
        answer: 1,
        why: '"Last weekend" là thời điểm đã qua → quá khứ đơn went.',
      },
      {
        q: 'In 2015, the population ___ 5 million.',
        options: ['reaches', 'reached', 'has reached'],
        answer: 1,
        why: 'Năm cụ thể trong quá khứ → reached.',
      },
      {
        q: 'When I was young, I ___ cartoons every day.',
        options: ['watch', 'watched', 'am watching'],
        answer: 1,
        why: 'Thói quen trong quá khứ → watched (hoặc used to watch).',
      },
      {
        q: 'She ___ me a book for my birthday.',
        options: ['buyed', 'bought', 'buys'],
        answer: 1,
        why: 'buy là động từ bất quy tắc: buy → bought.',
      },
      {
        q: 'Two years ago, we ___ to a new flat.',
        options: ['moved', 'move', 'have moved'],
        answer: 0,
        why: '"…ago" luôn đi với quá khứ đơn.',
      },
    ],
  },
  {
    id: 'presperf',
    title: 'Hiện tại hoàn thành cho thay đổi tới nay',
    band: 5,
    codes: ['VN-07'],
    rules: [
      { name: 'Cấu trúc', rule: 'has/have + V3', eg: 'My city has changed a lot.' },
      {
        name: 'Khi nào',
        rule: 'việc bắt đầu trước, còn tới nay; không nói thời điểm cụ thể',
        eg: 'I have lived here for ten years.',
      },
      {
        name: 'Dấu hiệu',
        rule: 'recently, so far, since…, for…, in recent years',
        eg: 'Prices have risen in recent years.',
      },
    ],
    uses: [
      { where: 'S', text: 'My hometown has become much busier in recent years.' },
      { where: 'W2', text: 'Technology has transformed the way people work.' },
    ],
    quiz: [
      {
        q: 'My hometown ___ a lot in recent years.',
        options: ['changed', 'has changed', 'changes'],
        answer: 1,
        why: '"in recent years" là thay đổi kéo tới nay → has changed.',
      },
      {
        q: 'I ___ English since 2020.',
        options: ['study', 'studied', 'have studied'],
        answer: 2,
        why: '"since 2020" → hiện tại hoàn thành.',
      },
      {
        q: 'I ___ to Japan in 2019.',
        options: ['have been', 'went', 'have gone'],
        answer: 1,
        why: 'Có năm cụ thể → quá khứ đơn, không dùng hiện tại hoàn thành.',
      },
      {
        q: 'So far, the government ___ three new hospitals.',
        options: ['has built', 'built', 'builds'],
        answer: 0,
        why: '"So far" (tới giờ) → has built.',
      },
      {
        q: 'How long ___ you known your best friend?',
        options: ['do', 'did', 'have'],
        answer: 2,
        why: 'How long + have + V3 cho việc kéo dài tới nay.',
      },
    ],
  },
  {
    id: 'articles',
    title: 'Mạo từ a / an / the',
    band: 5,
    codes: ['VN-04'],
    rules: [
      { name: 'a / an', rule: 'danh từ số ít, nhắc lần đầu, chưa xác định', eg: 'I have a dog.' },
      { name: 'the', rule: 'đã biết là cái nào, duy nhất, so sánh nhất', eg: 'the internet, the biggest city' },
      { name: 'Không mạo từ', rule: 'số nhiều hoặc không đếm được nói chung', eg: 'Children need education.' },
    ],
    uses: [
      { where: 'W2', text: 'Education is the key to reducing poverty.' },
      { where: 'W1', text: 'The chart shows the number of visitors to a museum.' },
    ],
    quiz: [
      {
        q: 'I live in ___ small town near Hanoi.',
        options: ['a', 'the', '—'],
        answer: 0,
        why: 'Nhắc lần đầu, số ít → a.',
      },
      {
        q: '___ technology has changed our lives.',
        options: ['The', 'A', '—'],
        answer: 2,
        why: 'Nói chung về công nghệ (không đếm được) → không mạo từ.',
      },
      {
        q: 'Ho Chi Minh City is ___ largest city in Vietnam.',
        options: ['a', 'the', '—'],
        answer: 1,
        why: 'So sánh nhất luôn có the.',
      },
      {
        q: 'She is ___ honest person.',
        options: ['a', 'an', 'the'],
        answer: 1,
        why: '"honest" đọc bằng nguyên âm /ɒ/ → an.',
      },
      {
        q: 'I spend hours on ___ internet every day.',
        options: ['an', 'the', '—'],
        answer: 1,
        why: '"the internet" là cách nói cố định.',
      },
    ],
  },
  {
    id: 'cond2',
    title: 'Câu điều kiện loại 1 và 2',
    band: 5.5,
    codes: ['VN-08'],
    rules: [
      { name: 'Loại 1', rule: 'If + hiện tại, will + V (có thể xảy ra)', eg: 'If it rains, I will stay home.' },
      { name: 'Loại 2', rule: 'If + quá khứ, would + V (giả định)', eg: 'If I had more time, I would travel more.' },
      { name: 'To be', rule: 'loại 2 dùng "were" cho mọi ngôi', eg: 'If I were you, I would…' },
    ],
    uses: [
      { where: 'S', text: 'If I could live anywhere, I would choose Da Nang.' },
      { where: 'W2', text: 'If public transport were cheaper, fewer people would drive.' },
    ],
    quiz: [
      {
        q: 'If I ___ rich, I would buy a house by the sea.',
        options: ['am', 'were', 'will be'],
        answer: 1,
        why: 'Giả định không có thật → loại 2: If + were.',
      },
      {
        q: 'If it ___ tomorrow, we will cancel the trip.',
        options: ['rains', 'rained', 'will rain'],
        answer: 0,
        why: 'Loại 1: mệnh đề If dùng hiện tại, không dùng will.',
      },
      {
        q: 'If governments taxed sugar, people ___ healthier.',
        options: ['will be', 'would be', 'are'],
        answer: 1,
        why: 'Vế If ở quá khứ → vế sau would.',
      },
      {
        q: 'What ___ you do if you won the lottery?',
        options: ['will', 'would', 'do'],
        answer: 1,
        why: 'Câu hỏi giả định Part 1 hay gặp → would.',
      },
      {
        q: 'If I ___ more time, I would learn the piano.',
        options: ['have', 'had', 'would have'],
        answer: 1,
        why: 'Loại 2: If + quá khứ đơn.',
      },
    ],
  },
  {
    id: 'adj-ed-ing',
    title: 'Tính từ -ed và -ing',
    band: 5,
    codes: ['VN-09'],
    rules: [
      { name: '-ed', rule: 'cảm xúc của người', eg: 'I was bored in the lesson.' },
      { name: '-ing', rule: 'tính chất của vật/việc gây ra cảm xúc', eg: 'The lesson was boring.' },
    ],
    uses: [
      { where: 'S', text: 'I find history fascinating, but I get confused by dates.' },
      { where: 'W2', text: 'Many workers feel exhausted by long commutes.' },
    ],
    quiz: [
      { q: 'The film was really ___.', options: ['bored', 'boring'], answer: 1, why: 'Bộ phim gây chán → boring.' },
      {
        q: 'I am ___ in learning languages.',
        options: ['interested', 'interesting'],
        answer: 0,
        why: 'Cảm xúc của tôi → interested.',
      },
      {
        q: 'It was an ___ experience.',
        options: ['amazed', 'amazing'],
        answer: 1,
        why: 'Trải nghiệm gây ngạc nhiên → amazing.',
      },
      { q: 'After work I feel ___.', options: ['tired', 'tiring'], answer: 0, why: 'Cảm giác của người → tired.' },
      { q: 'The news was ___.', options: ['shocked', 'shocking'], answer: 1, why: 'Tin tức gây sốc → shocking.' },
    ],
  },
  {
    id: 'linkers',
    title: 'Nối câu: although, because, so',
    band: 5.5,
    codes: ['VN-10', 'VN-33'],
    rules: [
      {
        name: 'Không dịch "Tuy…nhưng"',
        rule: 'Although A, B — không thêm "but"',
        eg: 'Although it was late, we kept working.',
      },
      {
        name: 'Không dịch "Vì…nên"',
        rule: 'Because A, B — không thêm "so"',
        eg: 'Because it rained, the match was cancelled.',
      },
      {
        name: 'Nối đoạn',
        rule: 'However, / Therefore, / In addition, đứng đầu câu, có dấu phẩy',
        eg: 'However, there are drawbacks.',
      },
    ],
    uses: [
      { where: 'W2', text: 'Although online learning is convenient, it lacks face-to-face interaction.' },
      { where: 'S', text: "I like my job because it's challenging, so I rarely get bored." },
    ],
    quiz: [
      {
        q: 'Although the hotel was expensive, ___ we enjoyed it.',
        options: ['but', '—', 'so'],
        answer: 1,
        why: 'Có Although thì không thêm but.',
      },
      {
        q: 'Because the road was flooded, ___ we stayed home.',
        options: ['so', '—', 'and'],
        answer: 1,
        why: 'Có Because thì không thêm so.',
      },
      {
        q: 'Cars are convenient. ___, they cause pollution.',
        options: ['However', 'Because', 'Although'],
        answer: 0,
        why: 'Ý trái ngược ở câu mới → However,',
      },
      {
        q: '___ being tired, she finished the report.',
        options: ['Although', 'Despite', 'Because'],
        answer: 1,
        why: 'Despite + V-ing / danh từ; Although + mệnh đề.',
      },
      {
        q: 'Prices rose; ___, sales fell.',
        options: ['therefore', 'although', 'because'],
        answer: 0,
        why: 'Kết quả → therefore.',
      },
    ],
  },
  {
    id: 'relative',
    title: 'Mệnh đề quan hệ rút gọn',
    band: 6.5,
    codes: [],
    rules: [
      {
        name: 'Chủ động',
        rule: 'who/which + động từ → V-ing',
        eg: 'students who study abroad → students studying abroad',
      },
      { name: 'Bị động', rule: 'which is/are + V3 → V3', eg: 'a policy which was introduced → a policy introduced' },
      { name: 'Đứng đầu', rule: 'the first / last / only + to V', eg: 'the first country to ban plastic bags' },
    ],
    uses: [
      { where: 'W1', text: 'The number of tourists visiting Spain rose sharply.' },
      { where: 'W2', text: 'Laws designed to protect workers are often ignored.' },
      { where: 'S', text: "I'm the only one in my family to have studied abroad." },
    ],
    quiz: [
      {
        q: 'The graph shows the amount of waste ___ by three countries.',
        options: ['producing', 'produced', 'to produce'],
        answer: 1,
        why: 'Rác bị sản xuất (bị động) → giữ V3 produced.',
      },
      {
        q: 'People ___ in cities often suffer from stress.',
        options: ['living', 'lived', 'live'],
        answer: 0,
        why: 'Người sống ở thành phố (chủ động) → living.',
      },
      {
        q: 'She was the first woman ___ the prize.',
        options: ['winning', 'won', 'to win'],
        answer: 2,
        why: 'the first + to V.',
      },
      {
        q: 'Products ___ in Vietnam are exported worldwide.',
        options: ['made', 'making', 'make'],
        answer: 0,
        why: 'Sản phẩm được làm → made.',
      },
      {
        q: 'Students ___ part-time jobs may have less time to study.',
        options: ['had', 'having', 'to have'],
        answer: 1,
        why: 'Sinh viên có việc làm thêm (chủ động) → having.',
      },
    ],
  },
  {
    id: 'passive',
    title: 'Câu bị động trong bài viết',
    band: 6,
    codes: [],
    rules: [
      { name: 'Cấu trúc', rule: 'be + V3 (thì nằm ở "be")', eg: 'Rice is grown in the Mekong Delta.' },
      {
        name: 'Khi nào',
        rule: 'không cần nói ai làm, hoặc mô tả quy trình (Task 1)',
        eg: 'The leaves are then dried.',
      },
      { name: 'Với khuyết thiếu', rule: 'should / must / can + be + V3', eg: 'Plastic bags should be banned.' },
    ],
    uses: [
      { where: 'W1', text: 'First, the raw materials are collected and sorted.' },
      { where: 'W2', text: 'More money should be invested in public transport.' },
    ],
    quiz: [
      {
        q: 'The coffee beans ___ by hand.',
        options: ['pick', 'are picked', 'are picking'],
        answer: 1,
        why: 'Hạt cà phê được hái → be + V3.',
      },
      {
        q: 'Smoking should ___ in public places.',
        options: ['ban', 'be banned', 'banned'],
        answer: 1,
        why: 'should + be + V3.',
      },
      {
        q: 'The bridge ___ in 1998.',
        options: ['was built', 'built', 'has built'],
        answer: 0,
        why: 'Quá khứ bị động: was + V3.',
      },
      {
        q: 'Finally, the bottles ___ to shops.',
        options: ['deliver', 'are delivered', 'delivering'],
        answer: 1,
        why: 'Mô tả quy trình Task 1 → hiện tại bị động.',
      },
      {
        q: 'A new law ___ next year.',
        options: ['will introduce', 'will be introduced', 'introduced'],
        answer: 1,
        why: 'Tương lai bị động: will be + V3.',
      },
    ],
  },
  {
    id: 'compare',
    title: 'So sánh và mô tả số liệu (Task 1)',
    band: 6,
    codes: [],
    rules: [
      { name: 'Xu hướng', rule: 'rise / fall / remain stable + trạng từ', eg: 'Sales rose sharply.' },
      { name: 'Danh từ', rule: 'a + tính từ + rise/fall + in', eg: 'a slight fall in demand' },
      { name: 'So sánh', rule: 'twice as many as, considerably higher than', eg: 'Men spent twice as much as women.' },
    ],
    uses: [
      { where: 'W1', text: 'The figure for Japan was considerably higher than that for Korea.' },
      { where: 'W1', text: 'There was a gradual increase in the number of students.' },
    ],
    quiz: [
      {
        q: 'Car sales ___ sharply in 2020.',
        options: ['fell', 'fallen', 'fall down'],
        answer: 0,
        why: 'Động từ chỉ xu hướng ở quá khứ: fell (không thêm "down").',
      },
      {
        q: 'There was a slight ___ in prices.',
        options: ['decrease', 'decreased', 'decreasing'],
        answer: 0,
        why: 'Sau "a slight" cần danh từ: a slight decrease.',
      },
      {
        q: 'Spain had ___ visitors as Italy.',
        options: ['twice many', 'twice as many', 'two times more'],
        answer: 1,
        why: 'Cấu trúc chuẩn: twice as many … as.',
      },
      {
        q: 'The figure for women was higher than ___ for men.',
        options: ['this', 'that', 'it'],
        answer: 1,
        why: 'Thay cho "the figure" số ít → that.',
      },
      {
        q: 'The number of users remained ___ at 2 million.',
        options: ['stable', 'stably', 'stability'],
        answer: 0,
        why: 'remain + tính từ: remained stable.',
      },
    ],
  },
];

export function grammarById(id: string): GrammarLesson | undefined {
  return GRAMMAR.find((l) => l.id === id);
}

/**
 * Chọn bài ngữ pháp nên học: ưu tiên bài khớp lỗi ngữ pháp còn mở của người học (lỗi gặp nhiều nhất trước),
 * rồi tới bài chưa học hợp với band. Trả về kèm số lỗi khớp để hiện "từ N lỗi của bạn".
 */
export function recommendGrammar(
  errors: Pick<LearnerError, 'code' | 'status' | 'occurrences'>[],
  done: Record<string, { score: number; at: number }>,
  band: number,
): { lesson: GrammarLesson; fromErrors: number } {
  const hits = new Map<string, number>();
  for (const e of errors) {
    if (e.status === 'closed' || !e.code) continue;
    const l = GRAMMAR.find((g) => g.codes.includes(e.code!));
    if (l) hits.set(l.id, (hits.get(l.id) ?? 0) + Math.max(1, e.occurrences));
  }
  const ranked = [...hits.entries()].sort((a, b) => b[1] - a[1]);
  for (const [id, n] of ranked) {
    const d = done[id];
    // đã học và làm tốt (≥ 80%) thì nhường bài khác, trừ khi lỗi vẫn lặp nhiều
    if (!d || d.score < 0.8 || n >= 3) return { lesson: grammarById(id)!, fromErrors: n };
  }
  const fit = GRAMMAR.filter((g) => g.band <= band + 1).sort((a, b) => a.band - b.band);
  const next = fit.find((g) => !done[g.id]) ?? fit.find((g) => (done[g.id]?.score ?? 0) < 0.8) ?? fit[0] ?? GRAMMAR[0];
  return { lesson: next, fromErrors: 0 };
}
