/**
 * Luật bản Miễn phí / Pro và lứa tuổi. Thuần TypeScript để test được (tests/kids.test.ts).
 *
 * Không có quảng cáo ở cả hai bản (quyết định 08/12/2026).
 * Miễn phí: 500 từ (trọn chủ đề, chia đều các lứa tuổi), 50 câu "Bố mẹ cùng học", mỗi giá trị (chủ đề truyện)
 * mở 3 truyện, 3 lượt Mic Dũng Cảm và 3 lượt chơi trò chơi, đều tính tổng cộng (không hồi lại mỗi ngày).
 * Pro (gói năm, tự gia hạn): mở hết từ, câu, truyện, nói không giới hạn.
 */
import type { AgeBand, PhraseSection, Story, ValueId, VocabTopic } from '../content/types';

export const FREE_STORIES_PER_VALUE = 3;
export const FREE_MIC_TURNS = 3;
export const FREE_GAME_PLAYS = 3;
export const FREE_WORDS = 500;
export const FREE_PHRASES = 50;

/** Giá người dùng chọn (08/12/2026): gói Pro 299.000 ₫ / năm mỗi app. Giá thật lấy từ Google Play theo productId. */
export const PRICE_PRO_FALLBACK = '299.000 ₫ / năm';

/**
 * Máy không vào được Google Play bao lâu thì vẫn giữ Pro (ngày). Gói năm tự gia hạn; quá hạn này mà chưa kiểm tra
 * lại được thì tạm về bản miễn phí, lần sau có mạng sẽ tự mở lại.
 */
export const PRO_OFFLINE_GRACE_DAYS = 45;

export const AGE_BANDS: { id: AgeBand; range: string; name: string; note: string }[] = [
  {
    id: 'a',
    range: '2–3 tuổi',
    name: 'Mầm',
    note: 'Chỉ tranh và âm thanh: chạm là nghe, truyện ngắn, chưa cần biết chữ.',
  },
  { id: 'b', range: '4–6 tuổi', name: 'Chồi', note: 'Từ và câu ngắn, đọc theo, trò chơi nghe và chọn.' },
  { id: 'c', range: '7–9 tuổi', name: 'Lá', note: 'Đọc câu dài, tập viết, truyện nhiều lựa chọn.' },
  { id: 'd', range: '10–12 tuổi', name: 'Cây', note: 'Truyện tình huống khó hơn, nói 30–60 giây nêu ý kiến.' },
];

const ORDER: Record<AgeBand, number> = { a: 0, b: 1, c: 2, d: 3 };

/** Nội dung phù hợp bé: lứa của nội dung không lớn hơn lứa của bé. */
export function fitsBand(minBand: AgeBand, kid: AgeBand): boolean {
  return ORDER[minBand] <= ORDER[kid];
}

/** Bé 2–3 tuổi chưa đọc chữ: ẩn chữ, chỉ nghe. */
export function showsText(kid: AgeBand): boolean {
  return kid !== 'a';
}

/** Số lựa chọn trong trò chơi nghe-chọn theo lứa tuổi. */
export function gameOptions(kid: AgeBand): number {
  return kid === 'a' ? 2 : kid === 'b' ? 3 : 4;
}

/** Thời gian nói gợi ý cho Mic Dũng Cảm (giây). */
export function micSeconds(kid: AgeBand): number {
  return kid === 'a' ? 10 : kid === 'b' ? 20 : kid === 'c' ? 40 : 60;
}

export const VALUES: { id: ValueId; vi: string }[] = [
  { id: 'share', vi: 'Chia sẻ' },
  { id: 'self', vi: 'Tự lập' },
  { id: 'listen', vi: 'Lắng nghe' },
  { id: 'good', vi: 'Tốt – xấu' },
  { id: 'speak', vi: 'Nói suy nghĩ' },
  { id: 'brave', vi: 'Tự tin' },
];

export function valueName(v: ValueId): string {
  return VALUES.find((x) => x.id === v)?.vi ?? v;
}

/** Thứ tự truyện trong một giá trị (theo nội dung). 3 truyện đầu miễn phí. */
const storyIndexCache = new WeakMap<Story[], Map<Story, number>>();

/** Vị trí của truyện trong giá trị của nó (0, 1, 2…). Tính một lần cho cả kho rồi tra O(1): kho có hơn 1.000 truyện. */
export function storyIndex(stories: Story[], story: Story): number {
  let map = storyIndexCache.get(stories);
  if (!map) {
    map = new Map();
    const seen = new Map<string, number>();
    for (const s of stories) {
      const i = seen.get(s.value) ?? 0;
      map.set(s, i);
      seen.set(s.value, i + 1);
    }
    storyIndexCache.set(stories, map);
  }
  return map.get(story) ?? -1;
}

export function storyUnlocked(stories: Story[], story: Story, isPro: boolean): boolean {
  if (isPro) return true;
  const i = storyIndex(stories, story);
  return i >= 0 && i < FREE_STORIES_PER_VALUE;
}

