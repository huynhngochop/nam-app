# Phần B (bộ máy video) cần phần A làm

1. `apps/edit-video/package.json`: thêm `"video-engine": "file:./modules/video-engine"` vào `dependencies`
   (Expo tự liên kết module trong `modules/`, dòng này cho chắc như Hẹn Đẹp và Ví Gọn đang làm).
   Cần sẵn `expo-modules-core` (đi kèm `expo`) và `react-native`.
2. `.github/workflows/android-native.yml`: thêm `edit-video` vào `matrix.app` để CI build module native và đo APK.
3. `.github/apk-budget.json`: thêm `"edit-video": 35000` (ngân sách MVP 35 MB theo kế hoạch; đặt lại bằng số đo thật + 8%).
4. `app.json`: `minSdkVersion` để mặc định của Expo SDK 54 (24) là đủ; Media3 cần 23.
5. Màn hình chỉnh sửa: gọi `preview.release()` khi rời màn hình, và `preview.pause()` trước khi `exportVideo()`.

Module tự đóng gói, không đụng cấu hình gốc nào khác. Kích thước thêm ước tính: Media3 transformer + exoplayer

- effect sau R8 khoảng 1,5–2,5 MB (số đo thật ghi vào PR khi CI build được).
