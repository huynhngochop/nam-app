# Phần C (template) cần gì từ các phần khác

(Nằm trong repo vì thư mục chung của dự án không ghi được.)

## Phần A (cấu hình gốc, giao diện)

- Thư viện trong `apps/edit-video/package.json`: 12 gói font, bản 0.4.x như các app khác trong repo. Chỉ
  `require` đúng một file `.ttf` mỗi gói (đường dẫn ở cột `file` của `FONTS`), không nhập gói gốc (ESLint chặn).
  Tổng khoảng 1,8 MB TTF, chừng 1 MB trong APK.
  `@expo-google-fonts/be-vietnam-pro`, `montserrat`, `lexend`, `nunito`, `oswald`, `anton`, `playfair-display`,
  `lobster`, `dancing-script`, `pacifico`, `patrick-hand`, `bungee`.
- Một file `src/templates-fonts.ts` (phần A giữ, vì nó kéo font vào APK): bảng `mã font → require(file)`, và hàm
  `resolveFont(id)` copy file ra máy bằng `expo-asset` (`Asset.fromModule(...).downloadAsync()`, lấy `localUri`) rồi
  truyền vào `applyTemplate(..., { resolveFont })`. Nạp font lúc áp template, không nạp lúc mở app.
- Màn lưới template: gọi `warmTemplateIndex()` trong `InteractionManager.runAfterInteractions` sau màn đầu; lưới
  dùng FlashList với `templateCard(id)`; lọc bằng `listTemplates` theo trang (40 mã/trang).
- Ô xem trước: vẽ từ `templateCard` (màu nền, chữ tiêu đề theo font, số ô) thay vì video, không cần ảnh mẫu.

## Phần B (bộ máy video)

- Không cần thêm gì. Nếu bộ máy thêm chuyển cảnh, hiệu ứng chữ hoặc bộ lọc gốc, báo để phần C đổi cột `engine`.

## Phần D (video từ ảnh)

- Dùng `restyleProject(project, getTemplate(id))` để khoác kiểu template lên video ảnh, và `suggestForMedia({ count })`
  để gợi ý mẫu theo số ảnh.
- Nhạc: kho chưa đóng bài nào vì chưa có bài có giấy phép đóng gói. Kiểu `MusicTrack` đã có (`name`, `mood`, `bpm`,
  `durationMs`, `asset`, `license`); khi có nhạc sẽ thêm vào `MUSIC` và `assets/templates/licenses.json`.
