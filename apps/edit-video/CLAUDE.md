# Dựng Video (tên tạm): app chỉnh sửa video offline, Android trước

Quy tắc chung ở `/CLAUDE.md`. Kế hoạch MVP: tài liệu "Kế hoạch MVP app edit video offline" (Expo cho giao diện, Media3
gốc cho dựng và xuất video, không FFmpeg, ngân sách ban đầu 35 MB). Tên app chưa chốt; không dùng tên, logo hay màu của
CapCut.

## Bốn phần, mỗi phần một chủ

| Phần           | Thư mục                                                                                                                                                                      | Việc                                                                                |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| A giao diện    | `app/`, `src/ui`, `src/editor`, `src/store`, `src/i18n`, `src/templates-fonts.ts`, cấu hình gốc (`package.json`, `app.json`, `app.config.js`, `eas.json`, CI, ngân sách APK) | Màn hình, timeline, xem trước, xuất, quảng cáo                                      |
| B bộ máy video | `modules/video-engine`, `src/engine`                                                                                                                                         | Hợp đồng `Project` (`src/engine/types.ts`, `CONTRACT.md`), Media3 xem trước và xuất |
| C mẫu          | `src/templates`, `assets/templates`, `tools/template-gen`                                                                                                                    | Hơn 200 nghìn mẫu (mẫu tay + bộ sinh), tìm kiếm, `applyTemplate`                    |
| D video từ ảnh | `src/features/photo-to-video`                                                                                                                                                | Màn chọn ảnh, dựng dự án; route `app/photo-video.tsx` do A gắn                      |

Muốn phần khác đổi gì: ghi vào `REQUESTS.md` trong thư mục của phần đó, không sửa hộ.

## Dữ liệu

- Dự án lưu đúng kiểu `Project` của bộ máy (JSON, schema 1). Phần riêng của giao diện nằm ở `project.meta`
  (`ProjectMeta` trong `src/editor/model.ts`): mẫu đã dùng, độ dài file gốc để giới hạn kéo cắt, tên bài nhạc.
- Mọi thao tác chỉnh sửa là hàm thuần trong `src/editor/ops.ts` (dựa trên `src/engine/timeline.ts`), trả về chính dự án
  cũ khi không đổi gì, có kiểm thử ở `tests/edit-video-shell.test.ts`. Hoàn tác/làm lại ở `src/editor/history.ts`.
- File người dùng chọn được chuyển từ bộ nhớ tạm vào `document/media` (`persistProjectMedia`) để không mất khi máy dọn
  cache.

## Hiệu năng

- Mẫu: không nạp lúc mở app. Chỉ mục tìm kiếm dựng sau màn đầu (`warmTemplatesLater`), lưới tải 40 mã mỗi trang bằng
  FlashList, ô xem trước vẽ từ màu và chữ của mẫu (không dựng video, không ảnh mẫu).
- Phông của mẫu: 12 file TTF (khoảng 2,2 MB, mỗi gói đúng một file) chỉ copy ra máy khi áp mẫu (`prepareFonts`).
- Xem trước: bộ máy chỉ nạp lại dự án sau 150 ms không sửa; kéo timeline thì tua có giới hạn tần suất.
- Máy yếu (`lowEnd`) mặc định xuất 720p.

## Quảng cáo

- Banner cố định ngay trên thanh menu ở ba tab (`TabBarWithAd`); màn không có menu dùng `BottomAd` ở đáy (Cài đặt,
  Giấy phép, Chi tiết mẫu).
- Ba chỗ Hợp đã duyệt (ngày 18/12/2026), số đếm lưu trên máy (`useSettings`), quy tắc trong `src/monetize.ts`:
  - MREC giữa màn Xuất video khi đang xuất quá 5 giây, nút Dừng luôn nằm trên. Đây là ngoại lệ đã duyệt cho quy tắc
    banner ở đáy, chỉ dành cho màn chờ xuất.
  - Quảng cáo xen kẽ khi bấm Đóng hoặc Chia sẻ sau khi video đã lưu: bỏ qua 2 lần xuất đầu, cách nhau ít nhất 3 phút,
    tối đa một lần mỗi lần xuất. Nạp sẵn trong lúc xuất.
  - Quảng cáo có thưởng do người dùng bấm "Xem quảng cáo để mở": mở 24 giờ mẫu cao cấp (`isPremiumTemplate`), xuất 2K
    và 60 khung hình/giây, phông chữ thêm. Miễn phí luôn: 1080p, không hình mờ, nhạc cơ bản, 4 phông
    (`FREE_FONT_IDS`). Không có quảng cáo có thưởng thì mọi thứ mở sẵn.
