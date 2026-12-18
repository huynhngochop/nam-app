# Đợt 3: chất lượng trước dung lượng

Chủ app chốt ngày 18/12/2026: chất lượng và sức cạnh tranh quan trọng hơn giới hạn 35 MB. Ngân sách APK nâng lên
100 MB. Vẫn không gộp thứ không dùng, mỗi thứ thêm vào ghi dung lượng. Dự kiến APK sau đợt này khoảng 55 MB.

Hợp đồng dữ liệu đã chốt trong `src/engine/types.ts` (tìm "Đợt 3"): `ColorAdjust.sharpen/denoise`, `Cutout` +
`MaskTrack` (file `.evmask`), `Beauty` + `FaceTrack` (file `.evface`), `ChromaKey`, `BlendMode`, `LayerMask`,
`VideoOverlay` (lớp video chồng), `OverlayLoop` (nhãn dán động), `TextOverlay.words` + `TextStyle.activeColor/activeScale`
(phụ đề kiểu karaoke), capabilities mới. Không đổi tên trường. Cần thêm thì ghi vào cuối file này.

## Bốn luồng, mỗi luồng một vùng

| Luồng         | Làm gì                                                                                                                                                                                                   | Chỉ sửa                                                                                                                                                                                                   |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E3 bộ máy     | Lớp video chồng, hoà trộn, mặt nạ, phông xanh, đọc `.evmask`/`.evface`, làm đẹp, làm nét/giảm nhiễu, phụ đề từng chữ, chuyển động lặp. Engine 0.3.0                                                      | `modules/video-engine/**`, `src/engine/**` (trừ `types.ts` đã chốt), `tests/edit-video-round3-engine.test.ts`                                                                                             |
| V thị giác AI | Phân tích video ra `.evmask` (tách người từng khung) và `.evface` (mốc mặt), phong cách tranh cho ảnh, làm nét ảnh 4 lần. Màn `/ai/style`, `/ai/enhance`                                                 | `modules/ai-vision/**`, `src/ai/**`, `app/ai/**`, `src/i18n/ai.ts`, `tests/edit-video-round3-vision.test.ts`                                                                                              |
| S giọng nói   | Module mới `speech`: Whisper (whisper.cpp) nhận giọng tiếng Việt ra phụ đề từng chữ, mô hình tải khi dùng lần đầu; đọc chữ thành giọng bằng TextToSpeech của Android ra file âm thanh                    | `modules/speech/**` (mới), `src/speech/**` (mới), `src/i18n/speech.ts` (mới), dòng `speech` trong `package.json` + lockfile, `tests/edit-video-round3-speech.test.ts`                                     |
| R tài nguyên  | 40 phông tiếng Việt (OFL), 40 bộ lọc LUT tự sinh, 120 nhãn dán vector, mẫu chữ phụ đề, giao diện mới trong trình sửa cho cả đợt (lớp video, hoà trộn, mặt nạ, phông xanh, làm đẹp, phụ đề, đọc chữ, lặp) | `assets/fonts/**`, `assets/luts/**`, `src/templates-fonts.ts`, `src/resources/**` (mới), `app/editor/**`, `src/editor/**`, `src/ui/**`, `src/i18n/editor3.ts` (mới), `tests/edit-video-round3-ui.test.ts` |

Giao diện gọi luồng V và S qua hàm TS đã hẹn dưới đây; luồng nào chưa xong thì giao diện ẩn nút theo `available`.

## Hàm TS hẹn trước

- `src/ai/index.ts` (V): `analyzeVideo(uri, { mask: boolean; face: boolean; trimInMs?; trimOutMs? }, onProgress)` →
  `{ maskUri?: string; faceUri?: string }`; `styleImage(uri, styleId)` → `{ uri }`; `enhanceImage(uri)` → `{ uri }`;
  `STYLE_PRESETS: { id; name }[]`.
- `src/speech/index.ts` (S): `speechAvailable: boolean`; `captionModelStatus()` → `{ ready; sizeBytes }`;
  `downloadCaptionModel(onProgress)`; `transcribe(project, { language: 'vi' | 'en' | 'auto' }, onProgress)` →
  `CaptionLine[]` với `CaptionLine = { startMs; endMs; text; words: CaptionWord[] }` (thời gian dự án);
  `buildCaptionOverlays(lines, stylePreset)` → `TextOverlay[]`; `ttsVoices()`; `synthesize(text, { voice?; rate?; pitch? })`
  → `{ uri; durationMs }`.

## Quy tắc chung

- Không quảng cáo trong trình sửa và các màn AI đang xử lý.
- Mô hình nhỏ (tách người, mốc mặt, phong cách, làm nét) gộp vào APK; mô hình phụ đề (~57 MB) tải khi dùng lần đầu.
- Mọi xử lý chạy trên máy, ảnh và tiếng không rời khỏi máy.
- Nhãn "Tạo bằng AI" như đợt 2 cho kết quả AI làm đổi khuôn mặt hoặc tạo hình mới (phong cách tranh). Làm đẹp, tách nền,
  làm nét, phụ đề không cần nhãn.

## Ghi chú luồng E3 (bộ máy 0.3.0)

Không thêm trường nào vào `types.ts`. Đã làm cả xem trước lẫn xuất (cùng một Composition). Chưa chạy trên máy thật
hay máy ảo: CI `android-native.yml` là lần biên dịch Kotlin đầu tiên. Shader đã qua `glslangValidator` (GLSL ES 1.00).

Chỗ gần đúng, chưa bằng hẳn hợp đồng:

- Lớp video chồng cần Media3 ghép nhiều chuỗi hình (`VideoCompositorSettings`). Nếu máy hay bản Media3 không xem trước
  được nhiều chuỗi, `CompositionPlayer` sẽ báo lỗi xem trước; xuất bằng Transformer vẫn chạy. Cần thử trên máy thật.
- Chữ và nhãn dán thường luôn nằm trên lớp video (không xen theo `z`); chỉ nhãn dán có hoà trộn/mặt nạ mới xen đúng `z`
  với lớp video.
- Cùng lúc tối đa 4 lớp ghép; lớp thứ 4 chồng giờ (rãnh thứ 4) bị bỏ ở JS (`assignVideoTracks`).
- Lớp dài hơn đoạn nguồn đứng ở khung chụp cách cuối đoạn 30 ms (ảnh JPEG), mặt nạ/mặt dùng khung cuối.
- Nếu không đọc được độ dài file của lớp video (probe lỗi) mà `trimOutMs` bỏ trống, rãnh có thể lệch giờ khi file ngắn
  hơn lớp.
- Phông xanh và tách nền không áp vào mẫu lân cận của hiệu ứng nặng (nhoè, toả sáng, viền) và chuyển cảnh nhiều mẫu.
- Lớp video có `kind: 'image'` dùng ảnh tĩnh, mặt nạ/mặt lấy khung 0.
- Thon mặt là kéo ngang nửa dưới hình bầu dục mặt (không theo từng điểm đường viền); to mắt là phóng tròn quanh tâm mắt.
- Mịn da dò da theo màu (Cb/Cr) trên cả khung, không chỉ trong mặt; sáng da cũng vậy.

Dung lượng: chỉ thêm mã Kotlin và chuỗi shader, không thêm thư viện hay tài nguyên. Ước tăng APK khoảng 40–60 KB
(trước R8), dưới 30 KB sau R8.
