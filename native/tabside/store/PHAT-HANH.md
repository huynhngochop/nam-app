# Đưa Tabside lên Google Play

Phần mã đã sẵn sàng. Các bước dưới đây cần tài khoản của chủ app nên máy không tự làm được.

## 1. Khoá ký (một lần)

Chạy trên máy của bạn, không chạy trên GitHub và không gửi file này cho ai:

```bash
keytool -genkeypair -v -keystore tabside-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 tabside-upload.jks > tabside-upload.txt   # macOS: base64 -i tabside-upload.jks -o tabside-upload.txt
```

Cất `tabside-upload.jks` và mật khẩu ở nơi an toàn. Mất khoá này vẫn xin Google cấp lại được, vì khoá phát hành thật do Google Play giữ (Play App Signing).

## 2. AdMob

1. Tạo app Android tên Tabside trong AdMob.
2. Tạo hai đơn vị quảng cáo **Banner**: `Sidebar` và `Man hinh`.
3. Đơn vị `Sidebar`: đặt làm mới tự động **60 giây** hoặc tắt. Sidebar mở rất ngắn, làm mới nhanh hơn không có lợi.
4. Mục Quyền riêng tư và thông báo: bật thông báo GDPR và thông báo cho các bang của Mỹ. App đã có sẵn chỗ hiện.

## 3. GitHub Secrets

Vào Settings → Secrets and variables → Actions của repo `nam-app`:

| Tên                         | Giá trị                                             |
| --------------------------- | --------------------------------------------------- |
| `TABSIDE_KEYSTORE_BASE64`   | nội dung `tabside-upload.txt`                       |
| `TABSIDE_KEYSTORE_PASSWORD` | mật khẩu của file khoá                              |
| `TABSIDE_KEY_ALIAS`         | `upload`                                            |
| `TABSIDE_KEY_PASSWORD`      | mật khẩu của khoá, bỏ trống nếu giống mật khẩu file |
| `TABSIDE_ADMOB_APP`         | mã ứng dụng, dạng `ca-app-pub-…~…`                  |
| `TABSIDE_ADMOB_SIDEBAR`     | mã banner `Sidebar`, dạng `ca-app-pub-…/…`          |
| `TABSIDE_ADMOB_SCREEN`      | mã banner `Man hinh`, dạng `ca-app-pub-…/…`         |

Rồi chạy **Actions → Tabside: bản phát hành**. File `app-release.aab` nằm trong Artifacts `tabside-aab`.

## 4. Play Console

- **Trang cửa hàng:** tên, mô tả ngắn, mô tả đầy đủ bằng 10 ngôn ngữ ở [`listing.md`](listing.md). Icon, ảnh bìa và ảnh chụp ở `images/`.
- **Chính sách riêng tư:** `https://huynhngochop.github.io/nam-app/tabside/`. Trang này chỉ có sau khi nhánh được gộp vào `main`.
- **Danh mục:** Công cụ. **Có quảng cáo:** Có. **Đối tượng:** từ 18 tuổi, không chọn nhóm trẻ em.
- **Mã quảng cáo (Advertising ID):** có dùng, mục đích quảng cáo.

### An toàn dữ liệu

| Dữ liệu                             | Thu thập  | Chia sẻ | Mục đích             | Ai thu thập |
| ----------------------------------- | --------- | ------- | -------------------- | ----------- |
| Mã thiết bị hoặc mã khác            | Có        | Có      | Quảng cáo            | AdMob       |
| Lượt tương tác trong app            | Có        | Có      | Quảng cáo            | AdMob       |
| Vị trí gần đúng (suy từ địa chỉ IP) | Có        | Có      | Quảng cáo            | AdMob       |
| Chẩn đoán                           | Có        | Có      | Quảng cáo, phân tích | AdMob       |
| App đã cài, app đã mở               | **Không** | Không   | Chỉ xử lý trên máy   |             |

Dữ liệu được mã hoá khi truyền. Người dùng xoá mã quảng cáo trong cài đặt của máy.

### Khai báo Trợ năng (Accessibility API)

- Là công cụ cho người khuyết tật: **Không**.
- Mục đích: **Chức năng của app**.
- Dữ liệu cá nhân hoặc nhạy cảm qua API này: **không thu thập, không chia sẻ**.
- Mô tả (dán tiếng Anh):

> Tabside shows recently opened apps in a sidebar. When the user taps the close button or swipes an app away in that sidebar, the Accessibility service opens the system Recent apps screen and performs the close action on that app's card, then returns. It runs only right after that user action. It reads app names and buttons on the Recent apps screen to find the right card; nothing is stored or transmitted. Android has no public API for closing another app's task, so there is no alternative. The feature is optional: without it, users can still view and switch apps.

- **Video:** quay trên máy thật, tải lên YouTube (không công khai), theo đúng thứ tự:
  1. Mở Tabside.
  2. Quyền → Trợ năng: màn giải thích, cuộn chậm cho thấy hết chữ.
  3. Bấm **Để sau**, rồi mở lại màn giải thích.
  4. Bấm **Đồng ý**, bật Trợ năng trong cài đặt.
  5. Mở sidebar, đóng một app bằng X, một app bằng kéo, rồi Đóng tất cả.

### Dịch vụ chạy nền (Foreground service, loại special use)

> A small arrow stays at the edge of the screen so the user can open the recent apps sidebar from any app. The user turns it on and off in the app. If it were deferred or stopped, the arrow would disappear while the user still needs it.

### Thử kín

Tài khoản cá nhân tạo sau tháng 11/2023 phải chạy thử kín với ít nhất 12 người trong 14 ngày trước khi phát hành.

## 5. Trước khi nộp

- [ ] Đã thử đóng app trên máy thật: Samsung, Xiaomi, Oppo hoặc Vivo, Pixel.
- [ ] Đã mở app ngân hàng khi Trợ năng đang bật.
- [ ] Người bản ngữ đã đọc lại các bản dịch, ít nhất tiếng Anh, Tây Ban Nha và Bồ Đào Nha.
- [ ] `android:versionName` trong `app/build.gradle.kts` đúng với bản sắp phát hành.
