# Thước đo "giống CapCut 99%" và chạy offline

Không có phép đo "99% giống CapCut" theo nghĩa đen, nên thước đo ở đây là **danh sách mục** lấy từ tính năng và luồng
của CapCut bản điện thoại. "99%" = số mục đạt / số mục trong phạm vi. Mỗi mục có tiêu chí đạt và cách kiểm. Không dùng
tên, logo, màu hay mẫu của CapCut (xem `CLAUDE.md` của app).

## Phạm vi

- **Trong phạm vi:** mọi thứ chạy trên máy, không cần mạng.
- **Ngoài phạm vi vì cần máy chủ hoặc bản quyền** (thay bằng bản offline ở cột "Thay thế"): kho nhạc có bản quyền
  thương mại, kho mẫu do cộng đồng đăng lên máy chủ, tài khoản và đồng bộ đám mây, AI tạo hình từ lệnh chữ, hiệu ứng
  và nhãn dán tải từ cửa hàng.
- Mục phụ thuộc phần cứng (HEVC, 2K) chỉ tính đạt khi máy thử có phần cứng đó; máy không có thì app phải ẩn hoặc hạ
  mức, không văng.

## Cách kiểm (ba lớp, đều chạy trên bản release)

1. **Test đơn vị** (`npm test`): hàm thuần (`ops`, `timeline`, mẫu, thư viện nhạc). Mục mới phải có test.
2. **Máy ảo trên CI** (`edit-video-e2e.yml`, Maestro, bản release x86_64): bấm đúng luồng, chụp màn, đọc logcat. Mục
   nhìn thấy được phải có luồng hoặc bước chụp màn.
3. **Kiểm tra pixel** (script trong `tools/qc`): xuất video thật trên máy ảo rồi dùng `ffprobe`/`ffmpeg` đo: độ dài,
   độ phân giải, có tiếng, khung đầu và cuối đúng nội dung (ví dụ video đảo ngược có khung đầu = khung cuối gốc).
4. **Offline:** chạy toàn bộ luồng với máy ảo tắt mạng (`adb shell svc wifi disable; svc data disable`), kết quả giống
   khi có mạng. Mục nào gọi mạng thì không đạt.

Trạng thái: ✅ đã đạt (có test hoặc e2e), 🟡 có nhưng chưa đủ tiêu chí, ❌ chưa có.

## A. Dự án và nhập liệu

| #   | Mục                                                   | Tiêu chí đạt                                             | TT                                                                                           |
| --- | ----------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| A1  | Chọn nhiều video và ảnh cùng lúc từ bộ chọn hệ thống  | Chọn 5 tệp, đủ 5 clip theo thứ tự chọn                   | ✅                                                                                           |
| A2  | Danh sách dự án: mở, đổi tên, nhân đôi, xoá           | Mỗi thao tác có e2e hoặc test                            | ✅ e2e 18: nhân bản, đổi tên, xoá trong tab Dự án                                            |
| A3  | Tự lưu, mở lại đúng chỗ sau khi app bị tắt            | Giết app giữa chừng, mở lại không mất sửa đổi quá 2 giây | ✅ e2e 18: thêm keyframe, tắt hẳn app sau 3 giây, mở lại còn dự án và keyframe               |
| A4  | Tỉ lệ 9:16, 16:9, 1:1, 4:5, 3:4, 4:3, nền màu hoặc mờ | Đổi tỉ lệ cập nhật xem trước và xuất đúng tỉ lệ          | ✅                                                                                           |
| A5  | Phục hồi khi tệp gốc bị xoá hoặc di chuyển            | Báo rõ clip lỗi, cho thay thế, không văng                | 🟡 đợt 5: báo đầu màn sửa, tô đỏ đoạn, Thay file, Bỏ lớp mất file, chặn xuất; test, chưa e2e |

## B. Timeline và cắt ghép

