# Đợt 2: đưa app lên ngang CapCut (12/2026)

Tài liệu review: "Review lần 2: đưa app edit video lên ngang CapCut" (Claude Doc). Bốn luồng làm song song, mỗi luồng
một nhánh, gộp vào nhánh `claude/project-thread-lyn5uw` rồi mở MỘT PR vào `main`.

Hợp đồng chung đã chốt trước trong commit đầu của đợt: `src/engine/types.ts` (VideoEffect, TimedEffect, ClipAnimation,
flipH/flipV, effects, animationIn/Out, OverlayBase.motion, Project.effects, capabilities.effects/clipAnimations/
overlayMotion) và `src/engine/catalog.ts` (VIDEO_EFFECTS, EFFECT_GROUPS, CLIP_ANIMATIONS). Muốn đổi: ghi vào đây.

## Ai sở hữu gì

| Luồng            | Việc                                                                                                           | Thư mục được sửa                                                                                                                                                                                                                  |
| ---------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E bộ máy         | Shader hiệu ứng, hoạt ảnh clip, lật, rãnh hiệu ứng, chuyển động lớp                                            | `modules/video-engine`, `src/engine` (trừ phần đã chốt)                                                                                                                                                                           |
| U trình sửa      | Giao diện màn sửa, timeline nhiều rãnh, nhãn dán, mẫu chữ, hiệu ứng, hoạt ảnh, điều chỉnh, xoay/lật, dừng hình | `app/editor`, `src/editor`, `src/ui/EditorSheets.tsx`, `src/ui/Timeline.tsx`, `src/ui/Preview.tsx`, `src/ui/editor/*` (mới)                                                                                                       |
| AI               | Module `modules/ai-vision`, màn AI, đồng ý, báo cáo, nhãn AI                                                   | `modules/ai-vision` (mới), `src/ai/*` (mới), `app/ai/*` (mới), `app/(tabs)/ai.tsx` (mới), `app/(tabs)/_layout.tsx`, `package.json` (chỉ thêm `ai-vision`)                                                                         |
| H trang chủ, mẫu | Trang chủ, tab Mẫu, chi tiết mẫu, Dự án, khớp nhịp                                                             | `app/(tabs)/home.tsx`, `app/(tabs)/templates.tsx`, `app/(tabs)/projects.tsx`, `app/template/*`, `src/ui/components.tsx`, `src/ui/catalog.ts`, `src/ui/templateSource.ts`, `src/templates/*`, `src/features/*`, `src/beat/*` (mới) |

Chữ giao diện mới: mỗi luồng một file riêng (`src/i18n/editor2.ts`, `src/i18n/ai.ts`, `src/i18n/home2.ts`), không sửa
`src/i18n/vi.ts` để khỏi đụng nhau.

## Đường dẫn màn AI (luồng H dẫn tới, luồng AI làm)

- `/ai` tab AI (hub)
- `/ai/face-swap` thay mặt vào ảnh, `/ai/costume` mẫu hoá thân (mặt vào khung vẽ sẵn)
- `/ai/remove-bg` xoá phông, `/ai/cartoon` hoạt hình hoá, `/ai/photo-3d` ảnh động 3D
- `/ai/consent` đồng ý trước lần đầu dùng khuôn mặt, `/ai/report` báo cáo nội dung AI

## Quy tắc chung

- Ngân sách APK 100 MB (arm64, nâng từ 35 MB ngày 18/12/2026). Bản 0.1.0 đo 27,8 MB, đợt 2 đo 28,3 MB. Ghi dung lượng thêm của mỗi thư viện.
- Không quảng cáo trong màn sửa và các màn AI đang xử lý. Banner theo `TabBarWithAd`/`BottomAd` như cũ.
- Mô hình AI không nằm trong APK: dùng ML Kit qua Google Play services (tải khi cần bằng ModuleInstallClient).
