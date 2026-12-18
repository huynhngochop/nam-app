# Mẫu tóc 3D cộng đồng MakeHuman (tệp gốc)

Danh sách lấy từ chỉ mục kho cộng đồng `https://www.makehumancommunity.org/sites/default/files/assets.json` ngày 2026-12-18. Kho có 108 mẫu tóc; giữ **47** mẫu dùng thương mại được: 9 nam, 34 nữ, 4 dùng chung. 23 mẫu app chưa có, số còn lại trùng kiểu đã có (cột `already_in_app`).

Tệp gốc tổng 515 MB, phần lớn là ảnh vân tóc 4K, nên **không đưa lên git**. `manifest.json` ghi đường tải, cỡ và SHA-256 từng tệp; `../fetch_community.py` tải về `src/community/<nid>/` và kiểm SHA-256.

## Quy tắc giấy phép

- Chỉ giữ CC0 hoặc CC BY. Trang và tệp ghi khác nhau thì lấy giấy phép chặt hơn (ví dụ 1337: trang CC0, tệp CC BY → CC BY; 2919: trang CC BY, tệp CC0 → CC BY).
- Bỏ mọi mẫu mà tệp .obj/.mhclo/.mhmat ghi AGPL, NC hoặc ND, dù trang ghi CC0/CC BY: 59 mẫu ghi `# license AGPL3` trong tệp. Không mẫu nào ghi NC/ND.
- 2 mẫu bị bỏ vì tệp mô hình đã bị xoá khỏi kho (HTTP 404): 72 Helen Of Troy, 3738 SR Scalp 01.
- CC BY: phải ghi tên tác giả trong app (màn Ghi công mẫu tóc 3D), cột `credit` và `credit_note`.

## Mẫu giữ lại

