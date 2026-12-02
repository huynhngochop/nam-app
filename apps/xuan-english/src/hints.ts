/**
 * Gợi ý khi bí ý trong buổi nói 1:1 (chốt 02/12/2026).
 * - Giám khảo hỏi xong mà 15 giây người học chưa bấm nói → hiện thẻ gợi ý. Chế độ Thi thật không tự hiện.
 * - Thẻ 3 tầng: ý để nói (tiếng Việt) → câu mở đầu → câu trả lời mẫu kiểu người bản xứ ở band mục tiêu.
 * - Cùng dạng câu hỏi mà dùng gợi ý nhiều lần thì gợi ý hiện chậm dần (20, 30 giây) để người học tự lập ý.
 * Câu mẫu thật lấy từ AI (máy chủ); ở đây là khung dự phòng khi ngoại tuyến hoặc đang chờ AI.
 */

export type HintCard = {
  ideas: string[];
  opener: string;
  sample: string;
  /** Cụm từ hay trong câu mẫu, lưu vào Từ vựng bằng một chạm. */
  phrases: { en: string; vi: string }[];
  /** true khi là câu mẫu thật do AI viết cho đúng câu hỏi. */
  ai: boolean;
};

export type QKind = 'like' | 'habit' | 'describe' | 'why' | 'change' | 'opinion' | 'compare' | 'other';

export function questionKind(q: string): QKind {
  const s = q.toLowerCase();
  if (/\b(compare|difference|better|prefer .* or)\b/.test(s)) return 'compare';
  if (/\b(do you think|should|is it|are there|what are the (advantages|risks|problems)|agree)\b/.test(s))
    return 'opinion';
  if (/\b(changed|change|future|will|would you like to|in the future)\b/.test(s)) return 'change';
  if (/^why\b|\bwhy (do|did|is|are)\b/.test(s)) return 'why';
  if (/\b(how often|usually|typical|routine|every day|at weekends)\b/.test(s)) return 'habit';
  if (/\b(do you like|do you enjoy|what kind of|favourite|prefer)\b/.test(s)) return 'like';
  if (/^(what|where|who|describe|tell me)\b/.test(s)) return 'describe';
  return 'other';
}

