// Momo Nihongo chỉ cần cột tiếng Nhật, romaji và tiếng Việt của truyện: bỏ cột tiếng Anh lúc đóng gói.
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [[require.resolve('../../packages/kids/strip-lang.js'), { lang: 'ja' }]],
  };
};
