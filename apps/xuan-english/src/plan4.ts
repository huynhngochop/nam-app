/**
 * Giáo án học đủ 4 kỹ năng IELTS (Nghe · Đọc · Viết · Nói) + nền tảng (Từ vựng · Ngữ pháp).
 * Thuần TypeScript, chạy được khi không có mạng và test được.
 *
 * - Quỹ giờ chia theo khoảng cách tới mục tiêu của từng kỹ năng: thiếu nhiều nhận nhiều giờ hơn, không kỹ năng nào
 *   dưới 15%.
 * - Nền tảng mỗi ngày 8–15 phút (ôn thẻ từ + một bài ngữ pháp chọn theo lỗi thật).
 * - Viết chỉ bắt buộc từ trình độ 5.0; dưới 5.0 hiện như việc tùy chọn, không tính vào tiến độ ngày.
 * - Ngày thứ 7 mỗi tuần: thi thử một phần, xoay vòng các kỹ năng.
 */
import { overallIelts, SKILL_VI, type Skill } from './assessment';
import { ieltsRound } from './plan';
import { writingRequired } from './writing';

export type SkillBands = Record<Skill, number>;
export type Kind4 = 'vocab' | 'grammar' | 'repair' | 'listen' | 'read' | 'write' | 'speak' | 'mock';
export type Item4 = {
  id: string;
  kind: Kind4;
  title: string;
  sub: string;
  minutes: number;
  skill?: Skill;
  /** Việc tùy chọn (Viết khi dưới 5.0): không tính vào "x/y xong" và chuỗi ngày. */
  optional?: boolean;
  part?: 1 | 2 | 3;
  ref?: string;
};

export const MIN_SHARE = 0.15;
const ORDER: Skill[] = ['W', 'S', 'R', 'L'];

/** Band từng kỹ năng: lấy từ bài kiểm tra/thi thật; kỹ năng chưa có thì lấy trình độ chung. */
export function fillBands(known: Partial<Record<Skill, number>>, fallback: number): SkillBands {
  return { L: known.L ?? fallback, R: known.R ?? fallback, W: known.W ?? fallback, S: known.S ?? fallback };
}
/** Trình độ tổng: band tổng IELTS nếu đủ 4 kỹ năng, không thì trung bình phần đã có, cuối cùng là band nói. */
export function levelOf(known: Partial<Record<Skill, number>>, speakingOverall: number): number {
  const full = overallIelts(known);
  if (full !== null) return full;
  const v = Object.values(known).filter((x): x is number => typeof x === 'number');
  return v.length ? ieltsRound(v.reduce((a, b) => a + b, 0) / v.length) : speakingOverall;
}

export function skillsInPlan(level: number): Skill[] {
  return writingRequired(level) ? ['L', 'R', 'W', 'S'] : ['L', 'R', 'S'];
}

/** Tỉ lệ thời gian cho từng kỹ năng có trong giáo án (tổng = 1). */
export function allocate4(bands: SkillBands, target: number, skills: Skill[]): Partial<Record<Skill, number>> {
  const raw = skills.map((k) => 1 + 2 * Math.max(0, target - bands[k]));
  const sum = raw.reduce((a, b) => a + b, 0);
  let shares = raw.map((r) => r / sum);
  // nâng phần dưới mức tối thiểu, lấy bớt của phần còn lại theo tỉ lệ
  for (let pass = 0; pass < 3; pass++) {
    const low = shares.map((s) => s < MIN_SHARE);
    const deficit = shares.reduce((a, s, i) => a + (low[i] ? MIN_SHARE - s : 0), 0);
    if (deficit <= 1e-9) break;
    const pool = shares.reduce((a, s, i) => a + (low[i] ? 0 : s), 0);
    shares = shares.map((s, i) => (low[i] ? MIN_SHARE : s - (deficit * s) / pool));
  }
  const out: Partial<Record<Skill, number>> = {};
  skills.forEach((k, i) => (out[k] = Math.round(shares[i] * 100) / 100));
  return out;
}

/** Lịch 12 lượt (6 ngày × 2 kỹ năng) chia theo tỉ lệ, xen kẽ để không dồn một kỹ năng vào cùng một ngày. */
export function weekSlots(alloc: Partial<Record<Skill, number>>): Skill[] {
  const skills = ORDER.filter((k) => alloc[k] !== undefined);
  const count: Partial<Record<Skill, number>> = {};
  const out: Skill[] = [];
  for (let i = 0; i < 12; i++) {
    let best = skills[0];
    let score = -Infinity;
    for (const k of skills) {
      const want = (alloc[k] ?? 0) * (i + 1) - (count[k] ?? 0);
      // tránh 2 lượt liền nhau cùng một kỹ năng trong cùng ngày
      const sameDay = i % 2 === 1 && out[i - 1] === k ? -1 : 0;
      if (want + sameDay > score) [best, score] = [k, want + sameDay];
    }
    out.push(best);
    count[best] = (count[best] ?? 0) + 1;
  }
  return out;
}

