# Hợp đồng bộ máy video (phần B)

Phiên bản schema: **1**. Nguồn sự thật là code: [`types.ts`](types.ts) (kiểu dữ liệu), [`index.ts`](index.ts) (API),
[`timeline.ts`](timeline.ts) (phép tính thời gian dùng chung), [`catalog.ts`](catalog.ts) (mã hiệu ứng).
File này giải thích cách dùng và ghi lại mọi thay đổi.

Nhánh của phần B: `claude/project-thread-xj2ckh`. Các phần khác đọc từ nhánh đó cho tới khi PR vào `main`.

## Ai sở hữu gì

| Phần | Thư mục                                                              |
| ---- | -------------------------------------------------------------------- |
| A    | cấu hình gốc `apps/edit-video/*`, `app/`, giao diện                  |
| B    | `apps/edit-video/modules/video-engine`, `apps/edit-video/src/engine` |
| C    | `src/templates`, `assets/templates`, `tools/template-gen`            |
| D    | `src/features/photo-to-video`                                        |

Chỉ nhập từ `src/engine` (file `index.ts`), không gọi native trực tiếp.

## Mô hình dự án

- Thời gian: ms, số nguyên. Toạ độ: tỉ lệ khung 0..1 tính từ góc trên trái. Màu `#RRGGBB` / `#AARRGGBB`.
- `Project.main`: lớp video chính, các clip `video` hoặc `image` nối tiếp, không có khoảng trống.
  - Video: `trimInMs`, `trimOutMs` (theo file gốc), `speed` 0,25–4. Độ dài trên timeline = (trimOut − trimIn) / speed.
  - Ảnh: `durationMs`, `decodeMaxPx` (tuỳ chọn).
  - `fit` `cover` (mặc định) hoặc `contain`; `transform` tĩnh hoặc `motion.keyframes` (scale, x, y, rotation theo thời gian clip).
  - `background` riêng của clip (màu hoặc `blur`) hiện ra ở chỗ clip không phủ kín khung.
  - `transitionOut`: chuyển cảnh sang clip sau.
- `Project.overlays`: chữ và sticker theo thời gian dự án (`startMs`, `endMs`), `position` là tâm lớp.
- `Project.audio`: nhạc, giọng, hiệu ứng âm thanh: `startMs` trên timeline, đoạn nguồn `trimInMs..trimOutMs`,
  `durationMs` trên timeline (tuỳ chọn), `loop`, `volume`, `fadeInMs`, `fadeOutMs`.
- `Project.filter`: bộ lọc chung, áp sau bộ lọc của clip.
- Độ dài video = tổng lớp chính. Chữ và nhạc dài hơn bị cắt.

### Chuyển cảnh (bản 1)

Chuyển cảnh **không chồng hai clip** và **không làm đổi độ dài video**: nửa đầu chạy trên cuối clip trước, nửa sau
trên đầu clip sau (ví dụ `fade-black`: clip trước tối dần, clip sau sáng dần). Độ dài thật bị giới hạn bởi nửa clip
ngắn hơn: dùng `transitionDurationMs()`. Hoà tan chồng hình thật (`capabilities().overlappingTransitions`) để sau,
khi Media3 xem trước được nhiều lớp video; khi đó dữ liệu dự án giữ nguyên.

Mã có sẵn: `TRANSITIONS` trong `catalog.ts`. `dissolve` bản 1 vẽ như `fade`.

### Bộ lọc

`Filter.preset` lấy từ `FILTER_PRESETS` (24 bộ, toàn tham số màu, không tốn dung lượng), `intensity` 0..1,
`adjust` cộng thêm (độ sáng, tương phản, bão hoà, nhiệt độ màu, tint, hue, vignette), `lut` là ảnh LUT dải ngang
(N² × N). Thêm bộ lọc mới: thêm vào `FILTER_PRESETS`, không cần đụng native.

### Chữ

`TextStyle`: font (URI file .ttf), cỡ theo chiều cao khung, màu, đậm, nghiêng, căn lề, viền, bóng, hộp nền,
bề rộng tối đa. Hiệu ứng vào/ra: `TEXT_ANIMATIONS`. Vị trí hay dùng: `TEXT_POSITIONS` (top, center, bottom).
Kiểu chữ dựng sẵn (preset) là việc của phần C: preset chỉ là một `TextStyle` + hiệu ứng.

## API (`src/engine/index.ts`)

