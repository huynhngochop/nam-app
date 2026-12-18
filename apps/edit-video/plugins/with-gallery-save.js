// Config plugin của Dựng Video: lưu video vào thư viện ảnh mà không xin quyền đọc ảnh/video.
// - Android 10+: GallerySaver (modules/video-engine) thêm file qua MediaStore, không cần quyền nào.
// - Android 9 trở xuống: cần WRITE_EXTERNAL_STORAGE. Vài thư viện (expo-image-picker, expo-file-system) khai báo quyền
//   này cho mọi bản Android; ở đây thay bằng một dòng có maxSdkVersion=28 để máy mới không bị xin quyền thừa.
// Quyền READ_MEDIA_* và READ_EXTERNAL_STORAGE bị chặn ở app.json (android.blockedPermissions); CI kiểm lại trên APK thật
// (.github/scripts/check-permissions.sh).
const { withAndroidManifest } = require('expo/config-plugins');

const WRITE = 'android.permission.WRITE_EXTERNAL_STORAGE';

module.exports = function withGallerySave(config) {
  return withAndroidManifest(config, (c) => {
    const manifest = c.modResults.manifest;
    manifest.$ = manifest.$ || {};
    manifest.$['xmlns:tools'] = manifest.$['xmlns:tools'] || 'http://schemas.android.com/tools';
    const list = (manifest['uses-permission'] || []).filter((p) => p.$?.['android:name'] !== WRITE);
    list.push({ $: { 'android:name': WRITE, 'android:maxSdkVersion': '28', 'tools:node': 'replace' } });
    manifest['uses-permission'] = list;
    return c;
  });
};
