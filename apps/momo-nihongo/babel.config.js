// Momo Nihongo chỉ cần cột tiếng Nhật, romaji và tiếng Việt của truyện: bỏ cột tiếng Anh lúc đóng gói.
module.exports = function (api) {
  api.cache(true);
  return {
    // babel-preset-expo nằm trong node_modules của expo (không hoist ra gốc monorepo).
    presets: [require.resolve('babel-preset-expo', { paths: [require('path').dirname(require.resolve('expo'))] })],
    plugins: [[require.resolve('../../packages/kids/strip-lang.js'), { lang: 'ja' }]],
  };
};