const FRAME: Record<QKind, { ideas: string[]; opener: string; sample: string; phrases: HintCard['phrases'] }> = {
  like: {
    ideas: ['Trả lời có hay không, kèm mức độ (rất thích, khá thích)', 'Một lý do chính', 'Một ví dụ gần đây của bạn'],
    opener: "Yes, I'm really into …, mainly because …",
    sample:
      "Yes, I'm really into it, mainly because it helps me switch off after a long day. Just last weekend, for example, I spent a whole afternoon on it, and I came away feeling completely recharged.",
    phrases: [
      { en: 'be really into', vi: 'rất thích' },
      { en: 'switch off', vi: 'thả lỏng đầu óc' },
      { en: 'feel recharged', vi: 'thấy nạp lại năng lượng' },
    ],
  },
  habit: {
    ideas: ['Bao lâu một lần / thường làm gì', 'Làm cùng ai, ở đâu', 'Vì sao giữ thói quen đó'],
    opener: 'Well, I usually …, especially when …',
    sample:
      "Well, I usually do it a couple of times a week, especially when I've had a stressful day at work. I tend to go with a close friend, which keeps me motivated, and it's become part of my routine.",
    phrases: [
      { en: 'a couple of times a week', vi: 'vài lần một tuần' },
      { en: 'keep me motivated', vi: 'giữ động lực' },
      { en: 'part of my routine', vi: 'thành thói quen' },
    ],
  },
  describe: {
    ideas: ['Nói thẳng nó là gì / ở đâu', 'Một hai đặc điểm nổi bật', 'Cảm nhận hoặc ý nghĩa với bạn'],
    opener: "Sure. It's a … that …",
    sample:
      "Sure. It's a fairly small place, but it has a really relaxed atmosphere. What stands out most is how friendly people are, and that's probably why it means so much to me.",
    phrases: [
      { en: 'what stands out most is', vi: 'điều nổi bật nhất là' },
      { en: 'a relaxed atmosphere', vi: 'không khí thoải mái' },
      { en: 'mean a lot to me', vi: 'có ý nghĩa với tôi' },
    ],
  },
  why: {
    ideas: ['Lý do chính', 'Lý do phụ hoặc bối cảnh', 'Ví dụ chứng minh'],
    opener: "I'd say the main reason is that …",
    sample:
      "I'd say the main reason is that it fits my lifestyle. On top of that, it's something I picked up from my parents, so it feels quite natural to me.",
    phrases: [
      { en: 'the main reason is that', vi: 'lý do chính là' },
      { en: 'on top of that', vi: 'thêm vào đó' },
      { en: 'pick something up from', vi: 'học được (tự nhiên) từ' },
    ],
  },
  change: {
    ideas: ['Trước đây thế nào', 'Bây giờ khác ra sao', 'Bạn nghĩ sắp tới sẽ thế nào'],
    opener: "It's changed quite a lot. In the past … , but these days …",
    sample:
      "It's changed quite a lot, actually. A few years ago it was much quieter, but these days it's far more crowded. I suspect that trend will continue, which is a bit of a shame.",
    phrases: [
      { en: 'these days', vi: 'dạo này' },
      { en: 'far more crowded', vi: 'đông hơn nhiều' },
      { en: 'I suspect that', vi: 'tôi đoán là' },
    ],
  },
  opinion: {
    ideas: ['Nêu quan điểm rõ ràng', 'Lý do + ví dụ xã hội (không chỉ bản thân)', 'Nhìn mặt còn lại rồi chốt'],
    opener: 'I think it depends, but on the whole …',
    sample:
      "On the whole, I think it's a good thing, mainly because it gives more people opportunities they wouldn't otherwise have. That said, it can be overdone, so some balance is probably needed.",
    phrases: [
      { en: 'on the whole', vi: 'nhìn chung' },
      { en: "they wouldn't otherwise have", vi: 'nếu không thì không có' },
      { en: 'that said', vi: 'dù vậy' },
    ],
  },
  compare: {
    ideas: ['Chọn một bên', 'So sánh 1–2 điểm khác nhau', 'Khi nào bên kia tốt hơn'],
    opener: 'If I had to choose, I’d go for … because …',
    sample:
      "If I had to choose, I'd go for the first option, because it's far more convenient. Having said that, the second one is probably better if you're on a tight budget.",
    phrases: [
      { en: "I'd go for", vi: 'tôi sẽ chọn' },
      { en: 'having said that', vi: 'tuy nhiên' },
      { en: 'on a tight budget', vi: 'eo hẹp tiền bạc' },
    ],
  },
  other: {
    ideas: ['Trả lời thẳng câu hỏi', 'Thêm một lý do', 'Thêm một ví dụ của bạn'],
    opener: 'Well, to be honest, …',
    sample:
      "Well, to be honest, I haven't thought about it much, but I'd say yes. It's mostly because of my work, and I can give you a quick example from last month.",
    phrases: [
      { en: 'to be honest', vi: 'thật lòng mà nói' },
      { en: "I'd say", vi: 'tôi cho là' },
    ],
  },
};

/** Gợi ý dựng sẵn trong máy theo dạng câu hỏi (dùng khi ngoại tuyến hoặc trong lúc chờ AI). */
export function localHint(question: string): HintCard {
  const f = FRAME[questionKind(question)];
  return { ...f, ai: false };
}

/** Số giây chờ trước khi tự hiện gợi ý: 15 giây; dùng nhiều lần cùng dạng thì 20 rồi 30 giây. */
export function hintDelay(usedForKind: number): number {
  return usedForKind >= 6 ? 30 : usedForKind >= 3 ? 20 : 15;
}

/** Khoá bộ nhớ đệm câu mẫu AI theo câu hỏi + band. */
export const hintKey = (question: string, band: number) => `${band.toFixed(1)}|${question.trim().toLowerCase()}`;