| #   | Mục                                                        | Tiêu chí đạt                                                | TT                                                                                                 |
| --- | ---------------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| B1  | Tách, cắt đầu/cuối, xoá, nhân đôi, kéo đổi thứ tự          | Test `ops` + e2e                                            | ✅                                                                                                 |
| B2  | Hoàn tác / làm lại nhiều bước                              | 50 bước, không lệch trạng thái                              | ✅                                                                                                 |
| B3  | Phóng to/thu nhỏ timeline, ảnh thu nhỏ khung, sóng âm      | Cử chỉ chụm; thumbnail và waveform hiện đủ                  | ✅ e2e 26: chụm hai ngón thật (sendevent) thu đoạn 160 → 56 px; ảnh khung và sóng âm hiện ở e2e 16, 19                       |
| B4  | Dính (snap) vào đầu clip, vị trí kim, lớp khác             | Kéo gần ≤ 8 px thì dính, có rung nhẹ                        | 🟡 code + test (src/editor/snap.ts), chưa kiểm tay                                                 |
| B5  | Nhiều rãnh: video chồng (PiP), chữ, nhãn dán, hiệu ứng, âm | Mỗi loại thêm, kéo, đổi độ dài                              | ✅                                                                                                 |
| B6  | Đóng băng khung hình                                       | Clip đóng băng 2 giây, đúng khung                           | ✅                                                                                                 |
| B7  | Đổi tốc độ cố định 0,25–4×, giữ cao độ                     | Độ dài = nguồn / tốc độ (đo bằng ffprobe)                   | ✅                                                                                                 |
| B8  | **Đảo ngược video**                                        | Xuất ra: khung đầu = khung cuối nguồn; tiếng đảo; xem trước | ✅ e2e 07 + PSNR 38/17 dB (20/12, 27/12)                                                           |
| B9  | Đường cong tốc độ (chậm-nhanh trong một clip)              | Mẫu có sẵn (bullet, montage, …) + tự kéo điểm               | 🟡 mẫu có sẵn + tự chỉnh từng điểm (đợt 5, có test); e2e 19 chưa xanh                              |
| B10 | Tách tiếng khỏi video, thành rãnh riêng                    | Clip còn hình, rãnh âm có tiếng, xuất đúng                  | ✅ e2e 16 tách ra rãnh "Tiếng video 1"; tiếng gốc còn trong video xuất (detach-check)              |
| B11 | Thay clip, tắt tiếng clip, tắt tiếng cả dự án              | Test `ops`                                                  | ✅                                                                                                 |
| B12 | Sao chép / dán clip và lớp                                 | Nhân đôi đúng thuộc tính                                    | ✅ e2e 17: chép đoạn, dán sau đoạn (tổng thời gian gấp đôi); dán sang dự án khác, dán kiểu có test |

## C. Hình ảnh

| #   | Mục                                                                           | Tiêu chí đạt                                                                         | TT                                                                                                           |
| --- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| C1  | Xoay, lật, thu phóng, dịch, cắt khung                                         | Thao tác bằng tay trên xem trước                                                     | ✅ e2e 26b: chụm trên xem trước, video xuất phóng 2,23 lần (ô 240 → 534 px); Xoay/Lật có e2e 17               |
| C2  | Keyframe (vị trí, phóng, xoay) với giao diện đặt điểm                         | Thêm/xoá/kéo điểm, xem trước và xuất khớp                                            | ✅ đợt 5: nút keyframe, bảng điểm, 4 thanh dáng, hình thoi trên đoạn; e2e 18 thêm điểm và còn sau khi mở lại |
| C3  | Độ mờ (opacity) của lớp                                                       | Thanh 0–100%, xuất khớp                                                              | 🟡 chữ, nhãn dán, lớp video có thanh độ rõ                                                                   |
| C4  | Bộ lọc (≥ 40), điều chỉnh màu (sáng, tương phản, …)                           | Có thanh cường độ; LUT chạy cả xuất                                                  | ✅                                                                                                           |
| C5  | Hiệu ứng hình (≥ 50, có làm đẹp, ánh sáng, tiệc, chia khung), hoạt ảnh vào/ra | Áp trên clip và trên rãnh hiệu ứng                                                   | ✅                                                                                                           |
| C6  | **Chuyển cảnh chồng lớp (hoà tan thật)**                                      | Hai clip cùng hiện trong lúc chuyển; độ dài timeline giảm đúng bằng thời gian chuyển | ✅ e2e 14 + kiểm pixel khung giữa chỗ nối (27/12)                                                            |
| C7  | Chuyển cảnh kiểu "ra rồi vào" (≥ 20 loại)                                     | Hiện tại                                                                             | ✅                                                                                                           |
| C8  | Chồng video (PiP), hoà trộn, mặt nạ hình, phông xanh                          | Ghép đúng ở xem trước và xuất                                                        | 🟡                                                                                                           |
| C9  | Tách người khỏi nền, làm đẹp mặt                                              | Chạy offline (mô hình trong APK)                                                     | 🟡                                                                                                           |
| C10 | Ổn định hình (chống rung)                                                     | Giảm rung đo được trên video thử                                                     | ✅ e2e 22 (chế độ máy bay): video rung thử 10,55 → 1,17 px/khung, giảm 89% (tools/qc/stabilize-check.py)     |