export function micLeft(used: number, isPro: boolean): number {
  return isPro ? Infinity : Math.max(0, FREE_MIC_TURNS - used);
}

/** Lượt chơi trò chơi còn lại (một lượt = vào một trò chơi, chơi hết các vòng). */
export function gamesLeft(played: number, isPro: boolean): number {
  return isPro ? Infinity : Math.max(0, FREE_GAME_PLAYS - played);
}

export type ShelfItem = { story: Story; locked: boolean };
/** Kệ truyện theo giá trị, lọc theo lứa tuổi bé. */
export function shelf(stories: Story[], value: ValueId, kid: AgeBand, isPro: boolean): ShelfItem[] {
  return stories
    .filter((s) => s.value === value)
    .map((story) => ({ story, locked: !storyUnlocked(stories, story, isPro) }))
    .filter((x) => fitsBand(x.story.minBand, kid) || x.locked);
}

const freeTopicCache = new WeakMap<VocabTopic[], Set<string>>();

/**
 * Chủ đề mở ở bản miễn phí: lấy trọn chủ đề, lần lượt xoay vòng các lứa tuổi (Mầm, Chồi, Lá, Cây) theo thứ tự
 * nội dung, cho tới khi đủ tối đa FREE_WORDS từ. Bé lứa nào cũng có chủ đề miễn phí, và không có chủ đề mở dở.
 */
export function freeTopicIds(topics: VocabTopic[]): Set<string> {
  const cached = freeTopicCache.get(topics);
  if (cached) return cached;
  const queues = (Object.keys(ORDER) as AgeBand[]).map((b) => topics.filter((t) => t.minBand === b));
  const free = new Set<string>();
  let total = 0;
  for (let round = 0; queues.some((q) => round < q.length); round++)
    for (const q of queues) {
      const t = q[round];
      if (t && total + t.words.length <= FREE_WORDS) {
        free.add(t.id);
        total += t.words.length;
      }
    }
  freeTopicCache.set(topics, free);
  return free;
}

const freePhraseCache = new WeakMap<PhraseSection[], Set<string>>();

/** Câu miễn phí: xoay vòng các tình huống (câu 1 của mọi tình huống, rồi câu 2…) cho tới đủ FREE_PHRASES câu. */
export function freePhraseIds(sections: PhraseSection[]): Set<string> {
  const cached = freePhraseCache.get(sections);
  if (cached) return cached;
  const free = new Set<string>();
  const longest = Math.max(0, ...sections.map((s) => s.phrases.length));
  for (let i = 0; i < longest && free.size < FREE_PHRASES; i++)
    for (const s of sections) {
      if (free.size >= FREE_PHRASES) break;
      const p = s.phrases[i];
      if (p) free.add(p.id);
    }
  freePhraseCache.set(sections, free);
  return free;
}

export function topicUnlocked(topics: VocabTopic[], topicId: string, isPro: boolean): boolean {
  return isPro || freeTopicIds(topics).has(topicId);
}

export function phraseUnlocked(sections: PhraseSection[], phraseId: string, isPro: boolean): boolean {
  return isPro || freePhraseIds(sections).has(phraseId);
}

/**
 * Trạng thái Pro sau một lần hỏi Google Play.
 * - 'active': còn gói → Pro, ghi lại lúc kiểm tra.
 * - 'none': Play trả lời chắc chắn là không có gói (hết hạn, đã huỷ, hoàn tiền) → về miễn phí.
 * - 'unknown': không hỏi được (mất mạng, bản thử) → giữ nguyên, trừ khi đã quá PRO_OFFLINE_GRACE_DAYS.
 */
export function nextProState(
  prev: { isPro: boolean; proCheckedAt: number },
  result: 'active' | 'none' | 'unknown',
  now: number,
): { isPro: boolean; proCheckedAt: number } {
  if (result === 'active') return { isPro: true, proCheckedAt: now };
  if (result === 'none') return { isPro: false, proCheckedAt: prev.proCheckedAt };
  const stale = prev.isPro && prev.proCheckedAt > 0 && now - prev.proCheckedAt > PRO_OFFLINE_GRACE_DAYS * 86_400_000;
  return stale ? { isPro: false, proCheckedAt: prev.proCheckedAt } : prev;
}

export function topicsFor(topics: VocabTopic[], kid: AgeBand): VocabTopic[] {
  // Bé nhỏ thấy chủ đề hợp tuổi trước, chủ đề khó hơn xếp sau.
  return [...topics].sort((x, y) => Number(!fitsBand(x.minBand, kid)) - Number(!fitsBand(y.minBand, kid)));
}

/** Trộn ổn định theo hạt giống (trò chơi không cần ngẫu nhiên thật, và test được). */
export function shuffle<T>(arr: T[], seed: number): T[] {
  const a = [...arr];
  let s = seed || 1;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Giờ chơi hôm nay đã vượt giới hạn bố mẹ đặt chưa (0 = không giới hạn). */
export function overLimit(usedMs: number, limitMin: number): boolean {
  return limitMin > 0 && usedMs >= limitMin * 60_000;
}
