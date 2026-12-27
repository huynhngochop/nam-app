# Tóc Hợp: thử kiểu tóc, màu tóc và gợi ý theo khuôn mặt (Android trước)

Quy tắc chung ở `/CLAUDE.md`. Thiết kế: tài liệu "App chọn kiểu tóc" và mockup 10 màn (trong kênh app-chọn-kiểu-tóc).

## Hai cách thử tóc

- **Xem nhanh (trên máy, offline):** ghép ảnh mặt trước của mẫu tóc 3D lên ảnh, uốn theo viền mặt và hai mắt, xoá tóc
  cũ, đổi màu theo mặt nạ tóc. Nhanh, miễn phí, nhưng trông như bộ tóc giả đặt lên: không bao giờ giống ảnh chụp.
- **Ảnh như thật (AI, cần mạng):** gửi ảnh quanh mặt lên Cổng AI chung (nam-cloud, tính năng `hair-try`), Gemini
  vẽ lại riêng phần tóc. Đây là cách duy nhất để tóc trông thật (theo bản phân tích trong kênh
  app-chọn-kiểu-tóc). Tốn khoảng 0,04 USD mỗi ảnh, có hạn mức theo người và trần theo ngày ở máy chủ.
- Xem 3D: xoay 360°, đổi màu, trên đầu mẫu (`view3d`).

## Cấu trúc

- `modules/hair-vision/` (Kotlin, module Expo cục bộ): toàn bộ phần xử lý ảnh chạy trên máy.
  - Tách tóc: MediaPipe Tasks `ImageSegmenter` + `hair_segmenter.tflite` (0,78 MB, trong `assets/`).
  - Tìm mặt và viền mặt: ML Kit face detection bản "unbundled" (mô hình do dịch vụ Google Play tải, không nằm trong APK).
  - `Render.kt` + `HideHair.kt` + `Grain.kt`: dựng ảnh xem nhanh. `Viewer3D.kt`: xem 3D. `HairCameraView.kt`: đổi màu
    trực tiếp trên camera. `Analyzer.cropForAi`: cắt ảnh quanh mặt cho Ảnh như thật (vuông; dọc 3:4 cho tóc vừa và dài).
- `src/lib/`: phần tính toán thuần TS, có kiểm thử ở `tests/hair-style.test.ts`: dáng mặt (`face.ts`), tông da
  (`skin.ts`), điểm neo (`transform.ts`), lưới uốn tóc (`warp.ts`), đầu mẫu (`template.ts`), đổi màu (`color.ts`),
  gợi ý (`recommend.ts`), câu báo lỗi AI (`aiError.ts`).
- `src/data/`: 68 kiểu (`styles.ts`, một dòng một kiểu), mẫu 3D của từng kiểu (`hair3d.ts`, do `pack3d.py` sinh),
  mô tả tiếng Anh cho AI (`stylePrompts.ts`), 40 màu (`colors.ts`). Điểm hợp và bảng màu cần thợ người Việt duyệt.
- `src/ai.ts`: Ảnh như thật. Bật khi có `EXPO_PUBLIC_AI_GATEWAY_URL` (CI đặt sẵn), tắt bằng `EXPO_PUBLIC_HAIR_AI=0`.
  Gửi: ảnh quanh mặt ≤ 1024 px, ảnh nhỏ của kiểu (có sẵn trong app), mô tả kiểu, màu, mã ngẫu nhiên của lần cài
  (`aiId`, để đếm lượt). Không tự gọi lại khi lỗi (mỗi lần gọi tốn tiền). Hỏi đồng ý (`app/ai-consent.tsx`) trước
  lần gửi đầu.
- `server/nam-cloud/`: mã máy chủ của `hair-try` (Edge Function `ai-gateway` + migration), bản sao để đưa vào repo
  nam-cloud. Xem `server/nam-cloud/README.md`.

## Ảnh kiểu tóc

Quy trình ở `tools/hair-assets/README.md`. Kiểm bằng `npm run check-assets -w @nam/hair-style`.

## Quảng cáo

- Banner cố định ngay trên thanh tab (`TabBarWithAd`); màn không có tab dùng `BottomAd` ở đáy, dưới `ActionBar`.
- Không có banner ở màn camera (`live`), màn phân tích (`analyze`) và màn đồng ý gửi ảnh (`ai-consent`).
- Mã thật: `ADMOB_HAIR_STYLE_ANDROID_APP_ID`, `EXPO_PUBLIC_ADMOB_HAIR_STYLE_ANDROID_BANNER`.

## Giới hạn đã biết

- Xem nhanh chỉ đẹp trên ảnh chính diện và luôn trông như tóc ghép. Muốn ảnh thật: Ảnh như thật.
- Lần đầu dùng, máy cần mạng một lần để dịch vụ Google Play tải bộ nhận diện khuôn mặt, và tải mẫu 3D của từng kiểu.
- Ảnh như thật trả ảnh quanh đầu và vai (vuông, hoặc dọc 3:4 cho tóc vừa và dài), không phải cả ảnh gốc.

## Còn dở trước khi phát hành

- Icon và tên chính thức (đang tạm "Tóc Hợp").
- Thợ tóc duyệt điểm hợp, thợ nhuộm duyệt bảng màu và mã level.
- Quảng cáo có thưởng để mở thêm lượt Ảnh như thật; gói Pro (giá `PRICE_HAIR_PRO` để trống).
- Kiểm tra pháp lý việc gửi ảnh khuôn mặt ra nước ngoài (Google Gemini) trước khi phát hành rộng.