## D. Chữ, nhãn dán, giọng nói

| #   | Mục                                                       | Tiêu chí đạt                         | TT                                                                                       |
| --- | --------------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------- |
| D1  | Chữ: phông (≥ 40), màu, viền, bóng, nền, căn lề, hoạt ảnh | Mẫu chữ có sẵn                       | ✅                                                                                       |
| D2  | Nhãn dán, emoji, nhãn dán động                            | ≥ 120 nhãn                           | ✅                                                                                       |
| D3  | Phụ đề tự động từ giọng nói (offline)                     | Mô hình trong máy, tắt mạng vẫn chạy | ✅ mô hình 57 MB gộp trong APK; e2e 23 ở chế độ máy bay nhận đúng gần hết câu tiếng Việt |
| D4  | Đọc chữ thành giọng (TTS của máy)                         | Có giọng tiếng Việt khi máy có       | ✅                                                                                       |

## E. Âm thanh

| #   | Mục                                                         | Tiêu chí đạt                                                        | TT                                                                                            |
| --- | ----------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| E1  | **Thư viện nhạc lớn, có tìm kiếm, nghe thử, lọc tâm trạng** | ≥ 100 bài nhạc tự soạn/cho phép dùng, cuộn mượt, nghe thử không chờ | 🟡 100 bài; e2e 14 tìm không dấu, lọc tâm trạng, nghe thử, dùng bài; chưa đo độ mượt khi cuộn |
| E2  | Nhạc từ máy người dùng                                      | Chọn tệp âm thanh                                                   | ✅                                                                                            |
| E3  | Hiệu ứng âm thanh (SFX) ≥ 60                                | Thêm vào rãnh, kéo vị trí                                           | 🟡 64 tiếng; e2e 16 nghe thử, thêm vào rãnh; chưa e2e kéo                                     |
| E4  | Thu giọng (voiceover) ngay trong app                        | Thu có đếm ngược, đặt vào rãnh                                      | ✅ e2e 13 ở chế độ máy bay: đếm ngược, thu, rãnh "Giọng thu 1"                                |
| E5  | Âm lượng, mờ vào/ra, tách rãnh, hoà theo nhịp               | Test + e2e                                                          | ✅                                                                                            |
| E6  | Đổi giọng (cao độ/hiệu ứng) và giảm ồn                      | Áp được trên rãnh                                                   | 🟡 code + test (VoiceFxProcessor); e2e 19 + tools/qc/curve-fx-check.sh viết xong, chưa xanh   |

## F. Mẫu (template)

| #   | Mục                                                                                    | Tiêu chí đạt                                                                                                | TT                                                                          |
| --- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| F1  | Duyệt, tìm, xem thử mẫu có ảnh và nhạc                                                 | Lưới 40 mã/trang, xem thử đúng mẫu                                                                          | ✅                                                                          |
| F2  | Dùng mẫu: chọn ảnh/video vào ô, ra dự án sửa tiếp được                                 | e2e `05b`                                                                                                   | ✅                                                                          |
| F3  | **Mẫu do người dùng làm**: lưu dự án thành mẫu, dùng lại, xuất/nhập tệp mẫu để chia sẻ | Lưu → thấy trong "Của tôi" → dùng với ảnh khác ra video đúng; tệp mẫu mở được trên máy khác, không cần mạng | ✅ e2e 14/15 lưu và dùng mẫu; e2e 20 nhập file mẫu qua bộ chọn của hệ thống |

## G. Xuất và chia sẻ

