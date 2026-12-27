# Ghi chú điền mục "An toàn dữ liệu" (Data safety) trên Google Play

Dựa trên cách app đang chạy (bản có Google AdMob, không có máy chủ riêng, không tài khoản). Người điền và nộp form là
chủ app; đối chiếu lại với hướng dẫn mới nhất của Google cho AdMob trước khi nộp:
https://developers.google.com/admob/android/privacy/play-data-disclosure

Nếu sau này thêm máy chủ, thống kê hay báo lỗi (Firebase, Sentry…), phải cập nhật cả file này, chính sách quyền riêng tư
(`src/legal/privacy.ts`) và form trên Play.

## Câu hỏi chung

| Câu hỏi                                                | Trả lời gợi ý                                                                                       |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| App có thu thập hoặc chia sẻ dữ liệu người dùng không? | Có (do SDK Google AdMob)                                                                            |
| Mọi dữ liệu thu thập có được mã hoá khi truyền không?  | Có (AdMob dùng HTTPS)                                                                               |
| Người dùng có cách yêu cầu xoá dữ liệu không?          | App không lưu dữ liệu trên máy chủ. Ghi: dữ liệu nằm trên máy, xoá bằng cách xoá dự án hoặc gỡ app. |
| Link chính sách quyền riêng tư                         | Đăng `legal/privacy-policy.md` lên một trang web công khai rồi dán link                             |

## Loại dữ liệu (theo hướng dẫn của Google cho AdMob)

| Loại dữ liệu                                       | Thu thập | Chia sẻ | Mục đích                                           | Bắt buộc hay tuỳ chọn |
| -------------------------------------------------- | -------- | ------- | -------------------------------------------------- | --------------------- |
| Mã thiết bị hoặc mã khác (Advertising ID)          | Có       | Có      | Quảng cáo hoặc tiếp thị, Phân tích, Chống gian lận | Bắt buộc              |
| Vị trí gần đúng (suy ra từ IP)                     | Có       | Có      | Quảng cáo hoặc tiếp thị, Phân tích, Chống gian lận | Bắt buộc              |
| Hoạt động trong app: tương tác với quảng cáo       | Có       | Có      | Quảng cáo hoặc tiếp thị, Phân tích                 | Bắt buộc              |
| Thông tin và hiệu năng app: nhật ký lỗi, chẩn đoán | Có       | Có      | Phân tích, Chống gian lận                          | Bắt buộc              |

Không khai: ảnh và video, file âm thanh, bản ghi giọng nói, tên, email, danh bạ, vị trí chính xác, tin nhắn. Ảnh, video,
nhạc người dùng chọn và giọng thu lồng tiếng chỉ được xử lý trên máy, không rời khỏi máy (Google định nghĩa "thu thập"
là truyền ra khỏi máy).

## Các mục khác trong Play Console

- **Quyền ảnh và video:** APK không còn READ_MEDIA_IMAGES / READ_MEDIA_VIDEO (CI kiểm ở mọi PR), nên không phải điền
  form khai báo quyền ảnh và video.
- **Micro (RECORD_AUDIO):** chỉ xin lúc người dùng bấm Thu ở mục Thu giọng lồng tiếng (từ 25/12/2026). Bản thu ở
  lại trên máy nên không khai trong Data safety; chính sách quyền riêng tư đã ghi rõ.
- **Advertising ID:** chọn "Có, app dùng Advertising ID", mục đích "Quảng cáo hoặc tiếp thị" và "Phân tích". SDK AdMob tự
  thêm quyền `com.google.android.gms.permission.AD_ID`.
- **Đối tượng và nội dung:** độ tuổi mục tiêu 13 tuổi trở lên, không tham gia chương trình Gia đình (Families). App đặt
  quảng cáo ở mức nội dung G.
- **Quảng cáo:** chọn "Có, app có quảng cáo".
- **Đồng ý quảng cáo (EU, Anh, Thụy Sĩ):** app dùng UMP của Google. Cần tạo và xuất bản thông báo GDPR trong AdMob
  (Quyền riêng tư và nhắn tin) thì bảng hỏi mới hiện cho người dùng ở các nơi đó.
