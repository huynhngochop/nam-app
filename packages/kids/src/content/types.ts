/** Kiểu dữ liệu nội dung chung cho các app học ngoại ngữ cho trẻ (Pip English, Momo Nihongo). */

export type Lang = 'en' | 'ja';

/** 6 giá trị sống mà truyện dạy. */
export type ValueId = 'good' | 'self' | 'listen' | 'share' | 'speak' | 'brave';

/** 4 lứa tuổi: Mầm 2–3, Chồi 4–6, Lá 7–9, Cây 10–12. */
export type AgeBand = 'a' | 'b' | 'c' | 'd';

/** Một câu song ngữ: chữ ngoại ngữ, phiên âm (romaji cho tiếng Nhật), nghĩa tiếng Việt. */
export type Line = { text: string; romaji?: string; vi: string };

export type Word = Line & { id: string; emoji: string; color?: string };

export type VocabTopic = {
  id: string;
  title: Line;
  emoji: string;
  /** Màu nền ô chủ đề. */
  tint: string;
  /** Lứa tuổi nhỏ nhất nên học chủ đề này. */
  minBand: AgeBand;
  words: Word[];
};

export type Character = 'bear' | 'bunny' | 'fox' | 'cat' | 'frog' | 'owl' | 'dog' | 'chick' | 'pig' | 'kid';
export type Mood = 'happy' | 'sad' | 'calm';
export type Backdrop = 'meadow' | 'night' | 'room' | 'school' | 'beach' | 'park';
export type Prop = 'apple' | 'kite' | 'ball' | 'book' | 'cake' | 'shoe' | 'flower' | 'umbrella' | 'toy' | 'star';

export type Actor = { who: Character; mood: Mood };
export type Scene = { backdrop: Backdrop; actors: Actor[]; prop?: Prop };

export type Page = { scene: Scene; line: Line };
export type Choice = { label: Line; outcome: Line; good: boolean };

export type Story = {
  id: string;
  value: ValueId;
  minBand: AgeBand;
  title: Line;
  pages: Page[];
  choices: Choice[];
  lesson: Line;
  /** Câu gợi ý bố mẹ hỏi bé sau truyện (tiếng Việt). */
  parentQ: string;
  /** Câu hỏi mở cho Mic Dũng Cảm. */
  micQ: Line;
};

export type Kana = { k: string; romaji: string; strokes: number };

/** Câu "Bố mẹ cùng học": P = bố mẹ nói, C = con nói. */
export type Phrase = Line & { id: string; who: 'P' | 'C' };

export type PhraseSection = { id: string; emoji: string; tint: string; title: Line; phrases: Phrase[] };

export type Content = { lang: Lang; topics: VocabTopic[]; stories: Story[]; phrases: PhraseSection[] };
