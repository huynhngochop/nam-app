# Ảnh kiểu tóc: quy trình làm và kiểm

Hiện app dùng hình tạm vẽ bằng vector (`src/data/silhouettes.ts`). Mỗi kiểu thật cần:

```
assets/hair/<id>/front.webp    lớp tóc trước mặt (mái, hai bên), nền trong suốt
assets/hair/<id>/back.webp     lớp tóc sau mặt (tóc dài phía sau vai), không bắt buộc
assets/hair/<id>/anchors.json  6 điểm neo [{x,y}, ...] trên khung 1000×1000
```

## Quy cách

- Khung vuông 1000×1000, mặt mẫu nhìn thẳng, đầu thẳng đứng.
- 6 điểm neo theo đúng thứ tự: đỉnh trán (chân tóc giữa), thái dương trái, thái dương phải, góc hàm trái, góc hàm phải,
  cằm. Trái/phải theo ảnh (trái là bên trái của ảnh). Điểm mẫu ở `TEMPLATE_ANCHORS` trong `src/lib/transform.ts`.
- WebP có kênh trong suốt, chất lượng 80, mỗi tệp dưới 120 KB. 60 kiểu x 2 lớp ≈ 8–10 MB, nên gói cơ bản chỉ nên chứa
  khoảng 20 kiểu, phần còn lại để gói tải thêm.
- Không có mặt người trong lớp tóc (đã xoá hết da, tai, nền).

## Cách làm (AI tạo rồi chỉnh tay, theo quyết định của anh Hợp)

1. Tạo ảnh mẫu đội kiểu tóc bằng công cụ AI tạo ảnh, mặt nhìn thẳng, nền trơn, tóc tách rõ. Kiểm tra điều khoản của công
   cụ cho phép dùng thương mại.
2. Tách tóc khỏi nền và mặt, chia lớp trước / sau, chỉnh viền bằng tay.
3. Đặt vào khung 1000×1000 sao cho mặt mẫu trùng khung mặt mẫu, đánh 6 điểm neo.
4. Xuất WebP: `cwebp -q 80 -alpha_q 90 front.png -o front.webp`.
5. Chạy `npm run check-assets -w @nam/hair-style`.
6. Thêm dòng vào `src/data/assets.ts` và đánh dấu cột ảnh thật của kiểu đó trong `src/data/styles.ts`.
