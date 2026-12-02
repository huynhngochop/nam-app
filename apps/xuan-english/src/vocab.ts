/**
 * Từ vựng IELTS theo chủ đề + ôn ngắt quãng (spaced repetition).
 * Dữ liệu viết dạng văn bản gọn (docs/lean-app.md mục 8). Mỗi dòng:
 *   từ | phiên âm | loại từ | nghĩa | cụm hay đi với (ngăn bằng ;) | câu mẫu | lưu ý (có thể trống)
 * Nội dung do Xuan English tự soạn.
 */

export type Word = {
  id: string;
  deck: string;
  word: string;
  ipa: string;
  pos: string;
  vi: string;
  colls: string[];
  example: string;
  note: string;
};
export type Deck = { id: string; title: string; band: number; words: Word[] };

const RAW: Record<string, { title: string; band: number; raw: string }> = {
  env: {
    title: 'Environment',
    band: 5.5,
    raw: `
pollution|/pəˈluː.ʃən/|danh từ|sự ô nhiễm|air pollution;reduce pollution;cause pollution|Air pollution in big cities is getting worse.|
renewable energy|/rɪˈnjuː.ə.bəl ˈen.ə.dʒi/|danh từ|năng lượng tái tạo|invest in renewable energy;switch to renewable energy|Many countries are investing in renewable energy.|
carbon footprint|/ˈkɑː.bən ˈfʊt.prɪnt/|danh từ|lượng khí thải CO₂ một người/việc gây ra|reduce your carbon footprint|Cycling to work reduces your carbon footprint.|
mitigate|/ˈmɪt.ɪ.ɡeɪt/|động từ|làm giảm nhẹ (tác hại, rủi ro)|mitigate the impact of;mitigate risks|Governments should invest in public transport to mitigate the impact of traffic congestion.|Không dùng "mitigate against".
tackle|/ˈtæk.əl/|động từ|giải quyết (vấn đề khó)|tackle climate change;tackle the problem|Individuals alone cannot tackle climate change.|
deforestation|/diːˌfɒr.ɪˈsteɪ.ʃən/|danh từ|nạn phá rừng|large-scale deforestation;halt deforestation|Deforestation destroys the habitats of many species.|
sustainable|/səˈsteɪ.nə.bəl/|tính từ|bền vững|sustainable development;a sustainable lifestyle|We need a more sustainable way of producing food.|
endangered species|/ɪnˈdeɪn.dʒəd ˈspiː.ʃiːz/|danh từ|loài có nguy cơ tuyệt chủng|protect endangered species|Zoos can help protect endangered species.|
dispose of|/dɪˈspəʊz əv/|cụm động từ|vứt bỏ, xử lý (rác)|dispose of waste;dispose of rubbish properly|Many people do not dispose of plastic properly.|Luôn có "of".
`,
  },
  edu: {
    title: 'Education',
    band: 5.5,
    raw: `
tuition fees|/tjuˈɪʃ.ən fiːz/|danh từ|học phí|pay tuition fees;abolish tuition fees|Some people believe tuition fees should be abolished.|
rote learning|/rəʊt ˈlɜː.nɪŋ/|danh từ|học vẹt|rely on rote learning|Rote learning does not develop critical thinking.|
vocational training|/vəʊˈkeɪ.ʃən.əl ˈtreɪ.nɪŋ/|danh từ|đào tạo nghề|provide vocational training|Vocational training prepares students for specific jobs.|
critical thinking|/ˈkrɪt.ɪ.kəl ˈθɪŋ.kɪŋ/|danh từ|tư duy phản biện|develop critical thinking skills|Group projects help develop critical thinking skills.|
curriculum|/kəˈrɪk.jə.ləm/|danh từ|chương trình học|the school curriculum;on the curriculum|Coding should be on the school curriculum.|Số nhiều: curricula.
enrol|/ɪnˈrəʊl/|động từ|ghi danh, nhập học|enrol in a course;enrol at a university|More adults are enrolling in online courses.|
academic performance|/ˌæk.əˈdem.ɪk pəˈfɔː.məns/|danh từ|kết quả học tập|improve academic performance|Sleep has a strong effect on academic performance.|
drop out|/drɒp aʊt/|cụm động từ|bỏ học|drop out of school;drop out of university|Some students drop out because of financial problems.|
`,
  },
  tech: {
    title: 'Technology',
    band: 5.5,
    raw: `
screen time|/skriːn taɪm/|danh từ|thời gian dùng màn hình|limit screen time;reduce screen time|Parents should limit their children's screen time.|
data privacy|/ˈdeɪ.tə ˈprɪv.ə.si/|danh từ|quyền riêng tư dữ liệu|protect data privacy;concerns about data privacy|There are growing concerns about data privacy.|
automate|/ˈɔː.tə.meɪt/|động từ|tự động hoá|automate tasks;automate jobs|Many factory jobs have been automated.|
cutting-edge|/ˌkʌt.ɪŋ ˈedʒ/|tính từ|tiên tiến nhất|cutting-edge technology|The hospital uses cutting-edge technology.|
rely on|/rɪˈlaɪ ɒn/|cụm động từ|phụ thuộc vào|rely heavily on;rely on smartphones|Young people rely heavily on smartphones.|
access|/ˈæk.ses/|danh từ / động từ|tiếp cận, truy cập|have access to;gain access to|Not everyone has access to the internet.|Danh từ đi với "to"; động từ không có "to".
breakthrough|/ˈbreɪk.θruː/|danh từ|bước đột phá|a major breakthrough;a breakthrough in|There has been a major breakthrough in cancer research.|
`,
  },
  work: {
    title: 'Work & Careers',
    band: 5.5,
    raw: `
job satisfaction|/dʒɒb ˌsæt.ɪsˈfæk.ʃən/|danh từ|sự hài lòng với công việc|high job satisfaction|Job satisfaction matters more than salary for many people.|
work-life balance|/ˌwɜːk ˈlaɪf ˈbæl.əns/|danh từ|cân bằng công việc và cuộc sống|maintain a healthy work-life balance|Flexible hours help employees maintain a healthy work-life balance.|
juggle|/ˈdʒʌɡ.əl/|động từ|xoay xở nhiều việc cùng lúc|juggle work and study;juggle deadlines|I have to juggle several deadlines at once.|
prioritise|/praɪˈɒr.ɪ.taɪz/|động từ|ưu tiên|prioritise tasks;prioritise ruthlessly|I try to prioritise the most urgent tasks.|
career prospects|/kəˈrɪə ˈprɒs.pekts/|danh từ|triển vọng nghề nghiệp|good career prospects;improve career prospects|Learning English improves your career prospects.|
remote work|/rɪˈməʊt wɜːk/|danh từ|làm việc từ xa|the rise of remote work|The rise of remote work has changed city life.|
take the pressure off|/teɪk ðə ˈpreʃ.ər ɒf/|thành ngữ|giảm áp lực|take the pressure off someone|Planning early takes the pressure off a bit.|Dùng tự nhiên khi nói.
`,
  },
  chart: {
    title: 'Mô tả biểu đồ (Task 1)',
    band: 6,
    raw: `
plummet|/ˈplʌm.ɪt/|động từ|giảm mạnh, lao dốc|plummet to;plummet by|Sales plummeted to 2 million in 2020.|
level off|/ˈlev.əl ɒf/|cụm động từ|chững lại, đi ngang|level off at|The number of users levelled off at 5 million.|
fluctuate|/ˈflʌk.tʃu.eɪt/|động từ|dao động|fluctuate between;fluctuate around|Prices fluctuated between $10 and $15.|
account for|/əˈkaʊnt fɔː/|cụm động từ|chiếm (tỉ lệ)|account for 30%;account for the largest share|Coal accounted for 40% of energy use.|
a marginal rise|/ə ˈmɑː.dʒɪ.nəl raɪz/|cụm danh từ|tăng rất nhẹ|a marginal rise in|There was a marginal rise in unemployment.|
peak|/piːk/|động từ / danh từ|đạt đỉnh|peak at;reach a peak of|Visitor numbers peaked at 3 million in July.|
the figure for|/ðə ˈfɪɡ.ər fɔː/|cụm danh từ|số liệu của|the figure for Japan|The figure for Japan was considerably higher.|Thay cho việc lặp lại tên chủ thể.
`,
  },
  daily: {
    title: 'Đời sống (Part 1)',
    band: 4.5,
    raw: `
hometown|/ˈhəʊm.taʊn/|danh từ|quê nhà|my hometown;go back to my hometown|My hometown is a small city in the north.|
peaceful|/ˈpiːs.fəl/|tính từ|yên bình|a peaceful place;peaceful atmosphere|I love the peaceful atmosphere of the countryside.|
hang out|/hæŋ aʊt/|cụm động từ|đi chơi, tụ tập|hang out with friends|At weekends I usually hang out with my friends.|
be into|/biː ˈɪn.tuː/|cụm động từ|rất thích|be really into music|I'm really into cooking these days.|Tự nhiên hơn "I like".
unwind|/ʌnˈwaɪnd/|động từ|thư giãn|unwind after work|Listening to music helps me unwind after work.|
on a regular basis|/ɒn ə ˈreɡ.jə.lər ˈbeɪ.sɪs/|cụm trạng từ|thường xuyên|exercise on a regular basis|I try to go swimming on a regular basis.|
`,
  },
};