| #   | Mục                                                   | Tiêu chí đạt                | TT                                                                                    |
| --- | ----------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------- |
| G1  | 720p / 1080p / 2K, 24–60 fps, chất lượng, HEVC nếu có | ffprobe đúng thông số       | ✅                                                                                    |
| G2  | Tiến độ, huỷ, thông báo xong, lưu vào thư viện ảnh    | e2e `04`                    | ✅                                                                                    |
| G3  | Chia sẻ sang app khác                                 | Mở bảng chia sẻ hệ thống    | ✅                                                                                    |
| G4  | Xuất ảnh khung hình                                   | Lưu JPG đúng khung hiện tại | ✅ e2e 16 + tools/qc/frame-check.sh: SSIM 0,89 với khung của video thử (ảnh đen 0,54) |

## H. Chất lượng và hiệu năng

| #   | Mục                                                         | Tiêu chí đạt                                           | TT                                                                                            |
| --- | ----------------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| H1  | Mở app lạnh ≤ 2,5 giây trên máy ảo                          | Đo từ log `Displayed`                                  | ✅ mở lạnh 557–738 ms trên máy ảo (am start -W, 3 lần mỗi lượt, lượt 5212140–12c6b8f)         |
| H2  | Xem trước mượt (không rớt quá 10% khung) với 5 clip + 3 lớp | Đo trên máy ảo                                         | 🟡 máy ảo vẽ bằng CPU: khung giật 53–60%, không dùng làm thước đo; cần đo trên máy thật       |
| H3  | Không văng trong mọi luồng ở trên                           | logcat không có `FATAL`                                | ✅                                                                                            |
| H4  | Offline hoàn toàn                                           | Mọi luồng A–G đạt khi tắt mạng; không yêu cầu mạng nào | 🟡 e2e 01–23 chạy ở chế độ máy bay, kể cả phụ đề D3 (mô hình gộp trong APK); chờ cả lượt xanh |

## Thứ tự làm

1. **Móng kiểm thử:** sửa CI e2e (đã nuốt lỗi Gradle), thêm bước kiểm pixel bằng `ffprobe`, thêm lượt chạy tắt mạng.
2. **Bốn mục chủ app nêu:** B8 đảo ngược, C6 chuyển cảnh chồng lớp, E1 thư viện nhạc lớn, F3 mẫu do người dùng làm.
3. **Mục còn thiếu theo độ ảnh hưởng:** C3 độ mờ, B10 tách tiếng, E4 thu giọng, E3 SFX, B4 snap, B9 đường cong tốc độ,
   G4, C10, E6.
4. Mỗi vòng: code → `/code-review` → QA (e2e) → QC (pixel + offline). Chỉ đánh ✅ khi qua đủ.

## Ghi chép quyết định

- Dung lượng: app này không bị giới hạn 35 MB (ngân sách 100 MB, `docs/lean-app.md`), nhưng mỗi tài nguyên thêm vào
  vẫn ghi dung lượng trong PR (nhạc `.m4a` AAC mono 96 kbps ~ 0,35 MB/30 giây).
- Nhạc: chỉ dùng bài tự soạn bằng `tools/music-gen.py` (không bản quyền, đăng mạng xã hội không bị tắt tiếng).

### 20/12/2026: công cụ AI chạy offline

- Bộ chạy AI lấy từ Google Play services không tải được (mô-đun `tflite_dynamite`), nên Phong cách tranh báo "Bộ nhận
  diện đang tải" mãi. Đổi sang LiteRT 1.4.0 gộp trong APK; tách chủ thể lùi về `selfie_segmenter.tflite` khi ML Kit
  chưa có mô-đun.
- e2e 08–12 ở chế độ máy bay: Phong cách tranh, Hoạt hình hoá, Làm nét (AI thật, CPU) ra kết quả; Xoá phông và Ảnh 3D
  chạy mô hình (ảnh thử không có người nên báo "Không thấy người"). Cần ảnh thử có người để kiểm hết.

### 02/01/2027: chụm hai ngón đạt, sửa rãnh âm ngắn và tìm mặt không mạng (PR #57, lượt 53270234081)

- e2e 26 và 26b xanh: B3 và C1 đạt (37/48 mục ✅). Máy ảo không cho `sendevent` ở quyền shell, script chạy lại bằng
  `su 0`.
- Lỗi thật tìm được: rãnh âm thanh ngắn hơn video (giọng thu, hiệu ứng âm thanh) làm xem trước đứng đúng lúc rãnh hết
  (1462 ms) và xuất không chạy. Bộ máy đệm lặng tới hết video.
