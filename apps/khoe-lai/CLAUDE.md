# Khỏe Lại: bài tập phục hồi theo bệnh, mẹo dân gian (miễn phí + AdMob)

Quy tắc chung ở `/CLAUDE.md`. Thiết kế: canvas "Khỏe Lại – app bài tập phục hồi" (13 màn + Điều khoản).

## Cấu trúc

- `src/data/`: nội dung thuần, có kiểm thử ở `tests/khoe-lai.test.ts`.
  - `conditions.ts`: 164 bệnh / 17 nhóm, mức an toàn `tu` (tự tập), `bs` (cần bác sĩ đồng ý), `gs` (tập có giám sát). Thêm bệnh = thêm một dòng.
  - `exercises.ts`: kho bài dùng chung; mỗi bài có `sources`, `stopIf`. Bài dân gian `folk: true` không bao giờ tự vào lộ trình.
  - `tips.ts`: mẹo / thuốc / dân gian có nhãn bằng chứng; `NOTES` là câu lưu ý bắt buộc, sửa ở đây chứ không viết lại trong màn.
  - `sources.ts`: nguồn + `REVIEWER` (để `null` tới khi có bác sĩ / KTV PHCN duyệt; app hiện "đang chờ duyệt").
- `src/lib/program.ts`: lộ trình 4 giai đoạn, viết riêng hoặc dựng theo vùng (có bộ nhớ đệm).
- `src/figures.tsx`: hình tư thế vẽ bằng SVG (không ảnh).

## Nguồn và trách nhiệm

- Viết lại các bước bằng lời của mình, tự vẽ hình; không chép nguyên văn, không lấy ảnh/video của người khác.
- NHS: OGL + điều khoản NHS, ghi ngày lấy. Physiopedia: CC BY-SA, cấm thu thập hàng loạt → chỉ tham khảo, liên kết.
- Thuốc: không ghi liều (kiểm thử chặn). Bài thuốc YHCT: không đăng công thức tự sắc.
- Lần đầu mở app phải tick đồng ý (`consent`, lưu phiên bản + thời điểm). Đổi nội dung chính của điều khoản → tăng `TERMS_VERSION`.

## Quảng cáo

- Banner cố định ngay trên thanh menu (`TabBarWithAd`); màn không có menu dùng `BottomAd` ở đáy.
- Không có quảng cáo ở màn Đồng ý, Điều khoản, Kiểm tra an toàn. Màn Đang tập: cách nút điều khiển 28 pt. Nội dung quảng cáo mức G.
- Chỉ khởi tạo AdMob sau khi người dùng đồng ý điều khoản.
- Mã thật: biến `ADMOB_KHOE_LAI_ANDROID_APP_ID`, `EXPO_PUBLIC_ADMOB_KHOE_LAI_ANDROID_BANNER`; chưa đặt thì bản phát hành không hiện quảng cáo.

## Còn dở (ẩn hoặc chưa làm, trước khi phát hành)

- Điền `[EMAIL LIÊN HỆ]`, ngày hiệu lực điều khoản; nút "Báo sai / yêu cầu gỡ" ẩn tới khi có email.
- Chuyên gia duyệt nội dung và mức bằng chứng; luật sư xem câu chữ trách nhiệm.
- Hình động (Lottie), video YouTube nhúng, nhắc tập hằng ngày, xuất PDF cho bác sĩ, quảng cáo xen kẽ sau buổi tập.
- Tạo app trên AdMob và Google Play (khai báo app sức khỏe).

## Số đo

| Chỉ số                  | Đo gần nhất                                         |
| ----------------------- | --------------------------------------------------- |
| Mã JS (Hermes, android) | 3,49 MB (`expo export`, 17/12/2026)                 |
| APK arm64               | 26.120 KB (CI 17/12/2026); ngân sách 28.200 KB      |
| Mở thử trên máy ảo      | 14 màn không văng, nút Quay lại đạt (CI 17/12/2026) |