| nid  | Tên                                    | Giới             | Giấy phép | Ghi công                                                 | Đã có trong app | MB   |
| ---- | -------------------------------------- | ---------------- | --------- | -------------------------------------------------------- | --------------- | ---- |
| 1337 | Reverse French Braid Bun 01 variation  | nữ               | CC-BY     | Elvaerwyn                                                | f43             | 4.6  |
| 1404 | low poly anime hair (proof of concept) | chung, hoạt hình | CC0-1.0   | jujube                                                   |                 | 2.0  |
| 1466 | O4saken curly01                        | nữ               | CC-BY-4.0 | 04saken (Original model by o4saken, adapted by punkduck) |                 | 24.1 |
| 1471 | O4saken long01                         | nữ               | CC-BY-4.0 | 04saken (Original model by o4saken, adapted by punkduck) |                 | 9.6  |
| 1472 | Elvs Toon Stylized Ponytail1           | nữ, hoạt hình    | CC-BY     | Elvaerwyn                                                |                 | 28.4 |
| 1474 | O4saken chinesebob01                   | nữ               | CC-BY-4.0 | O4saken (Original model by o4saken, adapted by punkduck) | f58             | 9.3  |
| 1479 | Elvs F Short Side-do1                  | nữ               | CC-BY     | Elvaerwyn                                                |                 | 9.3  |
| 1551 | Elvs Wavy Bob1                         | nữ               | CC-BY     | Elvaerwyn                                                | f57             | 1.5  |
| 1639 | Elvs Maxwell Hair                      | nam              | CC-BY     | Elvaerwyn                                                | m34             | 1.0  |
| 1659 | Elvs Braided Rows1                     | nữ               | CC-BY     | Elvaerwyn                                                |                 | 7.1  |
| 1669 | Blunt Bob                              | nữ               | CC0-1.0   | MRT                                                      | f37             | 26.9 |
| 1673 | Inverted Bob                           | nữ               | CC0-1.0   | MRT                                                      | f41             | 24.2 |
| 1677 | Curled Under Bob                       | nữ               | CC0-1.0   | MRT                                                      | f39             | 27.0 |
| 1681 | Blunt Bob with Bangs                   | nữ               | CC0-1.0   | MRT                                                      | f38             | 24.9 |
| 1685 | Inverted Bob with Bangs                | nữ               | CC0-1.0   | MRT                                                      | f42             | 19.2 |
| 1689 | Curled Under Bob with Bangs            | nữ               | CC0-1.0   | MRT                                                      | f40             | 30.3 |
| 1811 | Elvs Island Princess Hair1             | nữ               | CC-BY     | Elvaerwyn                                                |                 | 3.9  |
| 1812 | Elvs lady Hippy Hair1                  | nữ               | CC-BY     | Elvaerwyn                                                | f53             | 4.0  |
| 1859 | Elvs Daisy Hair1                       | nữ               | CC-BY     | Elvaerwyn                                                | f48             | 3.2  |
| 1860 | Elvs Short Daisy Hair1                 | nữ               | CC-BY     | Elvaerwyn                                                | f55             | 3.0  |
| 1861 | Elvs Ashley May hair1                  | nữ               | CC-BY     | Elvaerwyn                                                | f46             | 4.1  |
| 1862 | Elvs Adrienne hair1                    | nữ               | CC-BY     | Elvaerwyn                                                | f45             | 4.1  |
| 1863 | Elvs Katherine Hair1                   | nữ               | CC-BY     | Elvaerwyn                                                | f51             | 4.2  |
| 2001 | Elvs 50s updo1                         | nữ               | CC-BY     | Elvaerwyn                                                | f44             | 2.0  |
| 2173 | Elvs Keylth hair1                      | nam              | CC-BY     | Elvaerwyn                                                | f52             | 3.2  |
| 2174 | Elvs that 80s babe hair 1              | nam              | CC-BY     | Elvaerwyn                                                | f56             | 3.3  |
| 2177 | Elvs Braid Bun 1                       | nữ               | CC-BY     | Elvaerwyn                                                | f47             | 16.0 |
| 2634 | Elvs Lara Hair 1                       | nữ               | CC-BY     | Elvaerwyn                                                | f54             | 8.9  |
| 2667 | hair1                                  | chung            | CC0-1.0   | Faydaen                                                  |                 | 1.0  |
| 2683 | Elvs Inverted Curly Bob1               | nữ               | CC-BY     | Elvaerwyn                                                | f50             | 2.3  |
| 2796 | Elvs Grump Hair                        | nam              | CC-BY     | Elvaerwyn                                                | m36             | 5.2  |
| 2816 | Elvs Hazel Hair                        | nữ               | CC-BY     | Elvaerwyn                                                | f49             | 4.4  |
| 2817 | Elvs Micky Afro                        | nữ               | CC-BY     | Elvaerwyn                                                |                 | 6.6  |
| 2895 | twintails                              | nữ, hoạt hình    | CC0-1.0   | mobbarley                                                |                 | 1.6  |
| 2919 | braid-strands                          | chung, hoạt hình | CC-BY     | deepgames                                                |                 | 1.0  |
| 3532 | Elvs Braided curly beads hairdo        | nữ               | CC-BY     | Elvaerwyn                                                |                 | 21.2 |
| 3542 | Messy Bun                              | chung            | CC0-1.0   | Umongus                                                  |                 | 1.6  |
| 3639 | Afro Hair - Ponytail                   | nữ               | CC-BY     | WojackOWL                                                |                 | 17.4 |
| 3642 | Afro Ponytail - Slick Down             | nữ               | CC-BY     | WojackOWL                                                |                 | 12.6 |
| 3660 | Two Briaded Cornrows (Male)            | nam              | CC-BY     | WojackOWL                                                |                 | 29.5 |
| 3661 | Two Braided Cornrows (Female)          | nữ               | CC-BY     | WojackOWL                                                |                 | 10.1 |
| 3662 | Low Taper Fade                         | nam              | CC-BY     | WojackOWL                                                |                 | 7.1  |
| 3663 | Dreads with Taper Fade                 | nam              | CC-BY     | WojackOWL                                                |                 | 29.9 |
| 3677 | Short Hair B                           | nam              | CC-BY     | WojackOWL                                                |                 | 19.9 |
| 3688 | Elvs Chrissy Pigtails Hair             | nữ               | CC-BY     | Elvaerwyn                                                |                 | 5.9  |
| 3689 | Elvs Elle-May Hair                     | nữ               | CC-BY     | Elvaerwyn                                                |                 | 5.0  |
| 3729 | Low Taper Fade V2                      | nam              | CC-BY     | WojackOWL                                                |                 | 23.6 |

## Ghi chú cho bước chuyển đổi

- 4 mẫu kiểu hoạt hình (1404, 1472, 2895, 2919) hợp làm kiểu vui hơn là kiểu đời thường; 2919 chỉ là các lọn bện, không phải cả mái tóc.
- 2173 và 2174 tác giả ghi cho nam nhưng nữ dùng được; 3660/3661 là một kiểu tết bản nam và bản nữ.
- Mẫu WojackOWL (3639–3729) dùng ảnh vân 4K tới 27 MB và ảnh pháp tuyến; cần thu nhỏ khi chuyển. Tác giả ghi cần bật Transparent cho vân tóc.
- 3542 Messy Bun không có ảnh xem trước trong kho.
- Kiểu đã có trong app (cột `already_in_app`) lấy từ gói tóc cùng tác giả; so tệp trước khi thay để khỏi trùng.
