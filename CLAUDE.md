# Năm App: hướng dẫn cho người và AI làm việc trong repo

Monorepo npm workspaces: `apps/*` (Expo SDK 54, React Native 0.81, expo-router), `packages/core`, `packages/ui`.

## Luôn áp dụng

- **Gọn nhẹ và nhanh là yêu cầu bắt buộc, không phải việc làm sau.** Mọi thay đổi và mọi app mới theo [`docs/lean-app.md`](docs/lean-app.md):
  - dung lượng APK trong ngân sách `.github/apk-budget.json`;
  - không công cụ dev trong bản phát hành;
  - icon và phông nhập từng phần;
  - âm thanh `.m4a`, ảnh nén;
  - danh sách dài dùng FlashList, cache phép tính nặng, việc nặng để sau khi màn đầu hiện ra.
- Trước khi thêm thư viện: ước lượng dung lượng tăng thêm và ghi vào mô tả PR. Có cách nhẹ hơn thì dùng cách đó.
- Báo cáo dung lượng APK trước và sau khi thay đổi đụng tới thư viện, tài nguyên hoặc native.
- **Vị trí quảng cáo** (quy tắc chung cho mọi app, 29/11/2026): một banner duy nhất, cố định, không cuộn theo nội dung, không chèn vào giữa danh sách.
  - Có thanh menu dưới → banner ngay trên thanh menu: `<Tabs tabBar={(p) => <TabBarWithAd {...p} hidden={noAds} />}>` (`@nam/ui`).
  - Không có thanh menu dưới → banner dưới cùng màn hình, dưới nút chính ở đáy (nằm trong `footer` của `Screen`, sau nút), có nhãn "Quảng cáo" và khoảng cách với nút.
  - Không đặt ở màn đang làm việc chính (thu tiền, ghi âm, làm bài kiểm tra); ẩn với người đã mua bản không quảng cáo.
- Chạy được khi không có mạng. Phần cần máy chủ đi qua `outbox` và chỉ bật khi có cấu hình.
- Giá để trống `PRICE_*`, chưa điền.
- Ngày và tháng theo giờ máy: dùng `dateKey()` / `monthKey()`, không dùng `toISOString().slice(...)`.

## Lệnh

- `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` (CI chạy cả bốn).
- CI build APK thật và mở mọi màn hình trên máy ảo: `android-native.yml` (PR), `apk-build.yml` (main → nhánh `apk-builds`, kèm GitHub Release khi có `.github/release-notes/v<phiên bản>.md`).
