# Mẫu tóc 3D: cách làm và kiểm

Từ bản 0.4, **mọi kiểu tóc trong app đều là mẫu 3D** (bỏ hết hình vẽ 2D cũ). Mỗi mẫu dùng cho hai việc:

- **Xem 3D** (màn `app/view3d.tsx`): tóc trên đầu mẫu trung tính, kéo để xoay 360°, chụm để phóng to, đổi màu.
  Vẽ bằng OpenGL ES 3 trong module `modules/hair-vision` (`Viewer3D.kt`).
- **Thử lên ảnh**: ảnh mặt trước dựng sẵn từ mẫu 3D (`<mã>.front.webp`), uốn theo viền mặt và hai mắt của người dùng
  (`src/lib/warp.ts`), xoá tóc gốc, cân ánh sáng theo da và đổi màu (`Render.kt`, `HideHair.kt`).

Ba nguồn mẫu:

1. **Gói tóc cộng đồng MakeHuman** (CC0 hoặc CC BY, dùng thương mại được; nguồn, giấy phép và kiểu bị loại ghi ở
   `sources.json`). Kiểu CC BY ghi tên tác giả ở màn Ghi công của app.
2. **Mẫu lẻ trong kho cộng đồng MakeHuman** (khoá `c<nid>_<tên>`): danh sách, giấy phép, tác giả và SHA-256 từng tệp ở
   `community/manifest.json`; `fetch_community.py` tải tệp gốc về `src/community/<nid>/` (không lên git). Chỉ CC0
   hoặc CC BY; mẫu mà tệp ghi AGPL bị bỏ dù trang ghi khác. Mẫu dày lọn được bớt đều số lọn cho màn xem 3D
   (`mesh3d.thin_cards`), còn ảnh mặt trước để thử lên ảnh dựng từ bản đủ lọn.
3. **Kiểu tự dựng** bằng `gen_hair.py` (khoá bắt đầu bằng `gen_`), chủ yếu kiểu nam ngắn mà gói miễn phí còn thiếu.
   Không dùng tệp nguồn nào bên ngoài, phát hành CC0 cùng app. Cách dựng: chân tóc rải theo diện tích trên da đầu của
   đầu mẫu trong đường chân tóc; mỗi sợi mọc theo hướng chải của vùng (ra sau, rẽ ngôi, vuốt lên, rủ xuống), nâng khỏi
   da đầu một góc và uốn theo trọng lực, thành dải phẳng (thẻ tóc) dùng một cột của texture vẽ sẵn nhiều sợi mảnh; thêm
   một lớp phủ sát da đầu để không lộ da, vùng cạo hai bên dùng phần texture hạt ngắn.

App không ôm mẫu 3D trong APK: ảnh nhỏ (≈1,5 KB/kiểu) nằm ở `assets/hair3d/`, còn hình khối, texture và ảnh mặt trước
nằm trong repo ở `hair3d/v1/` (ngoài thư mục assets nên không vào APK) và app tải theo từng kiểu khi mở lần đầu qua
raw.githubusercontent.com (`src/hair3d.ts`), giữ lại để dùng không mạng. Đường tải ghim theo một commit, nên tệp đã
phát hành không đổi dù nhánh đổi.

Định dạng hình khối là `.h3d` riêng của app (gzip: toạ độ u16, pháp tuyến i8, UV u16, chỉ số u16/u32), nhỏ hơn glTF
khoảng 3 lần và đọc thẳng vào bộ đệm OpenGL không cần thư viện. Khung toạ độ: gốc ở tâm đầu ngang mắt, y lên, mặt hướng +z.

## Chạy công cụ (máy dev, Python 3.10+, `pip install -r requirements.txt`)

```
python build_head.py <base.obj của MakeHuman>       # đầu mẫu CC0 -> modules/hair-vision/.../assets/head.h3d
python build_front.py head                          # đo viền mặt, mắt, màu da đầu mẫu bằng MediaPipe -> front_meta.json,
                                                    # template_head.jpg (cần thêm gói mediapipe, chỉ máy dev)
python extract_packs.py <thư mục zip> <nguồn>       # chỉ lấy thư mục tóc, in tác giả và giấy phép từng kiểu
python fetch_community.py --new                     # tải tệp gốc mẫu cộng đồng, kiểm SHA-256
python gen_hair.py --list                           # các kiểu tự dựng
python gen_hair.py gen_quiff <thư mục ra>           # dựng thử một kiểu tự dựng (hair.h3d + hair.webp)
python pack3d.py <nguồn> <thư mục làm việc>          # dựng mọi kiểu trong styles3d.txt -> hair3d/v1, src/data/hair3d.ts
git commit hair3d/ ...                               # đưa tệp lên trước, lấy mã commit đó
python pack3d.py <nguồn> <thư mục làm việc> --reuse --ref <mã commit>   # ghim đường tải theo commit
node check.mjs                                      # kiểm cỡ, mã, ảnh nhỏ, tệp khớp danh sách (npm test cũng chạy)
python view3d.py ../../hair3d/v1/<mã>.h3d           # xem nhanh một kiểu trên máy dev
```

Thêm kiểu: thêm dòng vào `styles3d.txt` (khoá kiểu, tác giả, giấy phép, mã) và dòng cùng mã vào `src/data/styles.ts`.
Kiểu tự dựng thì thêm vào `STYLES` trong `gen_hair.py` trước. Mã đã phát hành không dùng lại cho kiểu khác. Đổi tệp của
kiểu đã phát hành thì tăng `VERSION` trong `pack3d.py` (thư mục mới `hair3d/v2`), để máy đã tải bản cũ tự tải lại.

Giới hạn mỗi kiểu (CI chặn qua `check.mjs`): hình khối ≤ 300 KB, texture ≤ 100 KB, ảnh mặt trước ≤ 90 KB, ảnh nhỏ
≤ 16 KB; tổng ảnh nhỏ trong app ≤ 160 KB; tổng tải mọi kiểu ≤ 14 MB (người dùng chỉ tải kiểu mình mở). Kiểu nào trong
`styles.ts` cũng phải có mẫu 3D. Mẫu quá nặng được bớt lọn tới khoảng 240 KB; mẫu không bớt được thì bỏ.

Viền mặt mẫu phải theo đúng quy ước của máy dò mặt: đỉnh viền ở giữa trán, không phải chân tóc, và hai mắt theo
thứ tự trái rồi phải trên ảnh. Vì vậy `front_meta.json` được đo bằng MediaPipe trên chính ảnh đầu mẫu, còn app đo lại
`template_head.jpg` bằng ML Kit trên máy (`src/template.ts`). Đổi khung hình hay đầu mẫu thì chạy lại `build_front.py head`
rồi cập nhật `FRONT_META` (pack3d.py ghi).

## Giới hạn hiện tại

- Tóc 3D mới xem trên đầu mẫu; chưa dựng lại đầu 3D của người dùng để đội tóc 3D lên.
- Thử lên ảnh là ảnh mặt trước uốn theo mặt, nên ảnh chụp nghiêng nhiều (quá 15°) khớp kém; app nhắc chụp thẳng.
- Đổi từ tóc dài sang kiểu ngắn: tóc gốc được xoá bằng màu lân cận nên vùng vai, cổ có thể hơi nhoè.
