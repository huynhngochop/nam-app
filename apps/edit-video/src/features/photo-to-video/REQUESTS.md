# Phần D cần gì từ các phần khác

(Bản này nằm trong repo vì phiên phần D không ghi được vào thư mục chung của dự án.)

## Phần A (cấu hình gốc, route)

- Thư viện trong `apps/edit-video/package.json`: `expo-image-picker` (bản theo SDK 54, ~17.0.x), `@shopify/flash-list` 2.0.2, `@expo/vector-icons` (chỉ nhập Feather), `@nam/ui`. Không cần gì thêm.
- `app.json`: plugin `expo-image-picker` với `photosPermission` tiếng Việt, ví dụ "Cho phép chọn ảnh để dựng video". Không cần quyền camera.
- Route `app/photo-video.tsx`: `<PhotoToVideoScreen music={...} onCreate={(p) => lưu dự án rồi mở trình chỉnh sửa} onBack={router.back} />`, nhập từ `src/features/photo-to-video`. Nút "Video từ ảnh" ở Trang chủ mở route này.
- `@nam/ui` cần AppId cho app edit video (ThemeProvider). Màn hình dùng Screen, AppBar, Button, Chip, Chips, Segmented, Stepper, TextField, EmptyState.

## Phần B (bộ máy video)

Đã xong: hợp đồng `src/engine/types.ts` (schema 1) có đủ những gì phần D cần (dissolve, whip, zoom-fade, nền mờ, `decodeMaxPx`, độ dài nhạc, `rectToTransform`). Phần D đã chuyển sang dùng kiểu thật. Còn chờ native giải mã ảnh theo `decodeMaxPx` (inSampleSize) và xoay theo EXIF.

## Phần C (template)

- Nhạc có sẵn cần `uri` (file đã chép ra từ asset), `title`, `durationMs` và mốc nhịp `beatsMs` (hoặc `bpm`) để cắt ảnh theo nhịp.
- Áp template vào video ảnh: phần D trả ra Project thường; template ghi đè chuyển cảnh, bộ lọc, kiểu chữ sau khi dựng.
