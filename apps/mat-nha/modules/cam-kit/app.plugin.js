// Plugin cấu hình của module cam-kit: cho phép xem nổi (picture-in-picture) ở MainActivity.
// Thêm các configChanges để Activity không bị tạo lại khi vào/ra cửa sổ nổi (video không bị ngắt).
const { withAndroidManifest } = require('expo/config-plugins');

const NEED = ['screenSize', 'smallestScreenSize', 'screenLayout', 'orientation'];

module.exports = function withCamKit(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    const main = app?.activity?.find((a) => a.$['android:name'] === '.MainActivity');
    if (main) {
      main.$['android:supportsPictureInPicture'] = 'true';
      main.$['android:resizeableActivity'] = 'true';
      const have = (main.$['android:configChanges'] || '').split('|').filter(Boolean);
      for (const c of NEED) if (!have.includes(c)) have.push(c);
      main.$['android:configChanges'] = have.join('|');
    }
    return cfg;
  });
};
