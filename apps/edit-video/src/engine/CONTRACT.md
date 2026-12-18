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
`canvasSize`, `defaultBitrate`, `validateProject`, `emptyProject`. Đợt 2: `normalizeProject`, `normalizeEffect`,
`clipAnimationWindow`, `evalOverlayMotion`, `activeEffectsAt` (xem mục Đợt 2).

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

## Đợt 2 (engine 0.2.0, schema vẫn 1)

Trường mới đều tuỳ chọn, dự án cũ mở được như trước. Mặc định điền ở `normalizeProject()` (timeline.ts), và
`resolveForEngine()` gọi nó trước khi gửi xuống native.

| Trường                                      | Ý nghĩa, giới hạn                                                                                                                                                           |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MainClip.flipH`, `flipV`                   | Lật ảnh nguồn trước khi đặt vào khung (cả nền mờ). Mặc định `false`.                                                                                                        |
| `MainClip.effects: VideoEffect[]`           | Tối đa 3 (`MAX_EFFECTS_PER_CLIP`), áp theo thứ tự sau bộ lọc của clip. Mã trong `VIDEO_EFFECTS` (22 mã). `intensity` 0..1 (mặc định 0.6), `speed` 0,25..4 (mặc định 1).     |
| `MainClip.animationIn`, `animationOut`      | Mã trong `CLIP_ANIMATIONS`. `durationMs` mặc định 500, mỗi cái không quá nửa clip: dùng `clipAnimationWindow(clip)`. Chạy cùng chuyển cảnh (chuyển cảnh bọc ngoài).         |
| `OverlayBase.motion`                        | Keyframe như của clip, `atMs` tính từ `startMs` của lớp. x, y cộng vào `position`; scale nhân; rotation cộng. Dùng `evalOverlayMotion(overlay, timeMs)` để vẽ giống engine. |
| `Project.effects: TimedEffect[]`            | Rãnh hiệu ứng cho cả khung, theo thời gian dự án `[startMs, endMs)`, áp sau bộ lọc chung. Cùng lúc tối đa 3 (xếp theo `startMs`): `activeEffectsAt(project, timeMs)`.       |
| `capabilities().effects/clipAnimations/...` | Engine 0.2.0 báo đủ 22 hiệu ứng, 12 hoạt ảnh, `overlayMotion: true`. Engine cũ và nền không có engine: `[]` / `false`, giao diện ẩn nút tương ứng.                          |

`validateProject` báo lỗi khi: quá 3 hiệu ứng trên một clip, mã hiệu ứng hay hoạt ảnh lạ, `intensity` ngoài 0..1,
`speed` ngoài 0,25..4, hoạt ảnh có `durationMs` âm, `TimedEffect` thiếu/trùng `id`, `startMs` âm hoặc `endMs ≤ startMs`,
keyframe của lớp có `atMs` âm.

Hàm mới trong `timeline.ts`:

```ts
normalizeProject(project: Project): Project
normalizeEffect<T extends VideoEffect>(effect: T): T & Required<VideoEffect>
isVideoEffectType(type: string): type is VideoEffectType
clipAnimationWindow(clip: MainClip, durationMs = clipDurationMs(clip)): { inMs: number; outMs: number }
evalOverlayMotion(overlay, timeMs /* thời gian DỰ ÁN */): { x: number; y: number; scale: number; rotation: number }
activeEffectsAt(project, timeMs): TimedEffect[] // tối đa MAX_ACTIVE_TIMED_EFFECTS = 3
```

`evalOverlayMotion` trả vị trí tâm, phóng, xoay đã cộng chuyển động, chưa tính hoạt ảnh vào/ra của lớp.

### Cách native vẽ (ClipEffect.kt)

- Vẫn MỘT lượt GPU cho mỗi clip. Thứ tự một điểm ảnh: chuyển cảnh → hoạt ảnh vào/ra → biến dạng toạ độ (rung, nhịp
  phóng, nhịp tim, gương, bốn ô, ô vuông, nhiễu sóng, VHS) → lấy mẫu (clip đặt vào khung theo cover/contain và
  chuyển động, nên hiệu ứng lấy mẫu lân cận vẫn đúng chỗ) → đổi màu (hạt phim, phim xưa, tranh khối, âm bản, nhấp nháy,
  chớp trắng đen, lọt sáng, cầu vồng, phần màu của VHS và nhịp tim) → tối góc, mờ đầu/cuối.
- Hiệu ứng nặng (nhoè 12 mẫu, toả sáng 12, hoạt hình/phác hoạ/neon Sobel 8): mỗi khung chỉ chạy hiệu ứng nặng ĐẦU TIÊN
  của clip; cái nặng thứ hai trong cùng clip bị bỏ phần lấy mẫu. Máy yếu khi xem trước lấy nửa số mẫu (6 / chữ thập 4);
  xuất luôn đủ mẫu. Trong chuyển cảnh nhiều mẫu (nhoè, nhiễu sóng, lướt nhanh) các mẫu phụ bỏ phần nặng.
- Hiệu ứng có nhịp dùng thời gian tính từ đầu clip (hiệu ứng clip) hoặc từ `startMs` (rãnh hiệu ứng), nhân `speed`.
- Hoạt ảnh vào/ra dịch, phóng, xoay cả khung của clip (lộ đen ở chỗ trống, giống chuyển cảnh), `fade` làm tối dần,
  `blur-in` dùng nhoè đĩa (không chạy nếu clip đã có hiệu ứng nặng).
- Rãnh hiệu ứng chạy trong lượt dùng chung (sau bộ lọc chung, trước chữ và sticker). Có hiệu ứng thì lượt dùng chung
  luôn được thêm.
- Chữ và sticker: chuyển động tính trong `getOverlaySettings` mỗi khung (Overlays.kt), không vẽ lại Bitmap.

## Đợt 3 (engine 0.3.0, schema vẫn 1)

Trường đã chốt trong `types.ts` (tìm "Đợt 3"). Mặc định và giới hạn ở `layers.ts` (`normalize*`, `check*`), gọi từ
`normalizeProject` và `validateProject`. Hàm thuần dùng được ở giao diện (giống hệt công thức native):

```ts
evalOverlayLoop(loop, elapsedMs /* tính từ startMs của lớp */): { dx; dy; scale; rotation; alpha }
activeWordIndex(words, timeMs /* thời gian DỰ ÁN */): number // -1 nếu không có chữ đang đọc
captionWordRanges(text, words): [from, to][] // [-1, -1] nếu chữ không có trong text
videoOverlaySourceMs(overlay, timeMs): number // thời điểm trong file gốc, hết đoạn thì đứng ở cuối
assignVideoTracks(overlays): number[] // rãnh 0..2 của từng lớp video, -1 = bị bỏ
parseEvmaskHeader(bytes) / readEvmaskIndex(bytes) / evmaskFrameAt(times, sourceMs)
```

- Lớp video (`VideoOverlay`): tối đa 3 rãnh (`MAX_VIDEO_TRACKS`); lớp không chồng giờ dùng chung rãnh, lớp thứ 4 chồng
  giờ bị bỏ khi xem trước/xuất. Cùng lúc vẽ tối đa 4 lớp ghép (`MAX_LAYER_SLOTS`: lớp video + nhãn dán có hoà trộn hay
  mặt nạ), thừa thì giữ 4 lớp trên cùng. Nhãn dán có hoà trộn/mặt nạ: tối đa 8 cái mỗi dự án, cái thứ 9 trở đi vẽ thường.
- Lớp video dài hơn đoạn nguồn thì đứng ở khung cuối. `trimOutMs` bỏ trống = tới hết file hoặc đủ độ dài lớp.
- Làm đẹp không có `track` thì chỉ mịn da và sáng da; có `track` (.evface) mới thon mặt, to mắt.
- `capabilities()` của engine 0.3.0 báo `videoOverlays`, `chromaKey`, `cutout`, `beauty`, `captionWords` = true,
  `blendModes`, `maskShapes`, `overlayLoops` đủ danh mục. Engine cũ: `false` / `[]`.

### Cách native vẽ (đợt 3)

- Clip lớp chính: vẫn MỘT lượt GPU (ClipEffect.kt). Lấy mẫu nguồn chính: thon mặt/to mắt (dời toạ độ) → giảm nhiễu và
  mịn da (lọc song phương 8 mẫu) → làm nét (unsharp 4 mẫu) → sáng da → phông xanh (khoá Cb/Cr, khử viền) → mặt nạ
  .evmask (texture xám, chỉ tải lại khi đổi khung) → nền thay thế (trong suốt = nền khung, màu, mờ nền gốc 10 mẫu, ảnh
  phủ kín). Mẫu lân cận của hiệu ứng nặng (nhoè, viền) và chuyển cảnh không chạy các bước này.
- Lớp video: mỗi rãnh một chuỗi Media3 phủ kín cả video (chỗ trống là ảnh đệm 16×16). Mỗi lớp chạy cùng ClipEffect ở
  chế độ ô (`layerTile`): ra ảnh rộng gấp đôi, nửa trái màu, nửa phải độ phủ. Bộ ghép (`AtlasCompositorSettings`)
  đặt lớp chính và các ô vào một ảnh ghép không chồng nhau; lượt ghép (`CompositeEffect`, Layers.kt) đọc ảnh ghép và vẽ
  ra khung dự án trong MỘT lượt: vị trí theo thời gian (hoạt ảnh vào/ra, keyframe, chuyển động lặp), hoà trộn, mặt nạ
  hình học, bo góc, viền. Sau đó mới tới bộ lọc chung, rãnh hiệu ứng, mờ đầu/cuối, rồi chữ và nhãn dán thường.
- Chữ và nhãn dán thường (OverlayEffect) vẽ trên mọi lớp ghép, không xen theo z với lớp video.
- Phụ đề từng chữ: Bitmap chữ chỉ vẽ lại khi đổi chữ đang đọc; chữ đang đọc vẽ đè bằng `activeColor`, phóng
  `activeScale` tại chỗ (bố cục câu không nhảy).

## Cần phần A làm (cấu hình gốc)

Xem `REQUESTS.md` trong thư mục module: `apps/edit-video/modules/video-engine/REQUESTS.md`.

## Thay đổi

- 2026-12-17: bản đầu (schema 1). Thêm `dissolve`, `whip`, `zoom-fade`, `background` theo clip, `decodeMaxPx`,
  `AudioClip.durationMs`, `rectToTransform`, `TEXT_POSITIONS` theo yêu cầu phần D.
- 2026-12-17: bản Android đầu tiên (Kotlin, Media3), ghi chú cách chạy ở trên.
- 2026-12-18: đợt 2, engine 0.2.0: 22 hiệu ứng hình, lật, hoạt ảnh vào/ra của clip, rãnh hiệu ứng, chuyển động lớp
  chữ/sticker. Sửa lỗi shader không gắn uniform trước khi vẽ (`bindAttributesAndUniforms`).
- 2026-12-18: đợt 3, engine 0.3.0: lớp video chồng (ảnh ghép + lượt ghép), 10 chế độ hoà trộn, 6 mặt nạ hình học,
  phông xanh, tách nền theo .evmask, làm đẹp (.evface), làm nét/giảm nhiễu, phụ đề từng chữ, 8 chuyển động lặp.
