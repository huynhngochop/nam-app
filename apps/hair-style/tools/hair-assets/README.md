# Mẫu tóc thật: cách làm và kiểm

Từ bản 0.2, app chỉ đặt lên ảnh những kiểu có **mẫu tóc thật**: tóc cắt từ một ảnh chân dung, nền trong suốt, kèm viền
mặt và hai mắt của người trong ảnh. Khi thử, app uốn ảnh tóc theo lưới sao cho viền mặt mẫu trùng viền mặt người dùng
(`src/lib/warp.ts`), xoá tóc gốc, cân ánh sáng theo màu da và đổi màu nếu chọn (`Render.kt`, `HideHair.kt`). Hình vẽ
vector (`src/data/silhouettes.ts`) chỉ còn làm ảnh minh hoạ trong danh sách.

Mỗi mẫu gồm:

```
assets/hair/<mã kiểu>/hair.webp   tóc, nền trong suốt, cạnh dài ≤ 640 px, ≤ 90 KB
assets/hair/<mã kiểu>/thumb.webp  ảnh nhỏ 192×192 cho danh sách, ≤ 16 KB
assets/hair/<mã kiểu>/meta.json   cỡ ảnh, viền mặt 36 điểm, 2 mắt, màu da, độ sáng tóc
```

Cả ba do công cụ sinh ra, không làm tay.

## Ảnh chân dung nguồn (mỗi kiểu một ảnh)

- Một người, **nhìn thẳng**, đầu thẳng, mặt chiếm khoảng 1/3 chiều cao ảnh, thấy rõ trán, hai tai (nếu kiểu tóc không
  che), cằm. Không đeo kính, không tay chạm tóc.
- Nền trơn, sáng đều, không bóng gắt. Cỡ khoảng 1024 px trở lên.
- Màu tóc tự nhiên vừa phải (nâu đen) để đổi màu đẹp; mẫu tóc sáng thì đổi sang màu tối kém hơn.
- Tạo bằng công cụ AI tạo ảnh (theo quyết định của anh Hợp). Trước khi dùng, kiểm điều khoản của công cụ cho phép dùng
  thương mại. Không dùng ảnh người thật khi chưa có giấy đồng ý.
- Gợi ý câu lệnh: "studio portrait photo of a Vietnamese woman, <tên kiểu tóc>, facing camera straight on, neutral
  expression, plain light grey background, soft even lighting, forehead and ears visible, shoulders visible, 85mm,
  photorealistic".

Đặt ảnh vào `tools/hair-assets/src/<mã kiểu>.jpg` (thư mục này không đưa lên git). Mã kiểu lấy ở cột đầu
`src/data/styles.ts` (ví dụ `f01`, `m12`).

## Chạy công cụ (máy dev, Python 3.10+)

```
cd apps/hair-style/tools/hair-assets
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
python fetch_models.py                 # tải 2 mô hình MediaPipe vào .models/ (không đưa lên git)
python make_asset.py --all             # cắt mọi ảnh trong src/ thành assets/hair/<mã>/
python preview.py <ảnh mặt.jpg> f01     # xem trước kiểu f01 trên một ảnh mặt, giống app
node check.mjs --write                 # kiểm và ghi danh sách mẫu vào src/data/assets.ts
```

Trên Linux không màn hình, MediaPipe cần `libegl1 libgles2 libgl1`.

Xem `preview-*.jpg`: nếu mép tóc còn dính nền hoặc mất ngọn tóc, sửa ảnh nguồn (nền trơn hơn) hoặc chỉnh kênh trong suốt
của `hair.webp` bằng tay rồi chạy lại `node check.mjs --write`.

## Dung lượng

Mỗi mẫu khoảng 40–80 KB. Gói cơ bản nên giữ khoảng 20–30 mẫu (≈ 2 MB); phần còn lại để gói tải thêm. CI kiểm
`npm run check-assets -w @nam/hair-style` và ngân sách APK.

## Giới hạn của cách 2D

- Ảnh người dùng nghiêng nhiều (quá 15°) thì tóc khớp kém, app đã nhắc chụp thẳng.
- Đổi từ tóc dài sang kiểu ngắn: tóc gốc được xoá bằng màu lân cận nên vùng vai, cổ có thể hơi nhoè.
- Tóc mẫu chụp ở ánh sáng khác hẳn thì chỉ cân được độ sáng và tông màu chung, không cân được hướng sáng.
  Muốn ảnh giống thật như ảnh chụp, dùng chế độ Ảnh AI.

