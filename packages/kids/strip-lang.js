/**
 * Plugin Babel cho app trẻ em: truyện viết chung 4 cột "anh ~ nhật ~ romaji ~ việt", mỗi app chỉ cần một phần.
 * Lúc đóng gói, cột app không dùng được thay bằng "-" để bundle nhẹ hơn (Pip bỏ chữ Nhật và romaji, Momo bỏ
 * tiếng Anh). Trình đọc nội dung (src/content/parse.ts) vẫn thấy đủ 4 cột nên không phải sửa gì.
 * Chỉ đụng tới tệp truyện; từ vựng và câu bố mẹ giữ nguyên.
 */
const KEEP = { en: [0, 3], ja: [1, 2, 3] };
const LINE = /^(\s*)(T|L|=|M|C\+|C-) (.*)$/;
const STORY_FILE = /packages[\\/]kids[\\/]src[\\/]content[\\/](stories\.ts|more-stories[\\/])/;

function stripCols(part, keep) {
  const cols = part.split('~');
  if (cols.length !== 4) return part;
  return cols.map((c, i) => (keep.includes(i) ? c.trim() : '-')).join(' ~ ');
}

function stripLine(line, lang) {
  const m = LINE.exec(line);
  const keep = KEEP[lang];
  if (!m || !keep) return line;
  const [, indent, tag, rest] = m;
  const body = tag.startsWith('C')
    ? rest
        .split('>>')
        .map((p) => stripCols(p, keep))
        .join(' >> ')
    : stripCols(rest, keep);
  return `${indent}${tag} ${body}`;
}

function stripText(src, lang) {
  return src
    .split('\n')
    .map((l) => stripLine(l, lang))
    .join('\n');
}

function kidsStripLang() {
  return {
    name: 'kids-strip-lang',
    visitor: {
      TemplateLiteral(path, state) {
        const lang = state.opts && state.opts.lang;
        if (!KEEP[lang] || !STORY_FILE.test(state.filename || '')) return;
        for (const q of path.node.quasis) {
          const cooked = stripText(q.value.cooked, lang);
          q.value = { cooked, raw: cooked.replace(/\\|`|\$\{/g, (m) => '\\' + m) };
        }
      },
    },
  };
}

module.exports = kidsStripLang;
module.exports.stripText = stripText;