function parseDeck(id: string, title: string, band: number, raw: string): Deck {
  const words = raw
    .trim()
    .split('\n')
    .map((line, i): Word => {
      const [word, ipa, pos, vi, colls, example, note] = line.split('|');
      return {
        id: `${id}-${i}`,
        deck: id,
        word,
        ipa,
        pos,
        vi,
        colls: colls ? colls.split(';') : [],
        example,
        note: note ?? '',
      };
    });
  return { id, title, band, words };
}

let decks: Deck[] | null = null;
let byId: Map<string, Word> | null = null;
export function allDecks(): Deck[] {
  decks ??= Object.entries(RAW).map(([id, d]) => parseDeck(id, d.title, d.band, d.raw));
  return decks;
}
export function wordById(id: string): Word | undefined {
  byId ??= new Map(allDecks().flatMap((d) => d.words.map((w) => [w.id, w] as const)));
  return byId.get(id);
}

/* ───────────── Ôn ngắt quãng ───────────── */

/** Khoảng ôn theo mốc (ngày). Mốc 0 = vừa học/quên, ôn lại ngay trong buổi. */
export const INTERVALS = [0, 1, 3, 7, 14, 30];
export type CardState = { box: number; due: number; seen: number; lapses: number };
export type Grade = 'again' | 'hard' | 'good';
const DAY = 86_400_000;
/** Từ "nhớ chắc" khi đã lên mốc 14 ngày trở lên. */
export const MASTERED_BOX = 4;

