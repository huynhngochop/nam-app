/** Mục nào mở cho bé (theo bản Miễn phí / Pro). Một chỗ dùng chung cho trang chủ, chủ đề, trò chơi, tìm kiếm. */
import { useMemo } from 'react';
import { useKid } from '../store';
import { freePhraseIds, freeTopicIds } from '../logic/rules';
import { useContent } from './home';

export function useAccess() {
  const content = useContent();
  const isPro = useKid((s) => s.isPro);
  return useMemo(() => {
    const topics = freeTopicIds(content.topics);
    const phrases = freePhraseIds(content.phrases);
    const freeWords = content.topics.filter((t) => topics.has(t.id)).reduce((n, t) => n + t.words.length, 0);
    const topicOpen = (topicId: string) => isPro || topics.has(topicId);
    return {
      isPro,
      freeWords,
      freePhrases: phrases.size,
      topicOpen,
      /** id từ có dạng "chủ đề.từ". */
      wordOpen: (wordId: string) => topicOpen(wordId.slice(0, wordId.indexOf('.'))),
      phraseOpen: (phraseId: string) => isPro || phrases.has(phraseId),
      openTopics: content.topics.filter((t) => topicOpen(t.id)),
    };
  }, [content, isPro]);
}
