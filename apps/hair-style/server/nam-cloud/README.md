# Máy chủ cho Ảnh như thật (Cổng AI, tính năng `hair-try`)

Bản sao các tệp cần đưa vào repo **nam-cloud** (máy chủ chung, Supabase project `nam-core`), cùng đường dẫn:

| Tệp ở đây | Vào nam-cloud |
| --- | --- |
| `supabase/functions/ai-gateway/image.ts` | thêm mới |
| `supabase/functions/ai-gateway/index.ts` | thay tệp cũ (thêm nhánh tính năng tạo ảnh, phần còn lại giữ nguyên) |
| `supabase/migrations/20261220090000_hair_try.sql` | thêm mới |

Gộp vào `main` của nam-cloud là workflow `deploy` tự chạy migration và deploy `ai-gateway`. Khoá `GEMINI_API_KEY` đã có
sẵn ở đó, app không cần khoá nào.

## Làm gì

- App gửi `POST …/functions/v1/ai-gateway/hair-try` với ảnh JPEG vuông quanh mặt, ảnh nhỏ của kiểu tóc (WebP), mô tả
  kiểu bằng tiếng Anh và màu tóc. Máy chủ ghép prompt, gọi Gemini tạo ảnh, trả `{ image: base64, format }`.
- Model đổi trong `core.settings('gateway').image_models`, không cần deploy (mặc định `gemini-2.5-flash-image`, dự
  phòng `gemini-3.1-flash-image-preview`).
- Không ghi ảnh ra đĩa, không log ảnh hay prompt.

## Hạn mức và chi phí

- 6 ảnh mỗi người mỗi ngày (`per_user_daily.hair-try`; người = header `x-user` là mã ngẫu nhiên của lần cài app).
- Tối đa 150 ảnh mỗi ngày cho cả app (`feature_daily.hair-try`), khoảng 6 USD/ngày nếu dùng hết. Sửa trong
  `core.settings`, có hiệu lực ngay.
- Gọi model hỏng thì trả lại lượt (`nc_gateway_refund`). Model từ chối ảnh trả 422, app báo cho người dùng.

## Mã trả về

| Mã | Nghĩa | App báo |
| --- | --- | --- |
| 200 | `{ image, format }` | mở ảnh vừa tạo |
| 400 / 413 | ảnh sai hoặc quá lớn | chụp hoặc chọn lại ảnh |
| 404 | máy chủ chưa có `hair-try` | chưa mở trên máy chủ |
| 422 | model không trả ảnh (bộ lọc an toàn) | thử ảnh khác hoặc kiểu khác |
| 429 | hết lượt (người hoặc cả app) | hết lượt hôm nay |
| 503 | lỗi gọi model | lỗi kết nối, thử lại |