export function review(prev: CardState | undefined, grade: Grade, now = Date.now()): CardState {
  const box0 = prev?.box ?? 0;
  const box =
    grade === 'again'
      ? 0
      : grade === 'hard'
        ? Math.max(1, Math.min(box0, 2))
        : Math.min(INTERVALS.length - 1, box0 + 1);
  const days = INTERVALS[box];
  // quên: ôn lại sau 10 phút trong cùng buổi
  const due = grade === 'again' ? now + 10 * 60_000 : now + days * DAY;
  return { box, due, seen: (prev?.seen ?? 0) + 1, lapses: (prev?.lapses ?? 0) + (grade === 'again' ? 1 : 0) };
}
/** Ngày ôn kế tiếp khi chọn từng mức — hiện dưới nút. */
export function nextLabel(prev: CardState | undefined, grade: Grade): string {
  if (grade === 'again') return 'ôn lại 10 phút';
  const s = review(prev, grade, 0);
  const d = Math.round(s.due / DAY);
  return `${d} ngày`;
}

export type VocabStats = { learned: number; mastered: number; due: number };
export function vocabStats(cards: Record<string, CardState>, now = Date.now()): VocabStats {
  let learned = 0;
  let mastered = 0;
  let due = 0;
  for (const s of Object.values(cards)) {
    learned += 1;
    if (s.box >= MASTERED_BOX) mastered += 1;
    if (s.due <= now) due += 1;
  }
  return { learned, mastered, due };
}

/** Hàng ôn hôm nay: thẻ đến hạn (quá hạn lâu nhất trước) + tối đa `newCount` từ mới hợp band. */
export function buildQueue(
  cards: Record<string, CardState>,
  opts: { band: number; newCount: number; deck?: string; now?: number },
): string[] {
  const now = opts.now ?? Date.now();
  const due = Object.entries(cards)
    .filter(([id, s]) => s.due <= now && (!opts.deck || wordById(id)?.deck === opts.deck))
    .sort((a, b) => a[1].due - b[1].due)
    .map(([id]) => id);
  const fresh: string[] = [];
  const list = allDecks()
    .filter((d) => (opts.deck ? d.id === opts.deck : d.band <= opts.band + 1))
    .sort((a, b) => a.band - b.band);
  // lấy xen kẽ các bộ để không học dồn một chủ đề
  const iters = list.map((d) => d.words.filter((w) => !cards[w.id]));
  for (let i = 0; fresh.length < opts.newCount && iters.some((x) => i < x.length); i++)
    for (const ws of iters) if (ws[i] && fresh.length < opts.newCount) fresh.push(ws[i].id);
  return [...due, ...fresh];
}

export function deckProgress(deck: Deck, cards: Record<string, CardState>): number {
  return deck.words.filter((w) => cards[w.id]).length;
}
