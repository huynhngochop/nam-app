# Phần D cần gì từ các phần khác

(Bản này nằm trong repo vì phiên phần D không ghi được vào thư mục chung của dự án.)

## Phần A (cấu hình gốc, route)

- Thư viện trong `apps/edit-video/package.json`: `expo-image-picker` (bản theo SDK 54, ~17.0.x), `@shopify/flash-list` 2.0.2, `@expo/vector-icons` (chỉ nhập Feather), `@nam/ui`. Không cần gì thêm.
- `app.json`: plugin `expo-image-picker` với `photosPermission` tiếng Việt, ví dụ "Cho phép chọn ảnh để dựng video". Không cần quyền camera.
- Route `app/photo-video.tsx`: `<PhotoToVideoScreen music={...} onCreate={(p) => lưu dự án rồi mở trình chỉnh sửa} onBack={router.back} />`, nhập từ `src/features/photo-to-video`. Nút "Video từ ảnh" ở Trang chủ mở route này.
- `@nam/ui` cần AppId cho app edit video (ThemeProvider). Màn hình dùng Screen, AppBar, Button, Chip, Chips, Segmented, Stepper, TextField, EmptyState.

## Phần B (bộ máy video)

Kiểu tạm ở `engineTypes.ts`. Khi có `src/engine/types.ts`, phần D chuyển sang dùng kiểu đó. Các trường phần D cần:

- Clip ảnh: `src {uri, width, height, decodeMaxPx}`, `startMs`, `durationMs`, `transform: {t: 0..1, rect: {x,y,w,h} chuẩn hoá theo ảnh gốc, easing}[]` (2 mốc, nội suy giữa), `background: 'none' | 'blur'` (rect vượt 0..1 thì phủ nền mờ của chính ảnh), `transitionIn {type, durationMs}` nằm giữa điểm cắt, không làm dài video.
- `decodeMaxPx`: giải mã ảnh bằng inSampleSize để cạnh dài không quá giá trị này (đỡ tốn bộ nhớ trên máy yếu), và xoay theo EXIF.
- Chữ: `text, startMs, durationMs, stylePreset, position 'top'|'center'|'bottom', animIn, animOut`.
- Nhạc: `src {assetId|uri}, startMs, durationMs, sourceStartMs, volume, fadeInMs, fadeOutMs, loop`.
- Mã chuyển cảnh phần D đang dùng: fade, dissolve, blur, zoomFade, slideLeft, slideUp, zoomIn, whip, flash, spin. Cần danh sách thật để khớp.

## Phần C (template)

- Nhạc có sẵn cần `assetId, title, durationMs` và mốc nhịp `beatsMs` (hoặc `bpm`) để cắt ảnh theo nhịp.
- Áp template vào video ảnh: phần D trả ra Project thường; template ghi đè chuyển cảnh, bộ lọc, kiểu chữ sau khi dựng.
