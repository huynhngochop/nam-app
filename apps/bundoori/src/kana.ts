/** Bảng chữ cái: 46 chữ cơ bản (gojūon) và 25 chữ có dấu (dakuten, handakuten). Ô trống = '' để giữ lưới 5 cột. */
export type KanaCell = { ch: string; ro: string };
export type Script = 'hira' | 'kata';

const RO =
  'a i u e o ka ki ku ke ko sa shi su se so ta chi tsu te to na ni nu ne no ha hi fu he ho ma mi mu me mo ya - yu - yo ra ri ru re ro wa - - - wo n';
const HIRA = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもや・ゆ・よらりるれろわ・・・をん';
const KATA = 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤ・ユ・ヨラリルレロワ・・・ヲン';
const RO_D = 'ga gi gu ge go za ji zu ze zo da ji zu de do ba bi bu be bo pa pi pu pe po';
const HIRA_D = 'がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ';
const KATA_D = 'ガギグゲゴザジズゼゾダヂヅデドバビブベボパピプペポ';

function grid(chars: string, ro: string): KanaCell[] {
  const r = ro.split(' ');
  return Array.from(chars).map((ch, i) => (ch === '・' ? { ch: '', ro: '' } : { ch, ro: r[i] }));
}

export const kanaBasic = (s: Script) => grid(s === 'hira' ? HIRA : KATA, RO);
export const kanaVoiced = (s: Script) => grid(s === 'hira' ? HIRA_D : KATA_D, RO_D);
/** Số chữ thật (bỏ ô trống). */
export const kanaCount = (cells: KanaCell[]) => cells.filter((c) => c.ch).length;
