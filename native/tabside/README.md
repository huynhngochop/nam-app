# Tabside (bản thử)

App Android viết bằng Kotlin thuần. Mũi tên nhỏ ở mép màn hình mở danh sách app gần đây; bấm X hoặc kéo qua phải là đóng.
Bản này dùng để trả lời hai câu hỏi trên máy thật:

1. Đóng app qua Trợ năng có ổn định trên Samsung, Oppo, Xiaomi, Pixel không?
2. App ngân hàng có phản đối khi Trợ năng đang bật không?

Tabside nằm ngoài npm workspaces nên không ảnh hưởng tới các app trong `apps/`.

## Cách hoạt động

| Phần          | File                                   | Ghi chú                                                                      |
| ------------- | -------------------------------------- | ---------------------------------------------------------------------------- |
| Mũi tên       | `HandleService.kt`                     | Cửa sổ nổi, không chứa quảng cáo. Chạm để mở, kéo dọc để đổi chỗ             |
| Danh sách     | `RecentApps.kt`, `RecentOrder.kt`      | App mở trong 24 giờ qua, lấy từ quyền xem app đã dùng                        |
| Sidebar       | `SidebarActivity.kt`, `SwipeRow.kt`    | Là một màn hình thật của app để sau này đặt quảng cáo đúng chính sách        |
| Đóng app      | `CloserService.kt`, `RecentsScreen.kt` | Mở màn hình Gần đây, tìm thẻ theo tên app rồi bấm đóng; không được thì vuốt  |
| Gom lượt đóng | `CloseQueue.kt`                        | Đóng nhiều app liên tiếp chỉ mở màn hình Gần đây một lần, rồi mở lại sidebar |
| Báo cáo thử   | `Report.kt`                            | Kết quả từng lần đóng, chỉ gửi khi bấm Chia sẻ                               |

Không bật Trợ năng thì X chỉ ẩn app khỏi danh sách. Giữ lâu một app để đánh dấu "luôn giữ lại".

## Build

Mỗi lần push vào `native/tabside`, `.github/workflows/tabside.yml` chạy test, lint, build APK và bấm thử trên máy ảo
(`ci/smoke.sh`). APK nằm trong mục Artifacts, tên `tabside-apk`. Dung lượng tối đa ghi ở `ci/size-budget-kb`.

Trên máy có Android SDK: `./gradlew testPreviewUnitTest assemblePreview`.

APK thử được ký bằng khoá tạm, mỗi lần build một khoá khác: gỡ bản thử cũ trước khi cài bản mới. Repo này công khai nên không để bất kỳ khoá ký nào ở đây.

## Chưa có trong bản thử

- AdMob: chỗ quảng cáo đang là ô trống. Thêm AdMob sẽ cần quyền mạng, tăng dung lượng, và phải sửa câu "không có quyền dùng mạng".
- App ghim, giao diện màu, hướng dẫn lần đầu và 10 ngôn ngữ (hiện có tiếng Anh và tiếng Việt).
