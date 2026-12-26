# Khỏe Lại: bài tập phục hồi theo bệnh, mẹo dân gian (miễn phí + AdMob)

Quy tắc chung ở `/CLAUDE.md`. Thiết kế: canvas "Khỏe Lại – app bài tập phục hồi" (13 màn + Điều khoản).

## Cấu trúc

- `src/data/`: nội dung thuần, có kiểm thử ở `tests/khoe-lai.test.ts`.
  - `conditions.ts`: 164 bệnh / 17 nhóm, mức an toàn `tu` (tự tập), `bs` (cần bác sĩ đồng ý), `gs` (tập có giám sát). Thêm bệnh = thêm một dòng.
  - `exercises.ts`: kho bài dùng chung; mỗi bài có `sources`, `stopIf`. Bài dân gian `folk: true` không bao giờ tự vào lộ trình.
  - `tips.ts`: mẹo / thuốc / dân gian có nhãn bằng chứng; `NOTES` là câu lưu ý bắt buộc, sửa ở đây chứ không viết lại trong màn.
  - `sources.ts`: nguồn + `REVIEWER` (để `null` tới khi có bác sĩ / KTV PHCN duyệt; app hiện "đang chờ duyệt").
- `src/lib/program.ts`: lộ trình 4 giai đoạn, viết riêng hoặc dựng theo vùng (có bộ nhớ đệm).
- `src/figures.tsx` + `src/lib/rig.ts` + `src/data/motions.ts`: mô hình người có khớp (thân, đầu, tay, cẳng tay, bàn tay, đùi, cẳng chân, bàn chân) vẽ bằng SVG. Mỗi bài có tư thế đầu/cuối; app nội suy ~30 khung/giây, tô xanh đoạn đang vận động, mũi tên đỏ son chỉ hướng (tự sinh từ khớp đổi góc; xoay quanh trục dọc thì vẽ tay trong `extra`). Kiểm thử chặn bài thiếu chuyển động và chi xuyên sàn.

## Nguồn và trách nhiệm

- Viết lại các bước bằng lời của mình, tự vẽ hình; không chép nguyên văn, không lấy ảnh/video của người khác.
- NHS: OGL + điều khoản NHS, ghi ngày lấy. Physiopedia: CC BY-SA, cấm thu thập hàng loạt → chỉ tham khảo, liên kết.
- Thuốc: không ghi liều (kiểm thử chặn). Bài thuốc YHCT: không đăng công thức tự sắc.
- Lần đầu mở app phải tick đồng ý (`consent`, lưu phiên bản + thời điểm). Đổi nội dung chính của điều khoản → tăng `TERMS_VERSION`.

## Quảng cáo

- Banner cố định ngay trên thanh menu (`TabBarWithAd`); màn không có menu dùng `BottomAd` ở đáy.
- Không có quảng cáo ở màn Đồng ý, Điều khoản, Kiểm tra an toàn. Màn Đang tập: cách nút điều khiển 28 pt. Nội dung quảng cáo mức G.
- Chỉ khởi tạo AdMob sau khi người dùng đồng ý điều khoản.
- Mã thật (26/12/2026) ghi sẵn: App ID Android trong `app.config.js`, banner Android trong `src/ads.ts`. Biến `ADMOB_KHOE_LAI_ANDROID_APP_ID`, `EXPO_PUBLIC_ADMOB_KHOE_LAI_ANDROID_BANNER` nếu đặt sẽ ghi đè. iOS, native chưa có mã nên không hiện.

## Còn dở (ẩn hoặc chưa làm, trước khi phát hành)

- Điền ngày hiệu lực điều khoản; đăng `store/chinh-sach-rieng-tu.md` lên URL công khai.
- Chuyên gia duyệt nội dung và mức bằng chứng; luật sư xem câu chữ trách nhiệm.
- Video YouTube nhúng theo từng bài (cần chọn video và kênh đồng ý), quảng cáo xen kẽ sau buổi tập.
- Google Play (khai báo app sức khỏe); sau khi lên Play: liên kết app AdMob với trang Play, đăng app-ads.txt.

## Giữ chân người dùng (vòng review 17/12)

