/**
 * Luật bản Miễn phí / Pro và lứa tuổi. Thuần TypeScript để test được (tests/kids.test.ts).
 *
 * Miễn phí: toàn bộ từ vựng, mỗi giá trị (chủ đề truyện) mở 3 truyện, 3 lượt Mic Dũng Cảm tính tổng cộng
 * (không hồi lại mỗi ngày), có banner quảng cáo.
 * Pro (mua một lần): không quảng cáo, mở hết truyện, nói không giới hạn.
 */
import type { AgeBand, Story, ValueId, VocabTopic } from '../content/types';

export const FREE_STORIES_PER_VALUE = 3;
export const FREE_MIC_TURNS = 3;

/** Giá người dùng chọn (08/12/2026): Pro mua một lần 299.000 ₫ mỗi app. Giá thật lấy từ Google Play theo productId. */
export const PRICE_PRO_FALLBACK = '299.000 ₫';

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
export function storyIndex(stories: Story[], story: Story): number {
  return stories.filter((s) => s.value === story.value).indexOf(story);
}

export function storyUnlocked(stories: Story[], story: Story, isPro: boolean): boolean {
  return isPro || storyIndex(stories, story) < FREE_STORIES_PER_VALUE;
}

export function micLeft(used: number, isPro: boolean): number {
  return isPro ? Infinity : Math.max(0, FREE_MIC_TURNS - used);
}

export type ShelfItem = { story: Story; locked: boolean };
/** Kệ truyện theo giá trị, lọc theo lứa tuổi bé. */
export function shelf(stories: Story[], value: ValueId, kid: AgeBand, isPro: boolean): ShelfItem[] {
  return stories
    .filter((s) => s.value === value)
    .map((story) => ({ story, locked: !storyUnlocked(stories, story, isPro) }))
    .filter((x) => fitsBand(x.story.minBand, kid) || x.locked);
}

export function topicsFor(topics: VocabTopic[], kid: AgeBand): VocabTopic[] {
  // Từ vựng mở hết ở mọi bản; bé nhỏ thấy chủ đề hợp tuổi trước, chủ đề khó hơn xếp sau.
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
