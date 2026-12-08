// Pip English chỉ cần cột tiếng Anh và tiếng Việt của truyện: bỏ cột tiếng Nhật lúc đóng gói (APK nhẹ hơn).
module.exports = function (api) {
  api.cache(true);
  return {
    // babel-preset-expo nằm trong node_modules của expo (không hoist ra gốc monorepo).
    presets: [require.resolve('babel-preset-expo', { paths: [require('path').dirname(require.resolve('expo'))] })],
    plugins: [[require.resolve('../../packages/kids/strip-lang.js'), { lang: 'en' }]],
  };
};
