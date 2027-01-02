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
- Mô hình nhỏ (tách người, mốc mặt, phong cách, làm nét) gộp vào APK; mô hình phụ đề (~57 MB) ban đầu tải khi dùng lần đầu, từ 01/01/2027 gộp sẵn trong APK.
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

## Ghi chú luồng V (thị giác AI)

### Hàm đã có trong `src/ai/index.ts`

- `analyzeVideo(uri, { mask, face, trimInMs?, trimOutMs? }, onProgress?)` → `{ maskUri?, faceUri? }`. `onProgress(percent,
stage)` với `stage` = `'model'` (tải bộ tìm mặt ML Kit qua Google Play lần đầu, chỉ khi `face`) hoặc `'analyze'`.
  Huỷ: `cancelAnalyzeVideo()` (ném AiError `CANCELLED`). Các lần gọi chạy lần lượt. Ảnh tĩnh cũng nhận: một khung ở
  0 ms (`.evmask` N = 1, fps ghi 1).
- `styleImage(uri, styleId, { strength? })` → `{ uri, width, height }` (JPEG, cạnh dài ≤ 960). `STYLE_PRESETS` 11 mẫu,
  `DEFAULT_STYLE_ID`, `findStyle`, ảnh nhỏ `STYLE_THUMBS` (`src/ai/styleThumbs.ts`).
- `enhanceImage(uri, onProgress?)` → `{ uri, width, height, gpu, method }`, `method` = `'ai'` (Real-ESRGAN) hoặc `'basic'`.
  Huỷ: `cancelEnhance()`.
- `visionAvailable` (= có module native, chỉ Android). Không có native: mọi hàm ném `UNAVAILABLE`.
- Hàm thuần đọc/ghi rãnh cho engine và kiểm thử: `src/ai/tracks.ts` (`indexEvmask`, `maskFrameAt`, `parseFaceTrack`,
  `faceTrackAt`, `stillFaceTrack`…).

### Rãnh phân tích

- File ở `files/ai-tracks/<băm>.evmask|.evface` (thư mục document, KHÔNG phải cache): dự án dùng lâu dài, hệ điều hành
  không được xoá. Tên theo băm SHA-1 của uri + đoạn cắt + phiên bản cách phân tích, nên gọi lại cùng đoạn trả ngay file
  cũ. Chưa có việc dọn rãnh không còn dự án nào dùng: luồng giao diện có thể thêm sau (giống `cleanUnusedAiFiles`).
- Mặt nạ: phân tích khung cạnh dài 640 px, mô hình 256×256 (video dọc/vuông) hay 256×144 (ngang hơn 1,3), làm chắc mép
  và mượt theo thời gian, ghi cạnh dài 256. Mốc mặt: ML Kit chế độ nhanh có đường viền; mặt phụ chạy lại trên vùng cắt;
  thứ tự mặt giữ ổn định giữa các mẫu. `le` là mắt trái của người (thường ở bên phải ảnh) như ML Kit; `r` của mắt chuẩn
  hoá theo bề rộng khung.
- Đọc khung: MediaCodec + OpenGL (một lần giải mã); hỏng giữa chừng thì đọc tiếp bằng MediaMetadataRetriever từ mốc chưa
  có.

### Mô hình gộp trong APK (`modules/ai-vision/android/src/main/assets/ai-vision/`)

| File                                | Cỡ          | Nguồn                                                                                                                                                                                                                                                 | Giấy phép                             |
| ----------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `selfie_segmenter.tflite`           | 249 537 B   | MediaPipe, `storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite` (nguyên bản)                                                                                                             | Apache 2.0                            |
| `selfie_segmenter_landscape.tflite` | 250 177 B   | MediaPipe, `…/selfie_segmenter_landscape/float16/latest/selfie_segmenter_landscape.tflite` (nguyên bản; đầu ra tên `segment_back` nhưng là người)                                                                                                     | Apache 2.0                            |
| `face_detection_full_range.tflite`  | 1 083 786 B | MediaPipe BlazeFace tầm xa, `storage.googleapis.com/mediapipe-assets/face_detection_full_range.tflite` (nguyên bản, SHA-256 `3698b18f…`); làm đẹp mặt khi mô-đun ML Kit chưa tải                                                                      | Apache 2.0                            |
| `style_transfer.tflite`             | 400 892 B   | Magenta arbitrary image stylization v1, `storage.googleapis.com/download.tensorflow.org/models/tflite/arbitrary_style_transfer/style_transfer_f16_384.tflite`, dựng lại để nhận cỡ ảnh bất kỳ (`tools/rebuild_style.py`)                              | Apache 2.0                            |
| `styles.json`                       | 9 292 B     | 11 véc-tơ phong cách tính sẵn bằng `style_predict_f16_256.tflite` (4,7 MB, cùng nguồn, KHÔNG gộp) từ 7 tranh phạm vi công cộng + 4 ảnh tự vẽ (`tools/bottlenecks.py`, `tools/synth_styles.py`)                                                        | Apache 2.0 (mô hình); tranh công cộng |
| `realesr_x4v3.tflite`               | 2 469 668 B | Real-ESRGAN general x4v3 + wdn-x4v3 trộn 0,5 (như mặc định), `github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesr-general-x4v3.pth` và `realesr-general-wdn-x4v3.pth`, chuyển sang TFLite float16 ô 192×192 (`tools/convert_esrgan.py`) | BSD-3-Clause (Xintao Wang)            |
| `src/ai/style-thumbs/*.webp`        | ~45 KB      | Ảnh nhỏ 128 px của các mẫu tranh                                                                                                                                                                                                                      | Phạm vi công cộng / tự vẽ             |

Tổng mô hình ~3,2 MB. Bộ chạy TFLite lấy từ Google Play services (`play-services-tflite-java/gpu` 16.4.0), không gộp
`.so` (bản gộp nặng thêm ~5,4 MB và .so chưa căn 16 KB). Ước APK arm64 tăng khoảng 3,5–3,7 MB (mô hình + ~0,2 MB mã).
Máy không có Play services: tách người/phong cách báo `MODEL_NOT_READY`; làm nét lùi về cách thường (`method: 'basic'`).

### Việc cho luồng khác

- Giao diện (luồng R / A): thêm `style` (icon `feather` hay `image`) và `enhance` (icon `maximize`) vào danh sách
  `TOOLS` của tab AI `app/(tabs)/ai.tsx` và lưới công cụ trang chủ `app/(tabs)/home.tsx` (route `/ai/style`,
  `/ai/enhance`; chữ ở `ai.tools.style` / `ai.tools.enhance`). Hai file đó không thuộc luồng V nên chưa sửa.
- Cấu hình app: nên giữ `.tflite` không nén trong APK (`android.aaptOptions.noCompress` / `androidResources.noCompress`
  của app) để mmap thẳng; nếu bị nén thì `Tflite.kt` tự đọc ra bộ nhớ (chậm hơn chút, tốn RAM bằng cỡ mô hình).
- Màn chờ phân tích trong trình sửa: chữ có sẵn ở `ai.analyze` (`src/i18n/ai.ts`). Không quảng cáo trong lúc phân tích.
- Chưa chạy trên máy thật hay máy ảo (môi trường không có Android SDK): mã Kotlin mới cần CI `android-native.yml`
  biên dịch và thử.
