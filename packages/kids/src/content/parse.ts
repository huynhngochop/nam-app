/**
 * Đọc nội dung viết dạng văn bản gọn (docs/lean-app.md mục 8) thành dữ liệu cho app.
 * Một file nội dung dùng chung cho cả hai app: mỗi câu viết đủ 4 cột "anh ~ nhật ~ romaji ~ việt",
 * app tiếng Anh lấy cột 1, app tiếng Nhật lấy cột 2 và 3.
 *
 * Từ vựng:
 *   ## <id> | <tuổi a–d> | <màu nền> | <emoji> | <tên chủ đề 4 cột>
 *   <id> | <emoji> | <màu hoặc -> | <từ 4 cột>
 *
 * Truyện:
 *   # <id> | <giá trị> | <tuổi a–d>
 *   T <tên truyện 4 cột>
 *   @ <cảnh> | <nhân vật:tâm trạng ...> | <đồ vật hoặc ->
 *   L <câu 4 cột>                       (mỗi @ + L là một trang)
 *   C+ <lựa chọn 4 cột> >> <kết quả 4 cột>   (C- = lựa chọn chưa tốt)
 *   = <bài học 4 cột>
 *   ? <câu bố mẹ hỏi bé, tiếng Việt>
 *   M <câu hỏi cho Mic Dũng Cảm 4 cột>
 *
 * Bố mẹ cùng học:
 *   ## <id> | <emoji> | <màu nền> | <tên tình huống 4 cột>
 *   P|C | <câu 4 cột>                     (P = bố mẹ nói, C = con nói)
 */
import type {
  Actor,
  AgeBand,
  Backdrop,
  Character,
  Choice,
  Content,
  Lang,
  Line,
  Mood,
  Page,
  Phrase,
  PhraseSection,
  Prop,
  Story,
  ValueId,
  VocabTopic,
  Word,
} from './types';

const BANDS: AgeBand[] = ['a', 'b', 'c', 'd'];
const VALUES: ValueId[] = ['good', 'self', 'listen', 'share', 'speak', 'brave'];
const BACKDROPS: Backdrop[] = ['meadow', 'night', 'room', 'school', 'beach', 'park'];
const WHO: Character[] = ['bear', 'bunny', 'fox', 'cat', 'frog', 'owl', 'dog', 'chick', 'pig', 'kid'];
const MOODS: Mood[] = ['happy', 'sad', 'calm'];
const PROPS: Prop[] = ['apple', 'kite', 'ball', 'book', 'cake', 'shoe', 'flower', 'umbrella', 'toy', 'star'];

export class ContentError extends Error {}

function oneOf<T extends string>(v: string, list: readonly T[], what: string, where: string): T {
  if (!(list as readonly string[]).includes(v)) throw new ContentError(`${where}: ${what} "${v}" không hợp lệ`);
  return v as T;
}

/** "anh ~ nhật ~ romaji ~ việt" → câu theo ngôn ngữ của app. */
export function parseLine(raw: string, lang: Lang, where: string): Line {
  const cols = raw.split('~').map((s) => s.trim());
  if (cols.length !== 4 || cols.some((c) => !c))
    throw new ContentError(`${where}: cần đủ 4 cột "anh ~ nhật ~ romaji ~ việt"`);
  const [en, ja, romaji, vi] = cols;
  return lang === 'en' ? { text: en, vi } : { text: ja, romaji, vi };
}

export function parseVocab(src: string, lang: Lang): VocabTopic[] {
  const topics: VocabTopic[] = [];
  let cur: VocabTopic | null = null;
  src.split('\n').forEach((rawLine, i) => {
    const line = rawLine.trim();
    const where = `từ vựng dòng ${i + 1}`;
    if (!line || line.startsWith('//')) return;
    if (line.startsWith('## ')) {
      const [id, band, tint, emoji, title] = line
        .slice(3)
        .split('|')
        .map((s) => s.trim());
      cur = {
        id,
        minBand: oneOf(band, BANDS, 'tuổi', where),
        tint,
        emoji,
        title: parseLine(title ?? '', lang, where),
        words: [],
      };
      topics.push(cur);
      return;
    }
    if (!cur) throw new ContentError(`${where}: từ nằm ngoài chủ đề`);
    const [id, emoji, color, text] = line.split('|').map((s) => s.trim());
    const word: Word = { id: `${(cur as VocabTopic).id}.${id}`, emoji, ...parseLine(text ?? '', lang, where) };
    if (color && color !== '-') word.color = color;
    (cur as VocabTopic).words.push(word);
  });
  return topics;
}