## Mẫu tóc 3D (từ bản 0.3)

Phần lớn kiểu tóc thật của app là **mẫu 3D** lấy từ các gói tóc miễn phí của cộng đồng MakeHuman (CC0 hoặc CC BY, dùng
thương mại được; nguồn, giấy phép và kiểu bị loại ghi ở `sources.json`). Mỗi mẫu dùng cho hai việc:

- **Xem 3D** (màn `app/view3d.tsx`): tóc trên đầu mẫu trung tính, kéo để xoay 360°, chụm để phóng to, đổi màu.
  Vẽ bằng OpenGL ES 3 trong module `modules/hair-vision` (`Viewer3D.kt`).
- **Thử lên ảnh**: ảnh mặt trước dựng sẵn từ mẫu 3D (`<mã>.front.webp`), uốn theo viền mặt người dùng như mẫu 2D.

App không ôm mẫu 3D trong APK: ảnh nhỏ (≈1,5 KB/kiểu) nằm ở `assets/hair3d/`, còn hình khối, texture và ảnh mặt trước
nằm trong repo ở `hair3d/v1/` (ngoài thư mục assets nên không vào APK) và app tải theo từng kiểu khi mở lần đầu qua
raw.githubusercontent.com (`src/hair3d.ts`), giữ lại để dùng không mạng. Đường tải ghim theo một commit, nên tệp đã
phát hành không đổi dù nhánh đổi.

Định dạng hình khối là `.h3d` riêng của app (gzip: toạ độ u16, pháp tuyến i8, UV u16, chỉ số u16/u32), nhỏ hơn glTF
khoảng 3 lần và đọc thẳng vào bộ đệm OpenGL không cần thư viện. Khung toạ độ: gốc ở tâm đầu ngang mắt, y lên, mặt hướng +z.

Các bước (máy dev, Python 3.10+, cần `numpy` và `Pillow`; không cần MediaPipe):

```
python build_head.py <base.obj của MakeHuman>       # đầu mẫu CC0 -> modules/hair-vision/.../assets/head.h3d
python build_front.py head                          # viền mặt, mắt, màu da của đầu mẫu -> front_meta.json
python extract_packs.py <thư mục zip> <nguồn>       # chỉ lấy thư mục tóc, in tác giả và giấy phép từng kiểu
python pack3d.py <nguồn> <thư mục làm việc>          # dựng mọi kiểu trong styles3d.txt -> hair3d/v1, src/data/hair3d.ts
git commit hair3d/ ...                               # đưa tệp lên trước, lấy mã commit đó
python pack3d.py <nguồn> <thư mục làm việc> --reuse --ref <mã commit>   # ghim đường tải theo commit
node check.mjs                                      # kiểm cỡ, mã, ảnh nhỏ, tệp khớp danh sách (npm test cũng chạy)
python view3d.py ../../hair3d/v1/<mã>.h3d           # xem nhanh một kiểu trên máy dev
```

Thêm kiểu: thêm dòng vào `styles3d.txt` (khoá kiểu trong gói, tác giả, giấy phép, mã) và dòng cùng mã vào
`src/data/styles.ts`. Đổi tệp của kiểu đã phát hành thì tăng `VERSION` trong `pack3d.py` (thư mục mới `hair3d/v2`), để máy
đã tải bản cũ tự tải lại.

Giới hạn mỗi kiểu (CI chặn qua `check.mjs`): hình khối ≤ 250 KB, texture ≤ 100 KB, ảnh mặt trước ≤ 90 KB, ảnh nhỏ
≤ 16 KB; tổng tải mọi kiểu ≤ 6 MB, tổng ảnh nhỏ trong app ≤ 160 KB. Kiểu quá nặng (hàng chục nghìn đỉnh) bị bỏ vì vừa
tốn mạng vừa chậm trên máy yếu.

Giới hạn hiện tại: tóc 3D mới xem trên đầu mẫu; chưa dựng lại đầu 3D của người dùng để đội tóc 3D lên. Thử lên ảnh vẫn
là ảnh 2D (mặt trước) uốn theo mặt, nên ảnh chụp nghiêng nhiều sẽ khớp kém.
