// Config plugin của Dựng Video: giữ mô hình .tflite không nén trong APK để đọc thẳng bằng mmap (đỡ RAM, mở nhanh).
// Khai báo noCompress trong module thư viện (modules/ai-vision) không luôn áp vào bước đóng gói của app, nên thêm ở
// android/app/build.gradle. File .tflite vốn khó nén nên APK gần như không to thêm.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// dung-video: noCompress tflite';

module.exports = function withNoCompressModels(config) {
  return withAppBuildGradle(config, (c) => {
    if (c.modResults.language !== 'groovy' || c.modResults.contents.includes(MARK)) return c;
    c.modResults.contents = c.modResults.contents.replace(
      /android\s*\{/,
      (m) => `${m}\n    ${MARK}\n    androidResources {\n        noCompress 'tflite'\n    }\n`,
    );
    return c;
  });
};
