# Tabside

App Android viết bằng Kotlin thuần. Mũi tên nhỏ ở mép màn hình mở danh sách app gần đây; bấm X hoặc kéo qua phải là đóng.
Miễn phí, có một quảng cáo nhỏ cố định ở đáy, 10 ngôn ngữ. Nằm ngoài npm workspaces nên không ảnh hưởng tới các app trong `apps/`.

## Cách hoạt động

| Phần                  | File                                          | Ghi chú                                                                           |
| --------------------- | --------------------------------------------- | --------------------------------------------------------------------------------- |
| Mũi tên               | `HandleService.kt`, `HandleView.kt`           | Cửa sổ nổi, không chứa quảng cáo. Chạm để mở, kéo dọc để đổi chỗ                  |
| Danh sách             | `RecentApps.kt`, `RecentOrder.kt`             | App mở trong 24 giờ qua, lấy từ quyền xem app đã dùng                             |
| Sidebar               | `SidebarActivity.kt`, `SidebarPanel.kt`       | Là một màn hình thật của app để quảng cáo nằm đúng chính sách                     |
| Đóng app              | `CloserService.kt`, `RecentsScreen.kt`        | Mở màn hình Gần đây, tìm thẻ theo tên app rồi bấm đóng; không được thì vuốt       |
| Gom lượt đóng         | `CloseQueue.kt`                               | Đóng nhiều app liên tiếp chỉ mở màn hình Gần đây một lần, rồi mở lại sidebar      |
| Các trang             | `MainActivity.kt`, `Pages.kt`, `AppPicker.kt` | Hướng dẫn lần đầu, trang chính, app ghim, giữ lại, ẩn mũi tên, màu, ngôn ngữ      |
| Màn dùng thử          | `Demo.kt`                                     | Cùng `SidebarPanel` với app giả, dùng cả cho ô xem trước ở trang Giao diện        |
| Màu và cách dựng      | `Look.kt`, `Ui.kt`                            | View có sẵn của Android, không thêm thư viện giao diện                            |
| Quảng cáo             | `Ads.kt`                                      | AdMob và hỏi đồng ý (UMP). Khởi động sau khi màn đã hiện, dùng lại banner 60 giây |
| Giữ mũi tên luôn chạy | `KeepAlive.kt`, `BootReceiver.kt`             | Biết khi máy tự tắt mũi tên và nhắc một lần                                       |
| Báo cáo thử           | `Report.kt`                                   | Chỉ có trong bản cài thử, bản Google Play không ghi gì                            |

Không bật Trợ năng thì X chỉ ẩn app khỏi danh sách. Giữ lâu một app để giữ lại, ghim, ẩn hoặc mở trang thông tin.

## Thêm hoặc sửa

- **Màu mới:** thêm một dòng vào `Tone` trong `Look.kt` và tên màu vào các `strings.xml`.
- **Ngôn ngữ mới:** thêm `res/values-<mã>/strings.xml`, một dòng trong `Lang.kt`, `res/xml/locales.xml` và `localeFilters`.
- **Hãng máy đóng app không được:** xin báo cáo từ bản cài thử, chép cây phần tử vào `RecentsScreenTest.kt`, rồi sửa `RecentsScreen.kt` cho test đạt.
- **Quyền mới:** thêm vào `ci/allowed-permissions`, nếu không CI sẽ báo lỗi.

## Build

Mỗi lần push vào `native/tabside`, `.github/workflows/tabside.yml` chạy test, lint, build bản cài thử và bản phát hành, rồi bấm thử toàn bộ app trên máy ảo Android 10, 14 và 16 (`ci/smoke.sh`).
APK và ảnh chụp nằm ở nhánh `tabside-ci`. Dung lượng tối đa ghi ở `ci/size-budget-kb`.

Trên máy có Android SDK: `./gradlew testPreviewUnitTest assemblePreview`.

APK cài thử ký bằng khoá tạm, mỗi lần build một khoá khác: gỡ bản thử cũ trước khi cài bản mới. Bản này dùng quảng cáo thử của Google.
Repo này công khai nên không để bất kỳ khoá ký hay mật khẩu nào ở đây.

## Phát hành

Xem [`store/PHAT-HANH.md`](store/PHAT-HANH.md).
