import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadContent, HIRAGANA } from '../packages/kids/src/content';
import { parsePhrases, parseStories, ContentError } from '../packages/kids/src/content/parse';
import { fold, savedItems, search } from '../packages/kids/src/logic/search';
import {
  FREE_MIC_TURNS,
  fitsBand,
  gameOptions,
  micLeft,
  overLimit,
  shelf,
  showsText,
  shuffle,
  storyUnlocked,
  VALUES,
} from '../packages/kids/src/logic/rules';

for (const lang of ['en', 'ja'] as const) {
  test(`nội dung ${lang}: đọc được, đủ 6 giá trị × 4 truyện`, () => {
    const c = loadContent(lang);
    assert.ok(c.topics.length >= 40);
    for (const v of VALUES) assert.equal(c.stories.filter((s) => s.value === v.id).length, 4, v.id);
    if (lang === 'ja') {
      for (const s of c.stories) for (const p of s.pages) assert.ok(p.line.romaji, `${s.id} thiếu romaji`);
    }
  });
}

test('kho từ vựng đầy đủ: ≥ 1.500 từ, mỗi chủ đề 8–30 từ, id không trùng, đủ 4 lứa tuổi', () => {
  for (const lang of ['en', 'ja'] as const) {
    const { topics } = loadContent(lang);
    const words = topics.flatMap((t) => t.words);
    assert.ok(words.length >= 1500, `${lang}: mới có ${words.length} từ`);
    assert.equal(new Set(words.map((w) => w.id)).size, words.length);
    assert.equal(new Set(topics.map((t) => t.id)).size, topics.length);
    for (const t of topics) {
      assert.ok(t.words.length >= 8 && t.words.length <= 30, `${t.id}: ${t.words.length} từ`);
      for (const w of t.words) assert.ok(w.emoji && w.text && w.vi, w.id);
    }
    for (const b of ['a', 'b', 'c', 'd'])
      assert.ok(
        topics.some((t) => t.minBand === b),
        `thiếu lứa ${b}`,
      );
  }
});

test('Bố mẹ cùng học: ≥ 550 câu, mỗi tình huống 8–30 câu, có cả câu bố mẹ và câu con', () => {
  for (const lang of ['en', 'ja'] as const) {
    const { phrases } = loadContent(lang);
    const all = phrases.flatMap((s) => s.phrases);
    assert.ok(all.length >= 550, `${lang}: mới có ${all.length} câu`);
    assert.equal(new Set(all.map((p) => p.id)).size, all.length);
    assert.equal(new Set(phrases.map((s) => s.id)).size, phrases.length);
    for (const s of phrases) {
      assert.ok(s.phrases.length >= 8 && s.phrases.length <= 30, `${s.id}: ${s.phrases.length} câu`);
      assert.ok(s.phrases.some((p) => p.who === 'P') && s.phrases.some((p) => p.who === 'C'), s.id);
      if (lang === 'ja') for (const p of s.phrases) assert.ok(p.romaji, `${p.id} thiếu romaji`);
    }
  }
  const bad = ['## x | 🙂 | #fff | a ~ b ~ c ~ d', 'X | a ~ b ~ c ~ d'].join(String.fromCharCode(10));
  assert.throws(() => parsePhrases(bad, 'en'), ContentError);
  assert.throws(() => parsePhrases('P | a ~ b ~ c ~ d', 'en'), ContentError);
});

test('tìm kiếm: không dấu, khớp nghĩa Việt, romaji và chữ ngoại ngữ; lưu lại theo id', () => {
  assert.equal(fold('Cảm ơn, Đà Lạt!'), 'cam on da lat');
  assert.equal(fold('arigatō'), 'arigato');
  const en = loadContent('en');
  const ja = loadContent('ja');
  assert.equal(search(en, 'con meo')[0]?.text, 'cat');
  assert.ok(search(en, 'cam on').some((h) => h.kind === 'phrase'));
  assert.ok(search(ja, 'arigato').some((h) => h.text.includes('ありがとう')));
  assert.ok(search(ja, 'ねこ').some((h) => h.kind === 'word'));
  assert.deepEqual(search(en, '   '), []);
  assert.ok(search(en, 'a').length <= 60);
  const ids = [search(en, 'thank you')[0].id, 'khong-ton-tai.1'];
  assert.deepEqual(
    savedItems(en, ids).map((h) => h.id),
    [ids[0]],
  );
});

test('bản miễn phí mở 3 truyện mỗi giá trị, Pro mở hết', () => {
  const { stories } = loadContent('en');
  const share = stories.filter((s) => s.value === 'share');
  assert.deepEqual(
    share.map((s) => storyUnlocked(stories, s, false)),
    [true, true, true, false],
  );
  assert.ok(share.every((s) => storyUnlocked(stories, s, true)));
});

test('Mic Dũng Cảm: 3 lượt tổng cộng, Pro không giới hạn', () => {
  assert.equal(micLeft(0, false), FREE_MIC_TURNS);
  assert.equal(micLeft(3, false), 0);
  assert.equal(micLeft(9, false), 0);
  assert.equal(micLeft(99, true), Infinity);
});

test('lứa tuổi: lọc truyện, ẩn chữ cho bé 2–3 tuổi', () => {
  const { stories } = loadContent('en');
  assert.ok(fitsBand('a', 'd'));
  assert.ok(!fitsBand('d', 'a'));
  assert.equal(showsText('a'), false);
  assert.equal(gameOptions('a'), 2);
  // bé 2–3 tuổi, bản miễn phí: thấy truyện hợp tuổi và truyện Pro (để biết còn gì), không thấy truyện khó chưa khoá
  const kid = shelf(stories, 'share', 'a', false);
  assert.ok(kid.every((x) => x.locked || fitsBand(x.story.minBand, 'a')));
});

test('giới hạn giờ chơi', () => {
  assert.equal(overLimit(31 * 60_000, 30), true);
  assert.equal(overLimit(10 * 60_000, 30), false);
  assert.equal(overLimit(999 * 60_000, 0), false);
});

test('trộn ổn định theo hạt giống', () => {
  assert.deepEqual(shuffle([1, 2, 3, 4], 7), shuffle([1, 2, 3, 4], 7));
  assert.equal(shuffle([1, 2, 3, 4], 7).length, 4);
});

test('46 chữ hiragana', () => {
  assert.equal(HIRAGANA.length, 46);
  assert.equal(HIRAGANA[0].k, 'あ');
});

test('báo lỗi nội dung sai', () => {
  assert.throws(() => parseStories('# x | share | a\nT a ~ b ~ c\n', 'en'), ContentError);
});
