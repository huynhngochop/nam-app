import type { Kana } from './types';

/** 46 chữ hiragana cơ bản kèm số nét (dùng để biết bé viết đủ nét chưa). */
const SRC =
  'あa3 いi2 うu2 えe2 おo3 かka3 きki4 くku1 けke3 こko2 さsa3 しshi1 すsu2 せse3 そso1 ' +
  'たta4 ちchi2 つtsu1 てte1 とto2 なna4 にni3 ぬnu2 ねne2 のno1 はha3 ひhi1 ふfu4 へhe1 ほho4 ' +
  'まma3 みmi2 むmu3 めme2 もmo3 やya3 ゆyu2 よyo2 らra2 りri2 るru1 れre2 ろro1 わwa2 をwo3 んn1';

export const HIRAGANA: Kana[] = SRC.split(' ').map((tok) => {
  const m = /^(.)([a-z]+)(\d)$/.exec(tok);
  if (!m) throw new Error(`kana: sai định dạng "${tok}"`);
  return { k: m[1], romaji: m[2], strokes: Number(m[3]) };
});

/** Hàng chữ (a, ka, sa…) để vẽ bảng 5 cột. */
export function kanaRows(list: Kana[] = HIRAGANA): Kana[][] {
  const rows: Kana[][] = [];
  for (let i = 0; i < list.length; i += 5) rows.push(list.slice(i, i + 5));
  return rows;
}