| Hàm                                                   | Ý nghĩa                                                              |
| ----------------------------------------------------- | -------------------------------------------------------------------- |
| `engineAvailable`                                     | `false` trên iOS, web, Expo Go                                       |
| `capabilities()`                                      | Engine làm được gì, máy có yếu không (`lowEndDevice` → đề xuất 720p) |
| `probe(uri)`                                          | Kích thước (đã xoay), độ dài, có tiếng, fps                          |
| `thumbnails({uri, timesMs, height})`                  | Ảnh nhỏ JPEG cho dải timeline, có cache trên đĩa                     |
| `waveform({uri, trimInMs, trimOutMs, buckets})`       | Biên độ 0..1 cho timeline nhạc                                       |
| `preview.load(project, startMs)`                      | Nạp/nạp lại dự án vào trình phát (debounce ~150 ms khi đang sửa)     |
| `preview.play/pause/seek/setScrubbing/status/release` | Điều khiển trình phát                                                |
| `preview.onStatus(cb)` / `preview.onError(cb)`        | Trạng thái và vị trí (~10 lần/giây khi phát), lỗi                    |
| `<VideoPreview style />`                              | Khung hình của trình phát, một cái mỗi màn hình                      |
| `exportVideo(project, options, onProgress)`           | Xuất .mp4 (H.264 mặc định, phần cứng). Trả `{jobId, done, cancel}`   |
| `clearCache()`                                        | Xoá cache của engine                                                 |

Lỗi luôn là `VideoEngineError` với `code` ổn định (`EngineErrorCode` trong `types.ts`).

Xuất: `resolution` là cạnh ngắn (`720p`, `1080p`…), kích thước dùng `canvasSize(aspect, resolution)`. File ra nằm ở
cache nếu không đưa `outputPath`; phần A tự lưu vào thư viện ảnh.

Phép tính dùng chung (`timeline.ts`): `clipDurationMs`, `clipStartsMs`, `projectDurationMs`, `clipAt`,
`sourceTimeMs`, `transitionDurationMs`, `splitClip`, `trimVideoClip`, `setImageDuration`, `setClipSpeed`,
`moveClip`, `removeClip`, `duplicateClip`, `evalKeyframes`, `clipTransformAt`, `kenBurns`, `rectToTransform`,
`canvasSize`, `defaultBitrate`, `validateProject`, `emptyProject`.

## Cách bản Android chạy (Media3 1.11)

- Một trình phát xem trước cho cả app. `<VideoPreview>` tự gắn vào trình phát khi hiện lên và tự thêm viền đen nếu
  ô bên JS lệch tỉ lệ khung dự án. Xem trước dựng ở cạnh ngắn 720 (540 trên máy yếu); xuất theo `resolution`.
- `preview.load` dựng dự án ở luồng nền (ảnh được thu nhỏ và lưu cache trước), nên gọi lại sau mỗi lần sửa xong
  (debounce) là đủ, không chặn giao diện.
- Mỗi lần chỉ xuất một video (`BUSY` nếu đang xuất). Xuất tự dừng xem trước. Thiếu chỗ trống báo `NO_SPACE` trước khi
  bắt đầu. Tiến độ `-1` nghĩa là chưa ước được.
- Mỗi clip vẽ bằng một shader một lượt (khung, chuyển động, nền, màu, LUT, viền tối, chuyển cảnh) để máy yếu vẫn mượt.
  Chuyển cảnh nằm ở mép clip (clip trước đi ra, clip sau đi vào), chưa chồng hình hai clip.
- Chưa có: phát ngược (`reverse` bị bỏ qua), LUT dạng file `.cube` (dùng ảnh PNG dải N²×N như ghi ở `types.ts`).

## Ghi chú cho phần D (video từ ảnh)

- Khung máy dạng "vùng ảnh hiện ra" (`rect`): đổi bằng `rectToTransform(rect, srcAspect, canvasAspect)` thành
  keyframe; `t` 0..1 → `atMs = t × durationMs`. Rect vượt ra ngoài ảnh thì scale < 1 và `background: {type: 'blur'}`.
- Chuyển cảnh của D (`transitionIn` trên clip sau) = `transitionOut` trên clip trước. Mã: `zoomFade` → `zoom-fade`,
  `slideLeft` → `slide-left`, `slideUp` → `slide-up`, `zoomIn` → `zoom-in`, các mã còn lại giữ nguyên chữ thường.
- Nhạc: `sourceStartMs` → `trimInMs`, `trimOutMs` = hết file (hoặc `trimInMs + durationMs`), `durationMs` giữ nguyên.
- Chữ: `position 'top'|'center'|'bottom'` → `TEXT_POSITIONS`, `durationMs` → `endMs = startMs + durationMs`.
- `decodeMaxPx` có trên clip ảnh.

## Cần phần A làm (cấu hình gốc)

Xem `REQUESTS.md` trong thư mục module: `apps/edit-video/modules/video-engine/REQUESTS.md`.

## Thay đổi

- 2026-12-17: bản đầu (schema 1). Thêm `dissolve`, `whip`, `zoom-fade`, `background` theo clip, `decodeMaxPx`,
  `AudioClip.durationMs`, `rectToTransform`, `TEXT_POSITIONS` theo yêu cầu phần D.
- 2026-12-17: bản Android đầu tiên (Kotlin, Media3), ghi chú cách chạy ở trên.