- Sau đồng ý: 3 bước chọn vùng đau → bệnh → giờ nhắc (`app/onboarding.tsx`), lần đầu đã thấy đúng lộ trình của mình.
- Nhắc tập 1 lần/ngày (`src/notify.ts`), chạm mở Hôm nay; bật ở onboarding hoặc Cài đặt.
- Mức đau trước (Hôm nay) và sau buổi tập (màn xong) → Tiến độ hiện "đau giảm trung bình X mức".
- Gợi ý lên giai đoạn khi đủ 5 ngày tập trọn và đau ≤ 3 (`src/lib/rules.ts`, có kiểm thử); "Chưa" thì 3 ngày sau mới gợi ý lại.
- An toàn: đau ≥ 7 hôm nay → chỉ bài nhẹ giai đoạn 1; kiểm tra dấu hiệu nặng hết hạn sau 7 ngày; bài bỏ vì tê lan có nút tập lại.
- Tập tiếp từ bài đang dở trong ngày; "Rủ người thân cùng tập" (Share của hệ thống, không thêm thư viện).
- Sự kiện `track`: consent_accepted, onboarding_completed, onboarding_condition, reminder_permission, session_finished, share_app.

## Vòng 2 (17/12)

- Hình động: lớp vận động của mỗi tư thế lắc qua lại bằng `Animated` (luồng giao diện, 0 KB); dừng khi tạm dừng / báo đau / bật Giảm chuyển động.
- "Tìm video bài này trên YouTube": mở kết quả tìm kiếm, ghi rõ video chưa được kiểm duyệt (`src/links.ts`).
- Chữ lớn khi tập (Cài đặt). "Gửi tiến độ cho bác sĩ": bản chữ qua bảng chia sẻ (`src/lib/report.ts`, có kiểm thử), không thêm thư viện PDF.
- Email liên hệ `huynhngochop@gmail.com` (như chính sách của các app khác); nút "Báo sai / yêu cầu gỡ" đã hiện.
- `store/`: chính sách riêng tư, nội dung trang Google Play.

## Vòng 3 (17/12)

- Kho bài: 56 → 117 bài (`exercises2.ts`, dạng bảng một dòng một bài), kiểm thử yêu cầu ≥ 100.
- Hình minh họa: mô hình người có khớp thay hình que; mũi tên theo hướng cử động, đổi chiều khi quay về.

## Vòng 4 (18/12): thiết kế lại

- Chữ tiêu đề Lora 700 (`@expo-google-fonts/lora`, chỉ một tệp ttf ~134 KB), nạp ở `_layout`; `src/look.tsx`: `Title`, màu và icon riêng cho 17 nhóm bệnh (`GROUP_STYLE`), `Ring`, `painColor`.
- Hình người mặc áo/quần, tay chân thuôn, bóng đổ, hình mờ tư thế đầu, vệt chấm đường đi của bàn tay/bàn chân, viền sáng đoạn đang vận động.
- Nhịp động tác "Từ từ đưa → Giữ → Về chậm → Thả lỏng" (`usePhase`), màn Đang tập hiện nhãn nhịp, tô bước đang làm, đếm lần theo nhịp, xem trước bài kế.
- Hôm nay: lời chào theo giờ, khối lộ trình có vòng tiến độ + hình bài kế, thang đau có màu, "Mẹo hôm nay" đổi mỗi ngày. Bệnh: dải màu nhóm, giai đoạn dạng tiến trình, bài đánh số.
- Mẹo: 15 → 58 mục (`tips2.ts`: tự chăm sóc, thuốc không ghi liều, dân gian có mức bằng chứng), 11 nguồn NHS mới + NICE NG226; kiểm thử: khóa `for` hợp lệ, nhóm nào cũng đủ 3 loại.

## Số đo

| Chỉ số                  | Đo gần nhất                                                             |
| ----------------------- | ----------------------------------------------------------------------- |
| Mã JS (Hermes, android) | 3,82 MB (`expo export`, 18/12/2026, vòng 4; trước 3,78 MB)              |
| APK arm64               | 26.516 KB (CI 17/12/2026, vòng 3; trước 26.480 KB); ngân sách 28.200 KB |
| Mở thử trên máy ảo      | 15 màn không văng, nút Quay lại đạt (CI 17/12/2026)                     |
