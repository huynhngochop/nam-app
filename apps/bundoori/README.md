# Bundoori

Học tiếng Nhật từ bảng chữ cái đến N1 qua câu mẫu. Miễn phí, có banner quảng cáo.

- Đặc tả: tài liệu "Bundoori – Đặc tả app học tiếng Nhật" (Claude Docs).
- Thiết kế màn hình: canvas "App học tiếng Nhật – Thiết kế màn hình".

## Cấu trúc

| Thư mục | Nội dung |
| --- | --- |
| `app/(tabs)` | Hôm nay, Học, Ôn tập, Văn mẫu, Tôi. Banner cố định ngay trên menu dưới (`_layout.tsx`). |
| `app/` | Bảng chữ cái, bài học câu mẫu, luyện nhớ 4 bước (`recall.tsx`), từ vựng, ngữ pháp, văn mẫu, đọc to, ghi nguồn. Banner cố định sát đáy (`StudyScreen`). |
| `src/content` | Kho nội dung dạng văn bản gọn. Furigana viết `{駅\|えき}`. `validateContent()` kiểm tra trong `tests/bundoori.test.ts`. |
| `src/i18n.ts` | Tiếng Việt, English, Song ngữ (chỗ hẹp tiếng Anh chạm xem tiếng Việt, nút đủ hai thứ tiếng). |
| `src/srs.ts`, `src/plan.ts` | Lịch ôn trên máy, kế hoạch mỗi ngày, mở cấp ở 70%. |
| `src/score.ts` | Chấm đọc theo kana (Tầng 1, dùng khi có nhận dạng giọng nói). |
| `src/audio.ts` | Phát giọng mẫu từ gói âm thanh trên máy chủ, chậm 0.7×, phát liền cả bài. |
| `scripts/tts.ts` | Tạo giọng đọc Chirp 3 HD (Kore nữ, Charon nam) và tải lên Supabase Storage. |

## Giọng đọc mẫu

1. Tạo bucket public `bundoori-audio` trên nam-cloud.
2. Thêm secret repo `GOOGLE_TTS_API_KEY` (bật Text-to-Speech API) và `NAM_CLOUD_SERVICE_KEY`.
3. Chạy workflow **Bundoori audio** (mặc định 20 mục để nghe thử), sau đó chạy không giới hạn.
4. Build app với `EXPO_PUBLIC_BUNDOORI_AUDIO_BASE=https://<nam-cloud>/storage/v1/object/public/bundoori-audio`.

Chưa có gói âm thanh thì nút nghe báo "giọng đọc đang được chuẩn bị".

## Việc tiếp theo

- `expo-speech` (giọng dự phòng trên máy) và `expo-speech-recognition` (chấm Tầng 1): cần `npm install` có mạng để cập nhật `package-lock.json`. Mã đã chừa chỗ: `setFallbackVoice()` trong `src/audio.ts`, `scoreReading()` trong `src/score.ts`.
- Nạp câu N4–N1 từ Tatoeba, từ vựng và Kanji từ JMdict/KANJIDIC2 (ghi nguồn ở màn Giới thiệu).
- Hình minh họa tạo bằng AI theo một phong cách, WebP 15–25 KB, tải theo gói như âm thanh. Bản đầu dùng icon theo chủ đề bài.
