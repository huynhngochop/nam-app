// Cấu hình động bọc quanh app.json: gắn mã ứng dụng AdMob (tài khoản của chủ app).
// Chưa có mã thật thì dùng mã thử của Google; đặt biến ADMOB_HAIR_STYLE_ANDROID_APP_ID khi đã tạo app trên AdMob.
const withAdMob = require('../../packages/ads/app-config');

module.exports = ({ config }) => withAdMob(config, 'HAIR_STYLE');
