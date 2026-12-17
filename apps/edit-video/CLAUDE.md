# Dựng Video (tên tạm): app chỉnh sửa video offline, Android trước

Quy tắc chung ở `/CLAUDE.md`. Kế hoạch MVP: tài liệu "Kế hoạch MVP app edit video offline" (Expo cho giao diện, Media3
gốc cho dựng và xuất video, không FFmpeg, ngân sách APK 35 MB). Tên app chưa chốt; không dùng tên, logo hay màu của
CapCut.

## Bốn phần, mỗi phần một chủ

| Phần           | Thư mục                                                                                                                                                                      | Việc                                                                                |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| A giao diện    | `app/`, `src/ui`, `src/editor`, `src/store`, `src/i18n`, `src/templates-fonts.ts`, cấu hình gốc (`package.json`, `app.json`, `app.config.js`, `eas.json`, CI, ngân sách APK) | Màn hình, timeline, xem trước, xuất, quảng cáo                                      |
| B bộ máy video | `modules/video-engine`, `src/engine`                                                                                                                                         | Hợp đồng `Project` (`src/engine/types.ts`, `CONTRACT.md`), Media3 xem trước và xuất |
| C mẫu          | `src/templates`, `assets/templates`, `tools/template-gen`                                                                                                                    | Hơn 200 nghìn mẫu (mẫu tay + bộ sinh), tìm kiếm, `applyTemplate`                    |
| D video từ ảnh | `src/features/photo-to-video`                                                                                                                                                | Màn chọn ảnh, dựng dự án; route `app/photo-video.tsx` do A gắn                      |

Muốn phần khác đổi gì: ghi vào `REQUESTS.md` trong thư mục của phần đó, không sửa hộ.

## Dữ liệu

- Dự án lưu đúng kiểu `Project` của bộ máy (JSON, schema 1). Phần riêng của giao diện nằm ở `project.meta`
  (`ProjectMeta` trong `src/editor/model.ts`): mẫu đã dùng, độ dài file gốc để giới hạn kéo cắt, tên bài nhạc.
- Mọi thao tác chỉnh sửa là hàm thuần trong `src/editor/ops.ts` (dựa trên `src/engine/timeline.ts`), trả về chính dự án
  cũ khi không đổi gì, có kiểm thử ở `tests/edit-video-shell.test.ts`. Hoàn tác/làm lại ở `src/editor/history.ts`.
- File người dùng chọn được chuyển từ bộ nhớ tạm vào `document/media` (`persistProjectMedia`) để không mất khi máy dọn
  cache.

## Hiệu năng

- Mẫu: không nạp lúc mở app. Chỉ mục tìm kiếm dựng sau màn đầu (`warmTemplatesLater`), lưới tải 40 mã mỗi trang bằng
  FlashList, ô xem trước vẽ từ màu và chữ của mẫu (không dựng video, không ảnh mẫu).
- Phông của mẫu: 12 file TTF (khoảng 2,2 MB, mỗi gói đúng một file) chỉ copy ra máy khi áp mẫu (`prepareFonts`).
- Xem trước: bộ máy chỉ nạp lại dự án sau 150 ms không sửa; kéo timeline thì tua có giới hạn tần suất.
- Máy yếu (`lowEnd`) mặc định xuất 720p.

## Quảng cáo

- Banner cố định ngay trên thanh menu ở ba tab (`TabBarWithAd`); màn không có menu dùng `BottomAd` ở đáy (Cài đặt,
  Giấy phép, Chi tiết mẫu).
- Không có quảng cáo ở màn Chỉnh sửa, Xuất video và Video từ ảnh (màn làm việc toàn màn hình, theo kế hoạch).
- Mã thật: `ADMOB_EDIT_VIDEO_ANDROID_APP_ID`, `EXPO_PUBLIC_ADMOB_EDIT_VIDEO_ANDROID_BANNER`.

## Còn dở

- Bộ máy gốc (phần B): khi chưa có, xem trước hiện khung tĩnh và màn xuất báo chưa sẵn sàng.
- Nhạc có sẵn: kho chưa có bài nào có giấy phép đóng gói; người dùng chọn nhạc trong máy.
- Tên app, biểu tượng thật, giá gói bỏ quảng cáo (`PRICE_*` để trống).

## Số đo APK

| Ngày | Bản | Dung lượng | Ghi chú                        |
| ---- | --- | ---------- | ------------------------------ |
|      |     |            | Điền sau lần build CI đầu tiên |
