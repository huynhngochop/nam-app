# Hợp đồng kho template (phần C)

Phần A (giao diện) và phần D (video từ ảnh) chỉ import từ `src/templates` (file `index.ts`). Mọi hàm chạy không cần mạng.

## Có gì trong kho

- **42 mẫu thiết kế tay** (`h-001`…), đủ 16 chủ đề. Định dạng sẵn cho 300 mẫu: thêm khối vào `data/hand-*.ts`.
- **200.000 mẫu sinh** (`g1-0` … `g1-199999`), tính ra từ mã, không lưu dữ liệu. Không gian tổ hợp hợp lệ
  khoảng 686 triệu; kho hiện 200.000 mẫu không trùng nhau (đã kiểm tra hết).
- Thư viện: 40 chuyển cảnh, 60 bộ lọc, 30 hiệu ứng chữ, 12 font có dấu tiếng Việt (OFL), 24 bảng màu,
  12 chuyển động, 10 bố cục chữ, 50 nhịp, 12 tâm trạng, 16 chủ đề.
- Dung lượng: 52,7 KB JS (17,8 KB nén). Font 12 file TTF khoảng 1,8 MB (APK nén còn chừng 1 MB). Chưa có nhạc.

## API

```ts
import {
  warmTemplateIndex,
  listTemplates,
  themeCounts,
  suggestForMedia,
  parseQuery,
  templateCard,
  getTemplate,
  templateCount,
  applyTemplate,
  restyleProject,
  clipLengthMs,
  THEMES,
  MOODS,
  FONTS,
  ASPECTS,
  ASPECT_NAMES,
  MUSIC,
} from '../src/templates';
```

| Hàm                                                            | Dùng để                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `warmTemplateIndex()`                                          | Dựng chỉ mục tìm kiếm (~1 MB bộ nhớ, chia khúc). Gọi sau màn đầu: `InteractionManager.runAfterInteractions(() => warmTemplateIndex())`. Các hàm tìm tự gọi nếu chưa dựng.                                                                                                                                                                                 |
| `listTemplates(query, offset, limit)`                          | Trang mã template (mẫu tay trước). `query`: `text` (tiếng Việt có dấu hoặc không: "sinh nhật dọc ngắn"), `theme`, `mood`, `aspect`, `minSlots`/`maxSlots`, `minDurationMs`/`maxDurationMs`, `featuredOnly`. Trả `{ ids, total }`.                                                                                                                         |
| `themeCounts()`                                                | Số mẫu mỗi chủ đề, cho hàng chip chủ đề.                                                                                                                                                                                                                                                                                                                  |
| `suggestForMedia({ count, aspect?, theme?, mood?, limit? })`   | Mẫu có số ô gần với số ảnh/video người dùng chọn.                                                                                                                                                                                                                                                                                                         |
| `templateCard(id)`                                             | Thông tin nhẹ để vẽ ô lưới: tên, chủ đề, màu, chữ tiêu đề, font, số ô, độ dài. Không dựng video. Dùng với FlashList, `keyExtractor = id`.                                                                                                                                                                                                                 |
| `getTemplate(id)`                                              | Template đầy đủ (ô, chữ, mã hiệu ứng). `null` nếu mã sai.                                                                                                                                                                                                                                                                                                 |
| `applyTemplate(template, media, opts)`                         | Ra `Project` đúng `src/engine/types.ts` (schema 1). `media`: `{ uri, kind: 'image' \| 'video', durationMs? }` (video bắt buộc có `durationMs` từ `probe()`). `opts.texts` thay chữ mẫu, `opts.music` `{ uri, durationMs, volume? }`, `opts.resolveFont(fontId)` trả URI file font, `opts.fit` `'repeat'`/`'trim'`, `opts.extend`, `opts.filterIntensity`. |
| `restyleProject(project, template, opts)`                      | Cho phần D: khoác bộ lọc, chuyển cảnh, màu nền, kiểu và hiệu ứng chữ của template lên Project đã dựng; giữ clip, thời lượng, chuyển động, chữ, nhạc.                                                                                                                                                                                                      |
| `previewSpec(id)`                                              | Kịch bản xem trước động cho ô mẫu (đợt 2): các cảnh theo ô (tối đa 6, mỗi cảnh 0,65–1,3 giây), kiểu vào cảnh theo chuyển cảnh của mẫu, hiệu ứng chữ tiêu đề. Giao diện vẽ bằng khối màu + Animated, không dựng video.                                                                                                                                     |
| `trendingIds(week, n)`, `trendingThemes(week)`, `weekIndex(d)` | Mục "Xu hướng" ở trang chủ (đợt 2): mẫu và chủ đề xoay vòng theo tuần, ổn định trong tuần, không cần mạng.                                                                                                                                                                                                                                                |
| `templateCount()`                                              | `{ hand, generated, total }` để hiện "200.042 mẫu".                                                                                                                                                                                                                                                                                                       |

`project.meta` có `templateId`, `templateVersion` (phiên bản bộ sinh, 0 với mẫu tay) và `fonts` (mã font đã dùng).

## Font

Template ghi mã font (`'be-vietnam-pro'`, `'lobster'`…). Giao diện có danh sách `FONTS` với `family` (tên gói
`@expo-google-fonts/...`) và `file` (đường dẫn file trong gói). Phần A copy file ra máy bằng expo-asset rồi truyền
`resolveFont`. Xem REQUESTS.md cùng thư mục.

## Mã ổn định và phiên bản

- Mã mẫu không bao giờ đổi nghĩa trong một phiên bản bộ sinh. Đổi danh sách trong `library.ts`/`styles.ts` hay luật
  trong `generator.ts` thì tăng `GEN_VERSION` (mã mới `g2-…`). Dự án đã lưu chép đủ nội dung mẫu nên không hỏng.
- Từ vựng template rộng hơn bộ máy: mỗi chuyển cảnh, hiệu ứng chữ, bộ lọc có cột `engine` trong `library.ts` chỉ
  mã bộ máy đang vẽ thay (bộ lọc = preset + chỉnh màu). Phần B thêm hiệu ứng mới thì chỉ sửa cột đó và `render.ts`.

## Cho phần B

Kho template dùng thẳng kiểu dự án trong `src/engine/types.ts` (bản sao tạm `engine-types.ts` đã xoá khi ghép vào
main). `render.ts` liệt kê
`ENGINE_TRANSITIONS`, `ENGINE_TEXT_ANIMS`, `ENGINE_FILTER_PRESETS`; test kiểm tra mọi ánh xạ nằm trong đó. Bộ máy
đổi danh sách thì báo phần C.

## Công cụ

- `npx tsx apps/edit-video/tools/template-gen/report.ts [--all]`: đếm mẫu, kiểm tra hợp lệ và trùng lặp, đo dung
  lượng JS so với `budget.json`, kiểm tra giấy phép font.
- Test: `tests/edit-video-templates.test.ts`.