- Làm đẹp ở chế độ máy bay: ML Kit báo lỗi khác "chưa tải" nên không ra rãnh mặt. Mọi lỗi của ML Kit giờ chuyển sang
  BlazeFace trong APK; việc AI lỗi ghi logcat.
- ANR do GPU giả lập còn 6 lần (từ 9) sau khi dựng xem trước theo cỡ ô. Hạ cạnh ngắn tối thiểu 360 → 240 (chỉ màn rất
  nhỏ), bước có ANR chạy lại tối đa hai lần.
- Lượt 53282740192 (010fe0e): 13 xuất video có giọng thu xanh (sửa đệm lặng đúng), 14 và 15 xanh lại. 25 còn đỏ vì
  JS gọi tải mô-đun ML Kit trước khi tìm mặt, không mạng thì dừng luôn; nay tải hỏng vẫn chạy tiếp bằng BlazeFace.
  ANR 9 lần, ba lần liền ở 24 lúc mở bảng Hoà trộn khi xem trước hai video ghép còn BUFFERING: e2e dừng phát trước
  khi vuốt thanh công cụ và mở bảng; máy yếu chỉ chạy 2 ô mẫu động cùng lúc (trước là 4).

### 02/01/2027: phụ đề không mạng, đo chống rung (PR #57)

- Mô hình phụ đề (Whisper base q5_1, 59,7 MB) gộp trong APK, không nén, native đọc thẳng từ APK. APK arm64 126 252 KB
  (+58 308 KB). e2e 23 ở chế độ máy bay: giọng espeak "Xin chào các bạn. Hôm nay trời rất đẹp, chúng ta cùng đi chơi
  công viên nhé." ra 2 dòng "Xin chào các bạn, hôm nay chơi lopp," / "chúng ta cùng đi chơi công viên nhé".
- Chống rung: e2e 22 xuất video rung thử, `tools/qc/stabilize-check.py` đo lần đầu 10,55 → 21,68 px/khung (rung
  hơn). Phần dịch app áp không khớp phần bù đúng ở độ lệch khung nào: phép đo ra số như ngẫu nhiên. Nguyên nhân là
  thu nhỏ khung bằng `Bitmap.createScaledBitmap` (song tuyến 4 điểm, 1280 → 128 px) bị răng cưa nặng, cảnh nhiều chi
  tiết mịn dịch dưới 1 px là đổi hẳn (mô phỏng: tương quan với độ dịch thật −0,04). Đổi sang trung bình vùng (+1,00):
  10,55 → 1,17 px/khung, giảm 89%; phần bù đã áp khớp phần bù đúng (tương quan +0,94, tỉ lệ 1,03, không lệch khung).
- Lượt máy ảo còn nhiều bước đỏ do ANR (GPU giả lập nghẽn, CPU 55%, bộ nhớ không áp lực), cả trên main. Máy ảo
  dùng 4 nhân thay vì 2: ANR 8 → 6 lần, các bước 05b, 06, 07, 16 xanh lại.
- Từ nay app không còn chỗ nào cần mạng (trước đây chỉ có tải mô hình phụ đề).

### 01/01/2027: đợt 6 (PR #56)

- Hiệu ứng hình từ 22 lên 57, thành 10 nhóm như CapCut: Làm đẹp (mịn da, da hồng hào, nét HD, mơ màng), Ánh sáng (nắng
  chiếu, lóe nắng, lấp lánh, đốm sáng), Tiệc tùng (pháo giấy, tim bay, đèn sân khấu, bong bóng), Thiên nhiên (tuyết, mưa,
  cánh hoa), Ống kính (nhoè phóng, mắt cá, xoáy, gợn sóng, vạn hoa, thu nhỏ cảnh, mờ viền), Cơ bản (tối góc, khung điện
  ảnh, mở màn), Hoài cổ (nhìn đêm, cháy phim, màn hình cũ), Nghệ thuật (chấm truyện tranh, hai tông, giữ màu đỏ, ảnh
  nhiệt), Chia khung (đôi, ba, chín ô). Tất cả là shader, không thêm tệp; shader của mỗi clip chỉ biên dịch hiệu ứng nó
  dùng (`#ifdef FXn`), cả 37 biến thể qua glslangValidator (GLSL ES 1.00), vẽ thử trên Mesa để xem ảnh.
