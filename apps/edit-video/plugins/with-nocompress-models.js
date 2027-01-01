// Config plugin của Dựng Video: giữ mô hình .tflite (đọc bằng mmap) và mô hình phụ đề .ggml (đọc bằng fd) không nén
// trong APK, để đọc thẳng từ APK (đỡ RAM, không chép ra máy, mở nhanh).
// Khai báo noCompress trong module thư viện (modules/ai-vision, modules/speech) không luôn áp vào bước đóng gói của app,
// nên thêm ở android/app/build.gradle. Hai loại file này vốn khó nén nên APK gần như không to thêm.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// dung-video: noCompress tflite ggml';

module.exports = function withNoCompressModels(config) {
  return withAppBuildGradle(config, (c) => {
    if (c.modResults.language !== 'groovy' || c.modResults.contents.includes(MARK)) return c;
    c.modResults.contents = c.modResults.contents.replace(
      /android\s*\{/,
      (m) => `${m}\n    ${MARK}\n    androidResources {\n        noCompress 'tflite', 'ggml'\n    }\n`,
    );
    return c;
  });
};
