import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRuby, plainOf, readingOf, rubyErrors } from '../apps/bundoori/src/ruby';
import { band, normalizeKana, scoreReading } from '../apps/bundoori/src/score';
import { DAY, isLearned, newCard, review, suggestGrade } from '../apps/bundoori/src/srs';
import { dailyPlan, learnedRatio, MAX_DUE_BEFORE_PAUSE, streak } from '../apps/bundoori/src/plan';
import { action, label, meaning, STR, text } from '../apps/bundoori/src/i18n';
import { maskSentence } from '../apps/bundoori/src/recall';
import { kanaBasic, kanaCount, kanaVoiced } from '../apps/bundoori/src/kana';
import {
  grammarSentences,
  learningOrder,
  sentence,
  templates,
  unitSentences,
  validateContent,
  words,
} from '../apps/bundoori/src/content';

const NOW = new Date(2026, 11, 3, 9, 0, 0).getTime();

test('furigana: tách, chữ hiển thị, cách đọc', () => {
  const src = '{駅|えき}までどうやって{行|い}きますか。';
  assert.deepEqual(parseRuby(src)[0], { t: '駅', r: 'えき' });
  assert.equal(plainOf(src), '駅までどうやって行きますか。');
  assert.equal(readingOf(src), 'えきまでどうやっていきますか。');
  assert.deepEqual(rubyErrors(src), []);
  assert.match(rubyErrors('駅までです。').join(), /Kanji thiếu cách đọc/);
  assert.match(rubyErrors('{駅|eki}です').join(), /không phải kana/);
});

test('kho nội dung hợp lệ: không trùng id, Kanji đủ cách đọc, tham chiếu đúng', () => {
  assert.deepEqual(validateContent(), []);
  assert.ok(learningOrder().length >= 45);
  assert.equal(unitSentences('N5', 5).length, 5);
  assert.ok(grammarSentences('tekudasai').length >= 2);
  assert.ok(words('N5').every((w) => sentence(w.example)));
  assert.ok(templates('work').length >= 3 && templates('daily').length >= 2);
});

test('chấm theo kana: katakana = hiragana, đọc thiếu bị trừ, đánh dấu chữ sai', () => {
  assert.equal(normalizeKana('コーヒー、ください。'), 'こーひーください');
  assert.equal(scoreReading('えきはどこですか。', 'エキハドコデスカ').score, 100);
  const r = scoreReading('えきはどこですか', 'えきはどこか');
  assert.ok(r.score < 100 && r.score >= 60);
  assert.deepEqual(
    r.marks.filter((m) => !m.ok).map((m) => m.ch),
    ['で', 'す'],
  );
  assert.equal(scoreReading('ありがとう', '').score, 0);
  assert.equal(band(90), 'good');
  assert.equal(band(70), 'ok');
  assert.equal(band(40), 'retry');
});

test('lịch ôn: lần đầu 1/3/7 ngày, Quên ôn lại trong buổi, thuộc khi cách 21 ngày', () => {
  const c = newCard(NOW);
  assert.equal(review(c, 2, NOW).ivl, 1);
  assert.equal(review(c, 3, NOW).ivl, 3);
  assert.equal(review(c, 4, NOW).ivl, 7);
  const again = review(c, 1, NOW);
  assert.equal(again.ivl, 0);
  assert.ok(again.due - NOW <= 15 * 60_000);
  let k = review(c, 3, NOW);
  let t = NOW;
  for (let i = 0; i < 4; i++) {
    t = k.due;
    k = review(k, 3, t);
  }
  assert.ok(isLearned(k), `ivl ${k.ivl}`);
  assert.ok(k.due > t + 20 * DAY);
  assert.equal(suggestGrade(50), 1);
  assert.equal(suggestGrade(80), 3);
  assert.equal(suggestGrade(95), 4);
});

test('kế hoạch ngày: ôn trước, câu mới theo mục tiêu, tạm dừng câu mới khi quá nhiều câu đến hạn', () => {
  const order = learningOrder();
  const fresh = dailyPlan(order, {}, 10, NOW);
  assert.equal(fresh.fresh.length, 10);
  assert.equal(fresh.reviews.length, 0);
  const cards = Object.fromEntries(
    order.slice(0, 3).map((id) => [id, { ...review(newCard(NOW), 3, NOW), due: NOW - 1 }]),
  );
  const p = dailyPlan(order, cards, 5, NOW);
  assert.deepEqual(p.reviews.length, 3);
  assert.equal(p.fresh[0], order[3]);
  const many = Object.fromEntries(
    Array.from({ length: MAX_DUE_BEFORE_PAUSE + 1 }, (_, i) => [
      `x${i}`,
      { ...review(newCard(NOW), 3, NOW), due: NOW - 1 },
    ]),
  );
  const paused = dailyPlan([...order, ...Object.keys(many)], many, 20, NOW);
  assert.equal(paused.paused, true);
  assert.equal(paused.fresh.length, 0);
  assert.equal(learnedRatio(['a', 'b'], { a: { ...newCard(NOW), ivl: 30 } }), 0.5);
});

test('chuỗi ngày học', () => {
  const prev = (d: string) => {
    const [y, m, day] = d.split('-').map(Number);
    const x = new Date(y, m - 1, day - 1);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  };
  assert.equal(streak(['2026-12-01', '2026-12-02', '2026-12-03'], '2026-12-03', prev), 3);
  assert.equal(streak(['2026-12-01', '2026-12-02'], '2026-12-03', prev), 2);
  assert.equal(streak(['2026-11-30'], '2026-12-03', prev), 0);
});

test('song ngữ: chỗ hẹp tiếng Anh, nút đủ hai thứ tiếng, nghĩa tiếng Việt trước', () => {
  assert.equal(label('bi', 'tabReview'), 'Review');
  assert.equal(label('vi', 'tabReview'), 'Ôn tập');
  assert.equal(action('bi', 'startLearning'), 'Bắt đầu học · Start learning');
  assert.equal(action('en', 'startLearning'), 'Start learning');
  assert.deepEqual(text('bi', 'todayPlan'), { main: "Today's plan", sub: 'Kế hoạch hôm nay' });
  assert.deepEqual(meaning('bi', { vi: 'nhà ga', en: 'station' }), { main: 'nhà ga', sub: 'station' });
  for (const [k, v] of Object.entries(STR)) assert.ok(v.vi && v.en, `thiếu bản dịch ${k}`);
});

test('ẩn câu (bước 2): ẩn khoảng 40%, câu toàn kana cũng có phần ẩn', () => {
  for (const id of learningOrder()) {
    const m = maskSentence(sentence(id)!.ruby);
    const total = m.reduce((n, s) => n + s.t.length, 0);
    const hid = m.filter((s) => s.hidden).reduce((n, s) => n + s.t.length, 0);
    assert.ok(hid >= 1 && hid < total, `${id}: ẩn ${hid}/${total}`);
    assert.equal(m.map((s) => s.t).join(''), plainOf(sentence(id)!.ruby));
  }
});

test('bảng chữ cái: 46 chữ cơ bản, 25 chữ có dấu, lưới 5 cột', () => {
  assert.equal(kanaCount(kanaBasic('hira')), 46);
  assert.equal(kanaCount(kanaBasic('kata')), 46);
  assert.equal(kanaCount(kanaVoiced('hira')), 25);
  assert.equal(kanaBasic('hira').length % 5, 1); // ん đứng riêng hàng cuối
  assert.deepEqual(kanaBasic('kata')[1], { ch: 'イ', ro: 'i' });
});
