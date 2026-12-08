import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadContent, HIRAGANA } from '../packages/kids/src/content';
import { parsePhrases, parseStories, ContentError } from '../packages/kids/src/content/parse';
import { fold, savedItems, search } from '../packages/kids/src/logic/search';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import {
  FREE_GAME_PLAYS,
  FREE_MIC_TURNS,
  FREE_PHRASES,
  FREE_WORDS,
  PRO_OFFLINE_GRACE_DAYS,
  fitsBand,
  freePhraseIds,
  freeTopicIds,
  gameOptions,
  gamesLeft,
  micLeft,
  nextProState,
  overLimit,
  shelf,
  showsText,
  shuffle,
  storyUnlocked,
  VALUES,
} from '../packages/kids/src/logic/rules';

for (const lang of ['en', 'ja'] as const) {
  test(`nội dung ${lang}: ≥ 1.000 truyện, mỗi giá trị ≥ 160 truyện trải đủ 4 lứa tuổi`, () => {
    const c = loadContent(lang);
    assert.ok(c.topics.length >= 40);
    assert.ok(c.stories.length >= 1000, `chỉ có ${c.stories.length} truyện`);
    assert.equal(new Set(c.stories.map((s) => s.id)).size, c.stories.length, 'trùng id truyện');
    for (const v of VALUES) {
      const mine = c.stories.filter((s) => s.value === v.id);
      assert.ok(mine.length >= 160, `${v.id}: ${mine.length}`);
      for (const b of ['a', 'b', 'c', 'd'] as const)
        assert.ok(mine.filter((s) => s.minBand === b).length >= 40, `${v.id}.${b}`);
    }
    for (const s of c.stories) {
      assert.ok(s.title.text && s.title.vi && s.lesson.text && s.parentQ && s.micQ.text, `${s.id} thiếu chữ`);
      for (const p of s.pages) {
        assert.ok(p.line.text && p.line.vi, `${s.id} thiếu lời`);
        if (lang === 'ja') assert.ok(p.line.romaji, `${s.id} thiếu romaji`);
      }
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
    share.slice(0, 5).map((s) => storyUnlocked(stories, s, false)),
    [true, true, true, false, false],
  );
  assert.equal(share.filter((s) => storyUnlocked(stories, s, false)).length, 3);
  assert.ok(share.every((s) => storyUnlocked(stories, s, true)));
});

test('kệ hơn 1.000 truyện vẫn nhanh: tra khoá và dựng kệ mọi giá trị dưới 50 ms', () => {
  const { stories } = loadContent('en');
  const t = performance.now();
  for (const v of VALUES) for (const b of ['a', 'b', 'c', 'd'] as const) shelf(stories, v.id, b, false);
  for (const s of stories) storyUnlocked(stories, s, false);
  assert.ok(performance.now() - t < 50, `mất ${Math.round(performance.now() - t)} ms`);
});

test('Mic Dũng Cảm: 3 lượt tổng cộng, Pro không giới hạn', () => {
  assert.equal(micLeft(0, false), FREE_MIC_TURNS);
  assert.equal(micLeft(3, false), 0);
  assert.equal(micLeft(9, false), 0);
  assert.equal(micLeft(99, true), Infinity);
});

test('trò chơi: 3 lượt tổng cộng, Pro không giới hạn', () => {
  assert.equal(FREE_GAME_PLAYS, 3);
  assert.equal(gamesLeft(0, false), 3);
  assert.equal(gamesLeft(3, false), 0);
  assert.equal(gamesLeft(7, false), 0);
  assert.equal(gamesLeft(7, true), Infinity);
});

test('bản miễn phí: tối đa 500 từ (trọn chủ đề, đủ 4 lứa tuổi) và 50 câu bố mẹ', () => {
  for (const lang of ['en', 'ja'] as const) {
    const { topics, phrases } = loadContent(lang);
    const ids = freeTopicIds(topics);
    const open = topics.filter((t) => ids.has(t.id));
    const words = open.reduce((n, t) => n + t.words.length, 0);
    assert.ok(words <= FREE_WORDS && words >= FREE_WORDS - 30, `${lang}: ${words} từ miễn phí`);
    for (const b of ['a', 'b', 'c', 'd'] as const)
      assert.ok(
        open.some((t) => t.minBand === b),
        `thiếu lứa ${b}`,
      );
    const free = freePhraseIds(phrases);
    assert.equal(free.size, FREE_PHRASES);
    // Tình huống nào cũng nghe thử được ít nhất 2 câu.
    for (const s of phrases) assert.ok(s.phrases.filter((p) => free.has(p.id)).length >= 2, s.id);
  }
});

test('gói Pro theo năm: còn gói, hết gói, và giữ Pro khi offline trong hạn', () => {
  const day = 86_400_000;
  const now = 1_800_000_000_000;
  const pro = { isPro: true, proCheckedAt: now - 10 * day };
  assert.deepEqual(nextProState({ isPro: false, proCheckedAt: 0 }, 'active', now), { isPro: true, proCheckedAt: now });
  assert.equal(nextProState(pro, 'none', now).isPro, false);
  assert.equal(nextProState(pro, 'unknown', now).isPro, true);
  const old = { isPro: true, proCheckedAt: now - (PRO_OFFLINE_GRACE_DAYS + 1) * day };
  assert.equal(nextProState(old, 'unknown', now).isPro, false);
  assert.equal(nextProState({ isPro: false, proCheckedAt: 0 }, 'unknown', now).isPro, false);
});

test('app trẻ em không có quảng cáo: không nhập @nam/ui (có thư viện quảng cáo) hay thư viện quảng cáo', () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(f)) files.push(p);
    }
  };
  for (const d of [
    'packages/kids/src',
    'apps/pip-english/app',
    'apps/pip-english/src',
    'apps/momo-nihongo/app',
    'apps/momo-nihongo/src',
  ])
    walk(join(process.cwd(), d));
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    assert.ok(!/from '@nam\/ui'/.test(src), `${f} nhập lối vào chung @nam/ui`);
    assert.ok(!src.includes('react-native-google-mobile-ads'), `${f} nhập thư viện quảng cáo`);
  }
  for (const app of ['pip-english', 'momo-nihongo']) {
    const pkg = JSON.parse(readFileSync(join(process.cwd(), 'apps', app, 'package.json'), 'utf8'));
    assert.equal(pkg.dependencies['react-native-google-mobile-ads'], undefined, app);
    const cfg = JSON.parse(readFileSync(join(process.cwd(), 'apps', app, 'app.json'), 'utf8'));
    assert.ok(cfg.expo.android.blockedPermissions.includes('com.google.android.gms.permission.AD_ID'), app);
  }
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

test('đóng gói: bỏ cột ngôn ngữ không dùng vẫn đọc ra đúng truyện, bundle nhẹ hơn', async () => {
  const req = createRequire(import.meta.url);
  const { stripText } = req('../packages/kids/strip-lang.js') as { stripText: (s: string, l: string) => string };
  const { STORIES_TXT } = await import('../packages/kids/src/content/stories');
  const { MORE_STORIES } = await import('../packages/kids/src/content/more-stories');
  const STORIES_ALL = [STORIES_TXT, ...MORE_STORIES].join('\n');
  for (const lang of ['en', 'ja'] as const) {
    const slim = stripText(STORIES_ALL, lang);
    assert.ok(slim.length < STORIES_ALL.length * 0.8, `${lang}: ${slim.length}/${STORIES_ALL.length}`);
    assert.deepEqual(parseStories(slim, lang), parseStories(STORIES_ALL, lang), lang);
  }
});