export type DayInput = {
  dayIndex: number; // số ngày từ lúc lập lộ trình
  minutes: number;
  target: number;
  known: Partial<Record<Skill, number>>;
  speakingOverall: number;
  speakPart: 1 | 2 | 3;
  vocabDue: number;
  grammar: { id: string; title: string; fromErrors: number };
  newErrors: number;
  dueRecalls: number;
  readingType?: string;
  listeningType?: string;
};

const SKILL_ITEM: Record<Skill, { kind: Kind4; title: (i: DayInput) => string }> = {
  L: { kind: 'listen', title: (i) => `Nghe · ${i.listeningType ?? 'luyện theo dạng câu'}` },
  R: { kind: 'read', title: (i) => `Đọc · ${i.readingType ?? 'luyện theo dạng câu'}` },
  W: { kind: 'write', title: () => 'Viết · một đề Task 1 hoặc Task 2' },
  S: { kind: 'speak', title: (i) => `Nói 1:1 · Part ${i.speakPart}` },
};

export function dailyLesson4(i: DayInput): Item4[] {
  const level = levelOf(i.known, i.speakingOverall);
  const bands = fillBands(i.known, level);
  const skills = skillsInPlan(level);
  const alloc = allocate4(bands, i.target, skills);
  const total = Math.max(15, i.minutes);
  const items: Item4[] = [];

  // Nền tảng
  const base = Math.min(15, Math.max(8, Math.round(total * 0.25)));
  const vocabMin = Math.max(5, Math.round(base / 2));
  const gramMin = base - vocabMin;
  items.push({
    id: 'vocab',
    kind: 'vocab',
    title: i.vocabDue > 0 ? `Ôn ${i.vocabDue} thẻ từ đến hạn` : 'Học từ mới',
    sub: `Từ vựng · ${vocabMin} phút`,
    minutes: vocabMin,
  });
  items.push({
    id: 'grammar',
    kind: 'grammar',
    title: i.grammar.title,
    sub: `Ngữ pháp · ${gramMin} phút${i.grammar.fromErrors ? ` · từ ${i.grammar.fromErrors} lỗi của bạn` : ''}`,
    minutes: gramMin,
    ref: i.grammar.id,
  });
  let left = total - base;
  if (i.newErrors > 0 && left >= 15) {
    items.push({
      id: 'repair',
      kind: 'repair',
      title: `Sửa ngay ${Math.min(3, i.newErrors)} lỗi mới`,
      sub: '5 phút · nói lại câu đúng',
      minutes: 5,
    });
    left -= 5;
  }

  const day = ((i.dayIndex % 7) + 7) % 7;
  const week = Math.floor(i.dayIndex / 7);
  if (day === 6) {
    const s = skills[week % skills.length];
    items.push({
      id: 'mock',
      kind: 'mock',
      skill: s,
      title: `Thi thử tuần ${week + 1} · ${SKILL_VI[s]}`,
      sub: `${left} phút · có giờ, không gợi ý`,
      minutes: left,
      part: s === 'S' ? i.speakPart : undefined,
    });
  } else {
    const slots = weekSlots(alloc);
    const pair = Array.from(new Set([slots[day * 2], slots[day * 2 + 1]])).filter(Boolean) as Skill[];
    const picked = left < 18 ? pair.slice(0, 1) : pair;
    const sum = picked.reduce((a, k) => a + (alloc[k] ?? 0), 0) || 1;
    let rest = left;
    picked.forEach((k, n) => {
      const m = n === picked.length - 1 ? rest : Math.round((left * (alloc[k] ?? 0)) / sum);
      rest -= m;
      const extra = k === 'S' && i.dueRecalls > 0 ? ` · gài lại ${i.dueRecalls} lỗi đến hạn` : '';
      items.push({
        id: `skill-${k}`,
        kind: SKILL_ITEM[k].kind,
        skill: k,
        title: SKILL_ITEM[k].title(i),
        sub: `${SKILL_VI[k]} · ${m} phút${extra}`,
        minutes: m,
        part: k === 'S' ? i.speakPart : undefined,
      });
    });
  }

  if (!skills.includes('W'))
    items.push({
      id: 'write-opt',
      kind: 'write',
      skill: 'W',
      optional: true,
      title: 'Thêm nếu muốn: viết vài câu ngắn',
      sub: 'Viết · tùy chọn · bắt buộc từ band 5.0',
      minutes: 0,
    });
  return items;
}

/** Số việc bắt buộc đã xong / tổng việc bắt buộc. */
export function progress4(items: Item4[], doneIds: string[]): { done: number; total: number } {
  const req = items.filter((x) => !x.optional);
  return { done: req.filter((x) => doneIds.includes(x.id)).length, total: req.length };
}