- Không quảng cáo khi mở app, trong màn Chỉnh sửa, Video từ ảnh, hay quảng cáo gốc trong lưới mẫu.
- Mã thật: `ADMOB_EDIT_VIDEO_ANDROID_APP_ID`, `EXPO_PUBLIC_ADMOB_EDIT_VIDEO_ANDROID_{BANNER,MREC,INTERSTITIAL,REWARDED}`.
  Bản phát hành chưa có mã thật thì không hiện quảng cáo; bản thử chạy `apk-build.yml` với `ads_test` để thấy mã thử.

## Quyền riêng tư và giấy phép

- Không xin quyền đọc thư viện ảnh: chọn ảnh và video qua bộ chọn của hệ thống, lưu video bằng `saveToGallery` của
  bộ máy (MediaStore, thư mục Movies/<tên app>). Android 9 trở xuống mới cần quyền ghi. CI chặn quyền cấm theo
  `.github/permission-policy.json`.
- Micro (`RECORD_AUDIO`, Hợp duyệt 25/12/2026): chỉ cho Thu giọng lồng tiếng (`src/ui/editor/VoiceOver.tsx`), xin
  quyền lúc bấm Thu, bản thu `.m4a` mono 96 kbps ở `document/media`. Camera vẫn cấm.
- Màn "Chính sách quyền riêng tư" (`app/privacy.tsx`) đọc `src/legal/privacy.ts`; bản để đăng web là
  `legal/privacy-policy.md`, tạo lại bằng `npx tsx apps/edit-video/tools/write-legal.ts`. Ghi chú khai báo Data safety
  ở `legal/data-safety.md`. Cài đặt có nút "Tuỳ chọn quyền riêng tư" (UMP) khi vùng của người dùng cần.
- Màn Giấy phép liệt kê 12 phông từ `assets/templates/licenses.json` kèm toàn văn OFL 1.1 (`src/legal/ofl.ts`).

## AI trên máy

- Tab "AI" (`app/(tabs)/ai.tsx`) và màn `app/ai/*`: thay mặt, hoá thân, xoá phông, ảnh động 3D, hoạt hình hoá, cam kết
  dùng khuôn mặt, báo cáo. Màn công cụ không có quảng cáo. Chữ ở `src/i18n/ai.ts`.
- Module native `modules/ai-vision` (Kotlin, `vn.namapp.editvideo.ai`): ML Kit bản qua Google Play services
  (`play-services-mlkit-face-detection`, `play-services-mlkit-subject-segmentation`). Mô hình KHÔNG nằm trong APK và
  KHÔNG khai báo `com.google.mlkit.vision.DEPENDENCIES`: chỉ tải khi người dùng bấm "Tải ngay" trong công cụ
  (`ModuleInstallClient`, có tiến độ). Thêm vào APK ước ~0,4–0,5 MB (mã ML Kit + Kotlin). Hoạt hình hoá chạy CPU,
  không cần mô hình.
- JS chỉ gọi qua `src/ai/index.ts` (`aiAvailable` = false ngoài Android). Phần thuần TS, có test
  (`tests/edit-video-round2-ai.test.ts`): `mesh.ts` (điểm mốc, Procrustes, Delaunay cho thay mặt; ma trận đặt mặt vào
  khung), `scenes.ts` (18 khung hoá thân vẽ bằng đường vector M/L/C/Q/Z, native tự vẽ, không có ảnh mẫu trong APK),
  `projects.ts` (dựng dự án từ kết quả AI), `consent.ts`, `report.ts`.
- Nhãn "Tạo bằng AI": mọi dự án tạo từ công cụ AI có một TextOverlay nhãn, `meta.aiLabel = true`. Thay mặt thì
  `meta.aiLocked = true`: trình sửa phải hỏi `canRemoveOverlay()` trước khi cho xoá lớp chữ và gọi `syncAiLabel()` sau
  khi đổi độ dài video.
- Thay mặt và hoá thân cần màn cam kết (`/ai/consent`) trước lần dùng đầu: mặt của mình hoặc đã được đồng ý, không giả
  mạo, lừa đảo, khiêu dâm, bắt nạt. Lưu ở store `ev-ai` (`src/ai/store.ts`).
- Báo cáo (`/ai/report`): lý do + ghi chú, không kèm ảnh, vào hàng chờ `outbox` kind `ai-report`, gửi khi có máy chủ.
- Ảnh kết quả nằm ở `cache/ai` (tự xoá sau 2 ngày); khi thành dự án thì chuyển sang `document/ai`, tab AI dọn file
  không còn dự án nào dùng (`cleanUnusedAiFiles`).
- Xoá phông mở từ trình sửa với `/ai/remove-bg?projectId=<id>` thì có nút đặt người đã tách vào dự án đó làm nhãn dán.

## Đợt 2 (cạnh tranh CapCut)

Phân việc và hợp đồng chung: `ROUND2.md`, `src/engine/CONTRACT.md` mục "Đợt 2". Tóm tắt:

