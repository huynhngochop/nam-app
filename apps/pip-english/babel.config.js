// Pip English chỉ cần cột tiếng Anh và tiếng Việt của truyện: bỏ cột tiếng Nhật lúc đóng gói (APK nhẹ hơn).
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [[require.resolve('../../packages/kids/strip-lang.js'), { lang: 'en' }]],
  };
};