function parseScene(raw: string, where: string): Page['scene'] {
  const [bg, cast, prop] = raw.split('|').map((s) => s.trim());
  const actors: Actor[] = (cast ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => {
      const [who, mood = 'happy'] = tok.split(':');
      return { who: oneOf(who, WHO, 'nhân vật', where), mood: oneOf(mood, MOODS, 'tâm trạng', where) };
    });
  if (!actors.length || actors.length > 3) throw new ContentError(`${where}: mỗi cảnh 1–3 nhân vật`);
  return {
    backdrop: oneOf(bg, BACKDROPS, 'cảnh', where),
    actors,
    prop: prop && prop !== '-' ? oneOf(prop, PROPS, 'đồ vật', where) : undefined,
  };
}

export function parseStories(src: string, lang: Lang): Story[] {
  const stories: Story[] = [];
  const seen = new Set<string>();
  let cur: Story | null = null;
  let scene: Page['scene'] | null = null;
  const done = (s: Story | null) => {
    if (!s) return;
    const where = `truyện ${s.id}`;
    if (!s.pages.length) throw new ContentError(`${where}: chưa có trang`);
    if (s.choices.length < 2) throw new ContentError(`${where}: cần ít nhất 2 lựa chọn`);
    if (!s.choices.some((c) => c.good)) throw new ContentError(`${where}: cần một lựa chọn tốt (C+)`);
    if (!s.lesson.text || !s.micQ.text || !s.parentQ)
      throw new ContentError(`${where}: thiếu bài học, câu hỏi mic hoặc câu hỏi bố mẹ`);
  };
  src.split('\n').forEach((rawLine, i) => {
    const line = rawLine.trim();
    const where = `truyện dòng ${i + 1}`;
    if (!line || line.startsWith('//')) return;
    if (line.startsWith('# ')) {
      done(cur);
      const [id, value, band] = line
        .slice(2)
        .split('|')
        .map((s) => s.trim());
      if (seen.has(id)) throw new ContentError(`${where}: trùng id ${id}`);
      seen.add(id);
      const empty: Line = { text: '', vi: '' };
      cur = {
        id,
        value: oneOf(value, VALUES, 'giá trị', where),
        minBand: oneOf(band, BANDS, 'tuổi', where),
        title: empty,
        pages: [],
        choices: [],
        lesson: empty,
        parentQ: '',
        micQ: empty,
      };
      stories.push(cur);
      scene = null;
      return;
    }
    if (!cur) throw new ContentError(`${where}: nằm ngoài truyện`);
    const s = cur as Story;
    const tag = line.slice(0, line.indexOf(' '));
    const rest = line.slice(tag.length).trim();
    switch (tag) {
      case 'T':
        s.title = parseLine(rest, lang, where);
        break;
      case '@':
        scene = parseScene(rest, where);
        break;
      case 'L':
        if (!scene) throw new ContentError(`${where}: trang thiếu cảnh @`);
        s.pages.push({ scene, line: parseLine(rest, lang, where) });
        break;
      case 'C+':
      case 'C-': {
        const [label, outcome] = rest.split('>>');
        s.choices.push({
          label: parseLine(label ?? '', lang, where),
          outcome: parseLine(outcome ?? '', lang, where),
          good: tag === 'C+',
        } satisfies Choice);
        break;
      }
      case '=':
        s.lesson = parseLine(rest, lang, where);
        break;
      case '?':
        s.parentQ = rest;
        break;
      case 'M':
        s.micQ = parseLine(rest, lang, where);
        break;
      default:
        throw new ContentError(`${where}: không hiểu "${tag}"`);
    }
  });
  done(cur);
  return stories;
}

const SPEAKERS = ['P', 'C'] as const;

export function parsePhrases(src: string, lang: Lang): PhraseSection[] {
  const sections: PhraseSection[] = [];
  let cur: PhraseSection | null = null;
  src.split('\n').forEach((rawLine, i) => {
    const line = rawLine.trim();
    const where = `câu bố mẹ dòng ${i + 1}`;
    if (!line || line.startsWith('//')) return;
    if (line.startsWith('## ')) {
      const [id, emoji, tint, title] = line
        .slice(3)
        .split('|')
        .map((s) => s.trim());
      if (sections.some((s) => s.id === id)) throw new ContentError(`${where}: trùng id ${id}`);
      cur = { id, emoji, tint, title: parseLine(title ?? '', lang, where), phrases: [] };
      sections.push(cur);
      return;
    }
    if (!cur) throw new ContentError(`${where}: câu nằm ngoài tình huống`);
    const s = cur as PhraseSection;
    const bar = line.indexOf('|');
    const who = oneOf(line.slice(0, bar).trim(), SPEAKERS, 'người nói', where);
    const phrase: Phrase = {
      id: `${s.id}.${s.phrases.length + 1}`,
      who,
      ...parseLine(line.slice(bar + 1), lang, where),
    };
    s.phrases.push(phrase);
  });
  return sections;
}

export function parseContent(vocab: string, stories: string, lang: Lang, phrases = ''): Content {
  return {
    lang,
    topics: parseVocab(vocab, lang),
    stories: parseStories(stories, lang),
    phrases: parsePhrases(phrases, lang),
  };
}
