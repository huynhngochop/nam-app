# Tóc Hợp: thử kiểu tóc, màu tóc và gợi ý theo khuôn mặt (Android trước)

Quy tắc chung ở `/CLAUDE.md`. Thiết kế: tài liệu "App chọn kiểu tóc" và mockup 10 màn (trong kênh app-chọn-kiểu-tóc).

## Cấu trúc

- `modules/hair-vision/` (Kotlin, module Expo cục bộ): toàn bộ phần xử lý ảnh chạy trên máy.
  - Tách tóc: MediaPipe Tasks `ImageSegmenter` + `hair_segmenter.tflite` (0,78 MB, trong `assets/`).
  - Tìm mặt và viền mặt: ML Kit face detection bản "unbundled" (mô hình do dịch vụ Google Play tải, không nằm trong APK).
    Chọn thay cho MediaPipe Face Landmarker để APK nhẹ hơn khoảng 3,6 MB.
  - `Render.kt`: dựng ảnh ướm (đổi màu theo mặt nạ tóc, lớp tóc sau, vẽ lại mặt, lớp tóc trước, chữ "Tóc Hợp").
  - `HairCameraView.kt`: CameraX 640×480, đổi màu tóc từng khung hình; có `takePhoto`.
- `src/lib/`: phần tính toán thuần TS, có kiểm thử ở `tests/hair-style.test.ts`: dáng mặt (`face.ts`), tông da
  (`skin.ts`), điểm neo và phép đặt tóc (`transform.ts`), đổi màu (`color.ts`), gợi ý (`recommend.ts`).
- `src/data/`: 60 kiểu (`styles.ts`, một dòng một kiểu), 40 màu (`colors.ts`), hình tạm vector (`silhouettes.ts`),
  danh sách ảnh thật (`assets.ts`, đang trống). Điểm hợp và bảng màu cần thợ tóc, thợ nhuộm người Việt duyệt.
- `src/analysis.ts`: native trả số liệu thô, TS phân loại rồi lưu vào store. `src/look.ts`: dựng tham số ảnh ướm.
- `src/ai.ts`: chế độ Ảnh AI. Chỉ bật khi có `EXPO_PUBLIC_AI_GATEWAY_URL` và `EXPO_PUBLIC_HAIR_AI=1`; máy chủ mẫu ở
  `server/hair-ai` chưa triển khai, chưa có khoá trả phí. Phải hỏi đồng ý (`app/ai-consent.tsx`) trước lần gửi đầu.

## Ảnh kiểu tóc

Quy trình ở `tools/hair-assets/README.md`. Kiểm bằng `npm run check-assets -w @nam/hair-style`.

## Quảng cáo

- Banner cố định ngay trên thanh tab (`TabBarWithAd`); màn không có tab dùng `BottomAd` ở đáy.
- Không có banner ở màn camera (`live`), màn phân tích (`analyze`) và màn đồng ý gửi ảnh (`ai-consent`).
- Mã thật: `ADMOB_HAIR_STYLE_ANDROID_APP_ID`, `EXPO_PUBLIC_ADMOB_HAIR_STYLE_ANDROID_BANNER`.

## Giới hạn đã biết

- Ướm kiểu chỉ đẹp trên ảnh chính diện. Chưa xoá tóc gốc chỗ kiểu mới không che (cần inpainting, để sau).
- Lần đầu dùng, máy cần mạng một lần để dịch vụ Google Play tải bộ nhận diện khuôn mặt.

## Còn dở trước khi phát hành

- Ảnh kiểu tóc thật; icon và tên chính thức (đang tạm "Tóc Hợp").
- Thợ tóc duyệt điểm hợp, thợ nhuộm duyệt bảng màu và mã level.
- Quảng cáo có thưởng để mở lượt Ảnh AI miễn phí; gói Pro (giá `PRICE_HAIR_PRO` để trống).
- Kiểm tra pháp lý việc gửi ảnh khuôn mặt ra nước ngoài trước khi bật Ảnh AI.
