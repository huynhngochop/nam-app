/** Mục học dùng chung cho luồng nhớ câu: câu mẫu hoặc một dòng văn mẫu. */
import { audioPath, sentence, template, unitSentences, units, type Level } from './content';
import { readingOf } from './ruby';
import type { IconName } from '@nam/ui';

export type StudyItem = {
  id: string;
  ruby: string;
  vi: string;
  en: string;
  path: string;
  reading: string;
  icon: IconName;
};

const unitIcon = (level: Level, n: number) =>
  (units(level).find((u) => u.n === n)?.icon ?? 'message-circle') as IconName;

export function sentenceItem(id: string): StudyItem | null {
  const s = sentence(id);
  if (!s) return null;
  return {
    id: s.id,
    ruby: s.ruby,
    vi: s.vi,
    en: s.en,
    path: audioPath('sentence', s.id),
    reading: readingOf(s.ruby),
    icon: unitIcon(s.level, s.unit),
  };
}

/** Dòng văn mẫu: id dạng t:<mẫu>:<số dòng>, có thẻ ôn riêng. */
export function templateItems(tplId: string): StudyItem[] {
  const t = template(tplId);
  if (!t) return [];
  return t.lines.map((l, i) => ({
    id: `t:${t.id}:${i}`,
    ruby: l.ruby,
    vi: l.vi,
    en: l.en,
    path: audioPath('line', `${t.id}-${i}`),
    reading: readingOf(l.ruby),
    icon: t.cat === 'work' ? 'briefcase' : 'message-circle',
  }));
}

/** Khoá bài học trong đường dẫn: "N5-5" → cấp N5, bài 5. */
export function parseUnitKey(key: string): { level: Level; n: number } | null {
  const m = /^(N[0-5])-(\d+)$/.exec(key);
  if (!m) return null;
  const level = m[1] as Level;
  const n = Number(m[2]);
  return unitSentences(level, n).length ? { level, n } : null;
}

export const itemsOf = (ids: string[]) => ids.map(sentenceItem).filter((x): x is StudyItem => !!x);
