import type { Content, Lang } from './types';
import { parseContent } from './parse';
import { PHRASES_TXT } from './phrases';
import { STORIES_TXT } from './stories';
import { MORE_STORIES } from './more-stories';
import { VOCAB_TXT } from './vocab';

export * from './types';
export { HIRAGANA, kanaRows } from './kana';

const cache: Partial<Record<Lang, Content>> = {};

/** Đọc nội dung một lần cho mỗi ngôn ngữ (cache), rồi dùng lại. */
export function loadContent(lang: Lang): Content {
  return (cache[lang] ??= parseContent(
    VOCAB_TXT,
    [STORIES_TXT, ...MORE_STORIES].join(String.fromCharCode(10)),
    lang,
    PHRASES_TXT,
  ));
}