- Quay chậm mượt (hoà khung, `FrameBlend.kt`): chỗ chạy dưới 1x được chèn khung trộn cho đủ số khung/giây của dự án.
  Nút "Quay chậm" trên thanh công cụ đoạn, mức 0,5x / 0,33x / 0,25x một chạm, bật tắt chế độ mượt.
- CapCut (theo các trang hướng dẫn bên ngoài, đầu 2027) có khoảng 400+ hiệu ứng, phần lớn là gói tải qua mạng (ảnh động,
  nhãn dán, hạt). Bản này offline hoàn toàn nên chỉ làm loại vẽ bằng shader.
- e2e mới: 21 hiệu ứng + quay chậm, đo bằng `tools/qc/fx-slowmo-check.sh` (số khung/giây, độ sáng góc có tia nắng).

### 01/01/2027: đợt 5 (PR #55)

- Thêm: sao chép / dán đoạn, lớp, âm thanh (cả sang dự án khác), dán kiểu; keyframe; kéo, chụm, xoay đoạn trên khung
  xem trước; báo file gốc bị xoá; chụm hai ngón phóng timeline; sóng âm trên rãnh âm; tự chỉnh đường cong tốc độ.
  Logic thuần ở `src/editor/ops-round5.ts` và `src/editor/speedCurves.ts`, 11 test. APK arm64 +20 KB.
- e2e mới: 17 chép/dán + keyframe, 18 dự án + tự lưu, 19 đường cong + giọng (kiểm bằng ffmpeg), 20 nhập file mẫu.
  Script đo mở lạnh (`cold-start.txt`) và khung giật (`gfxinfo.txt`), kiểm ảnh khung hình bằng SSIM.
- Máy ảo ngày 01/01 chập chờn: bước 14 đỏ cả trên main (lượt 53111671448), nhiều bước ANR do GPU giả lập.

### 28/12/2026: cả lượt e2e chạy không mạng

- Chế độ máy bay bật ngay sau bước 00 (chỉ đẩy video thử qua adb), mạng mặc định của máy ảo là `none`. Nhập, xem
  trước, xuất, mẫu, sửa, đảo ngược, chuyển cảnh chồng, thư viện nhạc (tìm, lọc), Mẫu của tôi, hiệu ứng âm thanh, tách
  tiếng, lưu khung hình, AI, thu giọng đều chạy không mạng.
- Chỗ duy nhất trong app cần mạng lúc đó: tải mô hình phụ đề giọng nói (D3) ở lần dùng đầu (02/01/2027: đã gộp vào
  APK, không còn cần mạng).
- Kiểm tiếng sau khi tách tiếng (`tools/qc/detach-check.sh`): tiếng gốc 660 Hz ở −21 dB, nền −54 dB.

### 27/12/2026: máy ảo xanh cả 19 bước, PR #44 vào main

- Lượt e2e de90636 xanh 19/19 bước, không bước nào phải chạy lại vì ANR; kiểm pixel đảo ngược (PSNR 38,35/17,23 dB
  và 36,62/17,27 dB) và chuyển cảnh chồng lớp đều PASS. 11 bản APK build xanh; lint, format, typecheck, test xanh.
- Máy ảo đứng hình từ 25/12 là do giải mã H.264 phía máy chủ của trình giả lập khi chạy hai bộ giải mã cùng lúc: tắt
  bằng `-feature -HardwareDecoder` (Android dùng bộ giải mã phần mềm, xuất chậm hơn nên chờ xuất 10 phút).
- Máy ảo dùng điều hướng 3 nút: thanh công cụ của trình sửa nằm sát đáy, vuốt ở đó ở chế độ cử chỉ bị Launcher bắt.
- Bước hỏng kèm "ANR in vn.namapp.editvideo" chạy lại một lần (GPU giả lập SwiftShader có lúc làm luồng vẽ chờ quá
  5 giây); hỏng không kèm ANR vẫn đỏ ngay.

### 25/12/2026: Hợp chốt hai quyết định

- Mở quyền micro `RECORD_AUDIO` cho app này để thu giọng lồng tiếng (E4). Chỉ xin lúc người dùng bấm Thu, màn thu
  nói rõ để làm gì; bản thu ở lại trong máy. Camera vẫn cấm.
- Giữ LiteRT gộp sẵn trong APK (~5 MB) để công cụ AI chạy offline, không phụ thuộc bộ chạy của Play services.
