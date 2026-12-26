// Cấu hình động bọc quanh app.json: gắn mã ứng dụng AdMob (tài khoản của chủ app).
// Mã ứng dụng AdMob thật (không bí mật, nằm trong bản cài); biến ADMOB_KHOE_LAI_ANDROID_APP_ID nếu đặt sẽ ghi đè.
const withAdMob = require('../../packages/ads/app-config');

module.exports = ({ config }) => withAdMob(config, 'KHOE_LAI', { android: 'ca-app-pub-3572139488685748~3700807240' });
