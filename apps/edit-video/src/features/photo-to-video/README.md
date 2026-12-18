# Video từ ảnh (phần D)

Chọn ảnh, sắp thứ tự, app tự dựng thành một dự án video có chuyển động máy, chuyển cảnh, chữ và nhạc, rồi mở trình chỉnh sửa để sửa tiếp và xuất.

## Dùng

```ts
import { buildPhotoVideo } from '@/features/photo-to-video/headless';

const project = buildPhotoVideo(photos, {
  aspect: '9:16',
  mood: 'energetic',
  title: 'Hè 2026',
  music: { uri: 'file:///…/vui-tuoi.m4a', durationMs: 45000, bpm: 124 },
});
```

- Hàm thuần, không gọi React Native, không đọc file, không cần mạng. Cùng ảnh và cùng `seed` luôn ra cùng dự án.
- `PhotoVideoOptions` chỉ gồm dữ liệu JSON, nên bộ tự sinh theo lịch (giai đoạn 3) lưu nó thành "công thức" và gọi lại `buildPhotoVideo` trong tác vụ nền, không qua giao diện. Nhập từ `headless.ts` để không kéo React Native vào.
- Màn hình: `PhotoToVideoScreen` nhận `onCreate(project)` và danh sách `music`.

## Cách dựng

| Phần        | File                         | Cách làm                                                                                                                                                                                           |
| ----------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cắt khung   | `geometry.ts`                | Phủ kín khung đích, giữ điểm nhấn (ảnh dọc ưu tiên phần trên). Ảnh giữ được dưới 42% diện tích (ảnh toàn cảnh vào khung dọc) thì để nền mờ.                                                        |
| Chuyển động | `motion.ts`                  | Zoom vào/ra hoặc lướt theo chiều ảnh còn dư, không lặp kiểu ảnh trước, không lộ mép ảnh, zoom tối đa 1,18.                                                                                         |
| Thời lượng  | `timing.ts`                  | Đều mỗi ảnh, chia theo tổng độ dài, hoặc cắt đúng nhịp nhạc (mốc nhịp hoặc bpm). Nhạc bắt đầu từ nhịp đầu tiên.                                                                                    |
| Khớp nhịp   | `timing.ts`, `beatSource.ts` | Chế độ `snap` (nút "Khớp nhịp nhạc"): giữ độ dài người dùng chọn, hút điểm chuyển ảnh vào mốc nhịp gần nhất. Mốc nhịp dò từ `waveform()` của bộ máy bằng `src/beat` (100 giây đầu bài, cột 25 ms). |
| Chuyển cảnh | `transitions.ts`             | Nhẹ nhàng (mờ dần, hoà) hoặc sôi động (trượt, zoom, loé, xen cắt thẳng). Tối đa 35% clip ngắn hơn.                                                                                                 |
| Bộ nhớ      | `geometry.ts`                | `decodeMaxPx` cho mỗi ảnh: cạnh dài cần giải mã, tối đa 2560 px. Ảnh 12 MP vào video 1080p giải mã khoảng 2300 px thay vì 4000 px.                                                                 |

## Còn chờ phần khác

- Kiểu dự án: dùng hợp đồng engine của phần B (`src/engine/types.ts`, `timeline.ts`, `catalog.ts`), hiện nằm trên nhánh `claude/project-thread-xj2ckh` và đã gộp vào nhánh này. PR này cần gộp sau PR engine.
- Mã chuyển cảnh và kiểu chữ: lấy theo danh sách phần B và C hỗ trợ.
- Nhạc có sẵn và mốc nhịp: phần C hoặc A truyền vào `music`.

## Dùng mẫu (đợt 2)

`src/features/template-use`: dải ô "chọn đúng N file cho N ô" (`fillSlots`, `swapSlots`, `moveSlot`, `replaceSlot`,
`clearSlot`, `slotMedia`) và danh sách yêu thích / mới dùng (`toggleId`, `pushRecent`). Hàm thuần, test ở
`tests/edit-video-round2-home.test.ts`. Màn: `app/template/use/[id].tsx`.