- Bộ máy 0.2.0: 22 hiệu ứng hình trong một lượt GPU (tối đa 3 mỗi đoạn), lật, hoạt ảnh vào/ra, rãnh hiệu ứng
  (`Project.effects`), chuyển động lớp (`OverlayBase.motion`). `validateProject` từ chối dữ liệu sai giới hạn.
- Trình sửa luôn nền tối, thanh công cụ theo nhóm, timeline nhiều rãnh, nhãn dán emoji (lớp chữ, 0 KB), 30 mẫu chữ,
  kéo/véo lớp trên khung xem trước, dừng hình. Mọi thay đổi đi qua `apply` trong `src/editor/history.ts`.
- Nhãn "Tạo bằng AI": `apply` luôn chạy `guardAiLabel`, nên nhãn của ảnh thay mặt không gỡ hay sửa được và mọi nhãn
  AI luôn phủ hết video. Đừng ghi `project` bỏ qua `apply`.
- Trang chủ có lưới công cụ AI, xem trước mẫu động (tối đa 4 cái chạy cùng lúc), dùng mẫu theo ô, dự án dạng lưới,
  khớp nhịp nhạc (`src/beat`).

## Đợt 3 (chất lượng trước dung lượng)

Phân việc, hợp đồng và ghi chú từng luồng: `ROUND3.md`. Tóm tắt:

- Bộ máy 0.3.0: lớp video chồng (tối đa 4 lớp cùng lúc), hoà trộn, mặt nạ hình, phông xanh, tách nền theo `.evmask`,
  làm đẹp (mịn, sáng da; thon mặt, to mắt theo `.evface`), làm nét/giảm nhiễu, phụ đề sáng từng chữ, nhãn dán lặp.
- Thị giác AI: `analyzeVideo` ra `.evmask`/`.evface` (lưu ở `files/ai-tracks`), phong cách tranh và làm nét ảnh 4 lần.
  Mô hình gộp ~4,3 MB, trong đó tìm mặt BlazeFace 1,1 MB dùng khi mô-đun ML Kit chưa tải (làm đẹp chạy không mạng).
  Bộ chạy LiteRT 1.4.0 gộp sẵn trong APK (~4,2 MB, Hợp duyệt 26/12/2026) vì bản qua Google Play services phải tải khi
  dùng lần đầu và hỏng khi không có mạng. `.tflite` không nén (`plugins/with-nocompress-models`).
- Giọng nói (`modules/speech`): whisper.cpp 1.9.1 tự dịch máy. Mô hình phụ đề ~57 MB gộp sẵn trong APK (Hợp duyệt
  01/01/2027, phụ đề chạy không mạng ngay từ đầu): CI tải bằng `.github/scripts/fetch-caption-model.sh` (lưu đệm
  `actions/cache`, không commit), đặt ở `assets/speech/*.ggml` không nén, native đọc thẳng từ APK bằng fd (không chép
  ra máy). Bản dựng tay không có file đó thì vẫn mời tải như cũ. Đọc chữ bằng TextToSpeech của máy.
- Tài nguyên: 40 phông (28 mới, đã cắt còn Latin + Việt), 40 màu phim LUT, 120 nhãn dán vector. Giao diện gọi V và S
  qua `src/editor/round3-bridge.ts` và ẩn nút khi module không có.

## Còn dở

- Bộ máy gốc (phần B): khi chưa có, xem trước hiện khung tĩnh và màn xuất báo chưa sẵn sàng.
- Tên app, biểu tượng thật, giá gói bỏ quảng cáo (`PRICE_*` để trống).

## Dung lượng

Từ 18/12/2026 chủ app ưu tiên chất lượng hơn giới hạn 35 MB: ngân sách nâng lên 100 MB (`.github/apk-budget.json`)
để gộp sẵn mô hình AI và tài nguyên. Ngày 01/01/2027 nâng lên 135 MB để gộp mô hình phụ đề ~57 MB. Vẫn không gộp
thứ không dùng và ghi dung lượng của mỗi thứ thêm vào.

## Số đo APK

| Ngày       | Bản       | Dung lượng (arm64) | Ghi chú                               |
| ---------- | --------- | ------------------ | ------------------------------------- |
| 18/12/2026 | 0.1.0 thử | 27,9 MB            | Bản ghép 4 phần đầu tiên              |
| 18/12/2026 | đợt 2 thử | 28,3 MB            | Hiệu ứng, trình sửa mới, AI trên máy  |
| 20/12/2026 | PR #43    | 40,2 MB            | Đợt 3, mẫu có ảnh, 8 bài nhạc         |
| 20/12/2026 | PR #44    | 67,2 MB            | 100 bài nhạc (+20 MB), LiteRT gộp sẵn |
| 01/01/2027 | PR #57    | 126,3 MB           | Mô hình phụ đề gộp sẵn (+58,3 MB)     |
| 02/01/2027 | PR #57    | 127,3 MB           | Tìm mặt BlazeFace gộp sẵn (+1,1 MB)   |
